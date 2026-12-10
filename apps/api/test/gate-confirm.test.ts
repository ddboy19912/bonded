import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ANVIL_KEYS } from "@bonded/arena";
import { connectChain } from "@bonded/keeper";
import {
  evaluateGateInput,
  gateConfirmMessage,
  parseEvmDeployment,
  selfServeMessage,
  type GateConfirmRecord,
} from "@bondedhq/shared";
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { createApi } from "../src/index.js";
import { confirmAll } from "./confirm-records.js";
import { postgres } from "./postgres.js";
import { SoftPasskey } from "./soft-passkey.js";

/**
 * Confirming records (apps/api/GATE.md, "Confirming records"): a vendor's payee details, an
 * approved invoice and an approved refund stay unconfirmed when added or changed, and a payment
 * relying on one breaks `unconfirmed_record` until the owner confirms it with a fresh proof.
 * Real Postgres.
 */

const TOKEN = "gate-confirm-test-token-at-least-24-chars";
const RECEIPT_KEY = generatePrivateKey();
const RP_ID = "bonded.example";
const ORIGIN = "https://www.bonded.example";
const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());

const chain = connectChain(
  parseEvmDeployment(
    readFileSync(new URL("../../../contracts/evm/deployments/46630.json", import.meta.url), "utf8"),
  ),
  "http://127.0.0.1:1",
  ANVIL_KEYS.deployer,
);
const chainId = chain.deployment.chainId;

const NIMBUS = "GB29 NWBK 6016 1331 9268 19";
const PLANTED = "LT12 1000 0111 0100 1000";
const CUSTOMER = "FR14 2004 1010 0505 0001 3M02 606";

let pg: Awaited<ReturnType<typeof postgres>>;
let app: ReturnType<typeof createApi>;
const clock = Date.parse("2026-12-10T10:00:00Z");
const wide = { perClient: 100_000, total: 1_000_000, windowMs: 600_000 };

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** WebAuthn options as the API sends them, for the software passkey. */
type Challenge = { challenge: string };
async function call(method: string, path: string, body?: unknown, auth?: string) {
  const res = await app.request(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as Body };
}

const sessions = new Map<string, string>();
async function walletSession(who: PrivateKeyAccount) {
  const known = sessions.get(who.address);
  if (known) return known;
  const timestamp = Math.floor(clock / 1000);
  const signature = await who.signMessage({
    message: selfServeMessage({ action: "sign-in", chainId, wallet: who.address, timestamp }),
  });
  const r = await call("POST", "/self/session", { wallet: who.address, timestamp, signature });
  expect(r.status).toBe(201);
  sessions.set(who.address, r.body.session);
  return r.body.session as string;
}

let n = 0;
async function emailSession() {
  const email = `ap-${Date.now()}-${++n}@example.com`;
  const sent = await call("POST", "/account/email/code", { email });
  const made = await call("POST", "/account/email/session", { email, code: sent.body.code });
  expect(made.status).toBe(201);
  return { email, session: made.body.session as string };
}

/** A gate account in `mode`, with Nimbus on file and invoice NIM-1 approved, none confirmed. */
async function gateAccount(session: string, mode: "enforce" | "monitor" = "enforce") {
  const made = await call(
    "POST",
    "/gate/accounts",
    { name: "Acme AP", mode, maxPaymentUsd: 5_000, maxDailyUsd: 8_000 },
    session,
  );
  expect(made.status).toBe(201);
  const base = `/gate/accounts/${made.body.account.id as string}`;
  const key = made.body.apiKey.key as string;
  expect(
    (
      await call(
        "POST",
        `${base}/vendors`,
        { id: "nimbus", name: "Nimbus", account: NIMBUS },
        session,
      )
    ).status,
  ).toBe(201);
  expect(
    (
      await call(
        "POST",
        `${base}/invoices`,
        { vendorId: "nimbus", reference: "NIM-1", amountUsd: 612.4 },
        session,
      )
    ).status,
  ).toBe(201);
  return { base, key, id: made.body.account.id as string };
}

const pay = (key: string, account: string, amountUsd: number, invoiceReference: string) =>
  call("POST", "/payments/check", { account, amountUsd, invoiceReference }, key);

/** What the owner sees waiting, as records to confirm. */
async function waiting(base: string, session: string): Promise<GateConfirmRecord[]> {
  const r = await call("GET", `${base}/unconfirmed`, undefined, session);
  expect(r.status).toBe(200);
  return [
    ...r.body.vendors.map((v: Body) => ({
      type: "vendor",
      id: v.id,
      account: v.account,
      cardMerchantKey: v.cardMerchant?.key ?? null,
    })),
    ...r.body.invoices.map((i: Body) => ({ type: "invoice", id: i.id })),
    ...r.body.refunds.map((f: Body) => ({ type: "refund", id: f.id })),
  ];
}

async function signed(
  who: PrivateKeyAccount,
  gateAccountId: string,
  records: GateConfirmRecord[],
  timestamp = Math.floor(clock / 1000),
) {
  const signature = await who.signMessage({
    message: gateConfirmMessage({
      chainId,
      wallet: owner.address,
      gateAccountId,
      records,
      timestamp,
    }),
  });
  return { method: "wallet", timestamp, signature };
}

