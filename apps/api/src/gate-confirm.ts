import { createHash, randomInt } from "node:crypto";
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import type { Context, Hono } from "hono";
import { z } from "zod";
import type {
  Database,
  GateAccountRecord,
  GateConfirmMethod,
  GateRecordRef,
  GateStore,
} from "@bonded/db";
import {
  GATE_CONFIRM_MAX_RECORDS,
  gateConfirmMessage,
  normalAccount,
  SELF_SERVE_MAX_AGE_SECONDS,
  type GateConfirmRecord,
} from "@bondedhq/shared";
import { recoverMessageAddress, type Hex } from "viem";
import {
  EMAIL_CODE_ATTEMPTS,
  EMAIL_CODE_TTL_MS,
  EMAIL_CODES_PER_HOUR,
  PASSKEY_CHALLENGE_TTL_MS,
  type WebAuthnConfig,
} from "./accounts.js";
import { confirmCodeEmail } from "./emails.js";
import type { EmailSender } from "./notifications.js";
import { Refused, handle } from "./refused.js";
import { signedRequestKey } from "./sessions.js";

/**
 * Confirming records (apps/api/GATE.md, "Confirming records"). A vendor's payee details, an
 * approved invoice and an approved refund stay unconfirmed when added or changed, and a payment
 * relying on one breaks `unconfirmed_record`, until the owner confirms it here. A session alone
 * isn't enough: whoever wrote the record (a poisoned import, a stolen session, the owner acting on
 * a forged email) may hold one. The owner proves it is them, just then, with a passkey or an email
 * code (an email account), or a fresh wallet signature over the records (a wallet owner).
 */

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
/** Codes for confirming hash apart from sign-in codes, so neither can stand in for the other. */
const confirmCodeHash = (email: string, code: string) =>
  sha256(`confirm\n${email.toLowerCase()}\n${code}`);

const recordId = z.string().regex(/^[A-Za-z0-9._:-]{1,64}$/);
const record = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("vendor"),
    id: recordId,
    account: z.string().trim().min(1).max(128),
    cardMerchantKey: z.string().max(80).nullable(),
  }),
  z.strictObject({ type: z.literal("invoice"), id: z.string().regex(/^\d{1,18}$/) }),
  z.strictObject({ type: z.literal("refund"), id: z.string().regex(/^\d{1,18}$/) }),
]);
const startInput = z.strictObject({ method: z.enum(["email-code", "passkey"]) });
const confirmInput = z.strictObject({
  records: z.array(record).min(1).max(GATE_CONFIRM_MAX_RECORDS),
  proof: z.discriminatedUnion("method", [
    z.strictObject({
      method: z.literal("email-code"),
      code: z
        .string()
        .trim()
        .regex(/^\d{6}$/, "Enter the 6-digit code from the email."),
    }),
    z.strictObject({
      method: z.literal("passkey"),
      response: z.looseObject({ id: z.string().min(1).max(1024) }),
    }),
    z.strictObject({
      method: z.literal("wallet"),
      timestamp: z.number().int().positive(),
      signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
    }),
  ]),
});