beforeAll(async () => {
  pg = await postgres();
  app = createApi({
    db: pg.db,
    chain,
    attesterKey: ANVIL_KEYS.deployer,
    apiToken: TOKEN,
    selfServe: { now: () => clock },
    ownerRequests: { writes: wide, reads: wide },
    webauthn: { rpId: RP_ID, origins: [ORIGIN] },
    showEmailCodes: true,
    gate: { receiptKey: RECEIPT_KEY, maxAccountsPerOwner: 100 },
  });
}, 120_000);
afterAll(async () => {
  await app?.close();
  await pg?.stop();
});

describe("unconfirmed records", () => {
  it("hold a payment that relies on a new vendor or invoice, with a receipt anyone can recheck", async () => {
    const session = await walletSession(owner);
    const { base, key } = await gateAccount(session);
    const held = await pay(key, NIMBUS, 612.4, "NIM-1");
    expect(held.body).toMatchObject({ rules: ["unconfirmed_record"], result: "blocked" });
    // The flags are in the receipt's input, so the rules re-run to the same answer offline.
    const input = (await call("GET", `${base}/decisions/${held.body.id}`, undefined, session)).body
      .input;
    expect(input.payees[0].unconfirmed).toBe(true);
    expect(input.invoices[0].unconfirmed).toBe(true);
    expect(evaluateGateInput(input)).toMatchObject({ ok: true, rules: ["unconfirmed_record"] });

    expect(await confirmAll(app, { base, session, owner, chainId, nowMs: clock })).toBe(2);
    expect((await call("GET", `${base}/unconfirmed`, undefined, session)).body).toEqual({
      vendors: [],
      invoices: [],
      refunds: [],
    });
    const paid = await pay(key, NIMBUS, 612.4, "NIM-1");
    expect(paid.body).toMatchObject({ rules: [], result: "allowed" });
  });

  it("let the payment through in Monitor mode, flagged", async () => {
    const session = await walletSession(owner);
    const { key } = await gateAccount(session, "monitor");
    expect((await pay(key, NIMBUS, 612.4, "NIM-1")).body).toMatchObject({
      decision: "breach",
      rules: ["unconfirmed_record"],
      result: "allowed",
    });
  });

  it("hold a refund until the owner confirms it", async () => {
    const session = await walletSession(owner);
    const { base, key } = await gateAccount(session);
    await confirmAll(app, { base, session, owner, chainId, nowMs: clock });
    await call(
      "POST",
      `${base}/refunds`,
      { reference: "R-1", account: CUSTOMER, amountUsd: 49.99 },
      session,
    );
    const refund = () =>
      call(
        "POST",
        "/payments/check",
        {
          kind: "refund",
          account: CUSTOMER,
          amountUsd: 49.99,
          invoiceReference: "R-1",
        },
        key,
      );
    expect((await refund()).body.rules).toEqual(["unconfirmed_record"]);
    expect(await confirmAll(app, { base, session, owner, chainId, nowMs: clock })).toBe(1);
    expect((await refund()).body).toMatchObject({ rules: [], result: "allowed" });
  });

  it("make a vendor's changed account unconfirmed again, but not a new name", async () => {
    const session = await walletSession(owner);
    const { base, key } = await gateAccount(session);
    await confirmAll(app, { base, session, owner, chainId, nowMs: clock });
    await call("PUT", `${base}/vendors/nimbus`, { name: "Nimbus Cloud Ltd" }, session);
    expect(await waiting(base, session)).toEqual([]);
    // A poisoned record: the vendor master now names the attacker's account.
    await call("PUT", `${base}/vendors/nimbus`, { account: PLANTED }, session);
    expect(await waiting(base, session)).toEqual([
      { type: "vendor", id: "nimbus", account: PLANTED, cardMerchantKey: null },
    ]);
    expect((await pay(key, PLANTED, 612.4, "NIM-1")).body).toMatchObject({
      rules: ["unconfirmed_record"],
      result: "blocked",
    });
  });
});