export function gateConfirmRoutes(
  app: Hono,
  options: {
    db: Database;
    store: GateStore;
    chainId: number;
    now: () => number;
    webauthn: WebAuthnConfig;
    email?: EmailSender | undefined;
    /** Local development and tests only: the code comes back in the answer. */
    showCodes?: boolean | undefined;
    /** The signed-in owner's gate account in the path (a write: rate-limited as one). */
    owned: (c: Context) => Promise<{ owner: string; account: GateAccountRecord }>;
  },
) {
  const { db, store, chainId, webauthn } = options;

  /** The records waiting for confirmation. */
  app.get(
    "/gate/accounts/:id/unconfirmed",
    handle(async (c) => {
      const { account } = await options.owned(c);
      return c.json(await store.unconfirmed(account.id));
    }),
  );

  /**
   * Step 1 for an email account: an email code sent to the account's address, or a passkey
   * challenge only this account's passkeys can answer. A wallet owner skips it and signs.
   */
  app.post(
    "/gate/accounts/:id/confirm/start",
    handle(async (c) => {
      const { owner } = await options.owned(c);
      const { method } = startInput.parse(await c.req.json());
      const account = await db.accountByOwner(owner);
      if (!account)
        throw new Refused(400, "This gate account is a wallet's: sign the confirmation instead.");
      if (method === "passkey") {
        const keys = await db.passkeysOf(account.id);
        if (!keys.length)
          throw new Refused(400, "This account has no passkey. Confirm with an email code.");
        const opts = await generateAuthenticationOptions({
          rpID: webauthn.rpId,
          userVerification: "preferred",
          allowCredentials: keys.map((k) => ({ id: k.id, transports: k.transports })),
        });
        await db.createPasskeyChallenge({
          challenge: opts.challenge,
          purpose: "confirm",
          accountId: account.id,
          ttlMs: PASSKEY_CHALLENGE_TTL_MS,
        });
        return c.json(opts);
      }
      if (!options.email && !options.showCodes)
        throw new Refused(503, "Email codes aren't available right now. Use a passkey.");
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const made = await db.createEmailCode(account.email, confirmCodeHash(account.email, code), {
        ttlMs: EMAIL_CODE_TTL_MS,
        perEmailHourly: EMAIL_CODES_PER_HOUR,
      });
      if ("refused" in made)
        throw new Refused(429, "Too many codes for this address. Try again in an hour.");
      if (options.email)
        await options.email
          .send({ to: account.email, ...confirmCodeEmail(code, EMAIL_CODE_TTL_MS / 60_000) })
          .catch(() => {
            throw new Refused(503, "The email couldn't be sent. Try again in a minute.");
          });
      return c.json({ sent: true, ...(options.showCodes ? { code } : {}) }, 202);
    }),
  );

  /** Step 2: the proof and the records as the owner saw them. All are confirmed, or none. */
  app.post(
    "/gate/accounts/:id/confirm",
    handle(async (c) => {
      const { owner, account: gate } = await options.owned(c);
      const input = confirmInput.parse(await c.req.json());
      const proof = await prove(owner, gate.id, input);
      const refs: GateRecordRef[] = input.records.map((r) =>
        r.type === "vendor"
          ? {
              type: "vendor",
              id: r.id,
              accountNorm: normalAccount(r.account),
              cardMerchantKey: r.cardMerchantKey,
            }
          : r,
      );
      const done = await store.confirm(gate.id, refs, proof);
      if ("refused" in done) {
        if (done.refused === "replayed")
          throw new Refused(409, "That confirmation was already used. Confirm again.");
        const what = `${done.record.type} ${done.record.id}`;
        throw done.refused === "missing"
          ? new Refused(404, `No such ${what} on this gate account.`)
          : new Refused(
              409,
              `The ${what} changed after you looked at it. Check it again before confirming.`,
            );
      }
      return c.json({ confirmed: done.confirmed, by: proof.method });
    }),
  );

  /** Checks the proof; its key names it, so it confirms once. */
  async function prove(
    owner: string,
    gateAccountId: string,
    input: z.infer<typeof confirmInput>,
  ): Promise<{ method: GateConfirmMethod; key: string }> {
    const proof = input.proof;
    if (proof.method === "wallet") {
      const age = Math.floor(options.now() / 1000) - proof.timestamp;
      if (age > SELF_SERVE_MAX_AGE_SECONDS || age < -60)
        throw new Refused(400, "The signed confirmation has expired. Sign it again.");
      const message = gateConfirmMessage({
        chainId,
        wallet: owner,
        gateAccountId,
        records: input.records as GateConfirmRecord[],
        timestamp: proof.timestamp,
      });
      const signer = await recoverMessageAddress({
        message,
        signature: proof.signature as Hex,
      }).catch(() => undefined);
      if (!signer || signer.toLowerCase() !== owner)
        throw new Refused(403, "That signature isn't from this gate account's wallet.");
      return { method: "wallet", key: `wallet:${signedRequestKey(signer, message)}` };
    }
    const account = await db.accountByOwner(owner);
    if (!account)
      throw new Refused(400, "This gate account is a wallet's: sign the confirmation instead.");
    if (proof.method === "email-code") {
      const used = await db.useEmailCode(
        account.email,
        confirmCodeHash(account.email, proof.code),
        EMAIL_CODE_ATTEMPTS,
      );
      if ("refused" in used)
        throw used.refused === "wrong"
          ? new Refused(400, "That code isn't right. Check the latest email and try again.")
          : used.refused === "too-many-tries"
            ? new Refused(429, "Too many wrong codes. Ask for a new one.")
            : new Refused(400, "That code has expired. Ask for a new one.");
      return { method: "email-code", key: `email-code:${used.id}` };
    }
    const key = await db.passkey(proof.response.id);
    if (!key || key.accountId !== account.id)
      throw new Refused(401, "That passkey isn't on this account.");
    let challengeUsed = "";
    const verified = await verifyAuthenticationResponse({
      response: proof.response as unknown as AuthenticationResponseJSON,
      expectedChallenge: async (challenge) => {
        const id = await db.usePasskeyChallenge(challenge, "confirm", account.id);
        if (id) challengeUsed = id;
        return id !== undefined;
      },
      expectedOrigin: webauthn.origins,
      expectedRPID: webauthn.rpId,
      credential: {
        id: key.id,
        publicKey: new Uint8Array(key.publicKey),
        counter: key.counter,
        transports: key.transports,
      },
      requireUserVerification: false,
    }).catch(() => ({ verified: false as const, authenticationInfo: undefined }));
    if (!verified.verified || !verified.authenticationInfo)
      throw new Refused(401, "That passkey didn't check out. Try again.");
    await db.passkeyUsed(key.id, verified.authenticationInfo.newCounter);
    return { method: "passkey", key: `passkey:${challengeUsed}` };
  }
}