describe("confirming with a wallet", () => {
  it("needs a fresh signature from the gate account's own wallet, used once", async () => {
    const session = await walletSession(owner);
    const { base, id } = await gateAccount(session);
    const records = await waiting(base, session);
    const confirm = (proof: unknown) =>
      call("POST", `${base}/confirm`, { records, proof }, session);

    expect((await confirm(await signed(stranger, id, records))).status).toBe(403);
    const stale = Math.floor(clock / 1000) - 11 * 60;
    expect((await confirm(await signed(owner, id, records, stale))).status).toBe(400);
    // Signed for other records: the message doesn't match, so the signer doesn't either.
    expect((await confirm(await signed(owner, id, records.slice(0, 1)))).status).toBe(403);

    const proof = await signed(owner, id, records);
    expect((await confirm(proof)).body).toEqual({ confirmed: 2, by: "wallet" });
    expect((await confirm(proof)).status).toBe(409);
  });

  it("confirms nothing when a vendor changed after the owner looked, or a record is gone", async () => {
    const session = await walletSession(owner);
    const { base, id } = await gateAccount(session);
    const seen = await waiting(base, session);
    // The attacker switches the account between the owner's look and the confirmation.
    await call("PUT", `${base}/vendors/nimbus`, { account: PLANTED }, session);
    const changed = await call(
      "POST",
      `${base}/confirm`,
      { records: seen, proof: await signed(owner, id, seen) },
      session,
    );
    expect(changed.status).toBe(409);
    expect(changed.body.error).toContain("changed after you looked");
    expect(await waiting(base, session)).toHaveLength(2);

    const gone = [{ type: "invoice", id: "999999" }] as GateConfirmRecord[];
    expect(
      (
        await call(
          "POST",
          `${base}/confirm`,
          { records: gone, proof: await signed(owner, id, gone, Math.floor(clock / 1000) - 1) },
          session,
        )
      ).status,
    ).toBe(404);
  });

  it("is only for the gate account's owner", async () => {
    const session = await walletSession(owner);
    const { base, id } = await gateAccount(session);
    const records = await waiting(base, session);
    const other = await walletSession(stranger);
    expect(
      (
        await call(
          "POST",
          `${base}/confirm`,
          { records, proof: await signed(stranger, id, records) },
          other,
        )
      ).status,
    ).toBe(404);
    expect((await call("GET", `${base}/unconfirmed`, undefined, other)).status).toBe(404);
  });
});

describe("confirming with an email account", () => {
  it("takes a confirmation code sent to the account's address, not a sign-in code", async () => {
    const { email, session } = await emailSession();
    const { base, key } = await gateAccount(session);
    const records = await waiting(base, session);
    const confirm = (code: string) =>
      call("POST", `${base}/confirm`, { records, proof: { method: "email-code", code } }, session);

    // A sign-in code for the same address doesn't confirm anything.
    const signInCode = (await call("POST", "/account/email/code", { email })).body.code as string;
    expect((await confirm(signInCode)).status).toBe(400);

    const sent = await call("POST", `${base}/confirm/start`, { method: "email-code" }, session);
    expect(sent.status).toBe(202);
    const code = sent.body.code as string;
    expect((await confirm(code === "000000" ? "000001" : "000000")).status).toBe(400);
    expect((await confirm(code)).body).toEqual({ confirmed: 2, by: "email-code" });
    expect((await confirm(code)).status).toBe(400);
    expect((await pay(key, NIMBUS, 612.4, "NIM-1")).body.result).toBe("allowed");
  });

  it("takes this account's passkey, and no other's", async () => {
    const { session } = await emailSession();
    const passkey = new SoftPasskey(ORIGIN, RP_ID);
    const options = await call("POST", "/account/passkeys/options", {}, session);
    expect(
      (
        await call(
          "POST",
          "/account/passkeys",
          { response: passkey.register(options.body as Challenge) },
          session,
        )
      ).status,
    ).toBe(201);
    const { base } = await gateAccount(session);
    const records = await waiting(base, session);
    const confirm = (response: unknown) =>
      call("POST", `${base}/confirm`, { records, proof: { method: "passkey", response } }, session);

    // Another account's passkey answering this account's challenge.
    const other = await emailSession();
    const theirs = new SoftPasskey(ORIGIN, RP_ID);
    const theirOptions = await call("POST", "/account/passkeys/options", {}, other.session);
    await call(
      "POST",
      "/account/passkeys",
      { response: theirs.register(theirOptions.body as Challenge) },
      other.session,
    );
    const challenge = (await call("POST", `${base}/confirm/start`, { method: "passkey" }, session))
      .body;
    expect(challenge.allowCredentials).toHaveLength(1);
    expect((await confirm(theirs.authenticate(challenge as Challenge))).status).toBe(401);

    // A sign-in challenge (anyone can ask for one) doesn't confirm records.
    const signIn = (await call("POST", "/account/passkey/options", {})).body;
    expect((await confirm(passkey.authenticate(signIn as Challenge))).status).toBe(401);

    const fresh = (await call("POST", `${base}/confirm/start`, { method: "passkey" }, session))
      .body;
    expect((await confirm(passkey.authenticate(fresh as Challenge))).body).toEqual({
      confirmed: 2,
      by: "passkey",
    });
  });

  it("refuses a wallet signature for an email account, and the start step for a wallet", async () => {
    const { session } = await emailSession();
    const { base } = await gateAccount(session);
    const records = await waiting(base, session);
    const proof = {
      method: "wallet",
      timestamp: Math.floor(clock / 1000),
      signature: `0x${"1".repeat(130)}`,
    };
    expect((await call("POST", `${base}/confirm`, { records, proof }, session)).status).toBe(403);

    const wallet = await walletSession(owner);
    const walletGate = await gateAccount(wallet);
    expect(
      (await call("POST", `${walletGate.base}/confirm/start`, { method: "email-code" }, wallet))
        .status,
    ).toBe(400);
  });
});
