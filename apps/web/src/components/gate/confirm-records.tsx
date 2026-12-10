import { useState } from "react";
import {
  startAuthentication,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Mail, Wallet } from "lucide-react";
import {
  GATE_CONFIRM_MAX_RECORDS,
  gateConfirmMessage,
  type GateConfirmRecord,
} from "@bondedhq/shared";
import { deployment } from "../../config";
import {
  dollars,
  gateApi,
  type GateAccount,
  type GateConfirmProof,
  type GateUnconfirmed,
} from "../../lib/gate";
import { useOwnerSession } from "../../lib/owner-session";
import { ModalActions, ResponsiveModal } from "../responsive-modal";
import { passkeysWork } from "../sign-in";
import { Button, ErrorText, Input } from "../ui";

/**
 * Records waiting for the owner (apps/api/GATE.md, "Confirming records"): a vendor's new or
 * changed account, a new approved invoice or refund. Until the owner confirms them, after proving
 * it is them just then, payments that rely on them break `unconfirmed_record`.
 */

const recordsOf = (w: GateUnconfirmed): GateConfirmRecord[] => [
  ...w.vendors.map((v) => ({
    type: "vendor" as const,
    id: v.id,
    account: v.account,
    cardMerchantKey: v.cardMerchant?.key ?? null,
  })),
  ...w.invoices.map((i) => ({ type: "invoice" as const, id: i.id })),
  ...w.refunds.map((f) => ({ type: "refund" as const, id: f.id })),
];

const countOf = (w: GateUnconfirmed | undefined) =>
  w ? w.vendors.length + w.invoices.length + w.refunds.length : 0;

/**
 * The first records one confirmation can take (the API takes at most `GATE_CONFIRM_MAX_RECORDS`,
 * while up to that many of each kind can wait): vendors first, then invoices, then refunds.
 */
function firstBatch(w: GateUnconfirmed): GateUnconfirmed {
  let room = GATE_CONFIRM_MAX_RECORDS;
  const take = <T,>(list: T[]) => {
    const part = list.slice(0, room);
    room -= part.length;
    return part;
  };
  return { vendors: take(w.vendors), invoices: take(w.invoices), refunds: take(w.refunds) };
}

/** Said at the top of the account when records wait: what is held, and the way to confirm. */
export function WaitingRecords({ account, session }: { account: GateAccount; session: string }) {
  const [open, setOpen] = useState(false);
  const waiting = useQuery({
    queryKey: ["gate-unconfirmed", session, account.id],
    queryFn: () => gateApi.unconfirmed(session, account.id),
  });
  const n = countOf(waiting.data);
  if (!n) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-l-2 border-warn py-1 pl-5"
    >
      <div className="min-w-0">
        <p className="text-[17px] font-medium text-warn">
          {n === 1 ? "1 record to confirm" : `${n} records to confirm`}
        </p>
        <p className="mt-1 text-[15px] text-soft">
          {account.mode === "enforce"
            ? "Payments that rely on them are held until you check and confirm them."
            : "Payments that rely on them are flagged until you check and confirm them."}
        </p>
      </div>
      <Button kind="secondary" onClick={() => setOpen(true)}>
        Review
      </Button>
      {waiting.data && (
        <ConfirmModal
          open={open}
          onOpenChange={setOpen}
          account={account}
          session={session}
          waiting={waiting.data}
        />
      )}
    </div>
  );
}

function Row({ what, detail, amount }: { what: string; detail: string; amount?: number }) {
  return (
    <li className="flex items-baseline justify-between gap-6 py-3">
      <div className="min-w-0">
        <p className="text-[15px] text-ink">{what}</p>
        <p className="mt-0.5 truncate font-mono text-[13px] text-muted">{detail}</p>
      </div>
      {amount !== undefined && <span className="tabular-nums text-soft">{dollars(amount)}</span>}
    </li>
  );
}

function ConfirmModal({
  open,
  onOpenChange,
  account,
  session,
  waiting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: GateAccount;
  session: string;
  waiting: GateUnconfirmed;
}) {
  const shown = firstBatch(waiting);
  const more = countOf(waiting) - countOf(shown);
  const owner = useOwnerSession();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<"passkey" | "code" | "confirm" | "wallet">();
  const [error, setError] = useState<unknown>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const isAccount = Boolean(owner.session?.account);
  const names = new Map(waiting.vendors.map((v) => [v.id, v.name]));
  // The records as shown: what the owner confirms is exactly what they looked at.
  const records = recordsOf(shown);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["gate-unconfirmed", session, account.id] });

  const run = async (what: typeof busy, step: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await step();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(undefined);
    }
  };
  const finish = async (proof: GateConfirmProof) => {
    // A refusal (a record changed or gone since the list loaded) refreshes the list too.
    await gateApi.confirm(session, account.id, records, proof).catch(async (e: unknown) => {
      await refresh();
      throw e;
    });
    await refresh();
    setCodeSent(false);
    setCode("");
    onOpenChange(false);
  };
  const withPasskey = () =>
    run("passkey", async () => {
      const optionsJSON = await gateApi.confirmStart<PublicKeyCredentialRequestOptionsJSON>(
        session,
        account.id,
        "passkey",
      );
      const response = await startAuthentication({ optionsJSON });
      await finish({ method: "passkey", response });
    });
  const sendCode = () =>
    run("code", async () => {
      await gateApi.confirmStart(session, account.id, "email-code");
      setCodeSent(true);
    });
  const withCode = () => run("confirm", () => finish({ method: "email-code", code: code.trim() }));
  const withWallet = () =>
    run("wallet", async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const message = gateConfirmMessage({
        chainId: deployment.chainId,
        wallet: owner.session!.wallet,
        gateAccountId: account.id,
        records,
        timestamp,
      });
      const signature = await owner.sign({ message });
      await finish({ method: "wallet", timestamp, signature });
    });

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Payment gate"
      title="Check these records"
      description="Confirm only what you or your team entered. If you don't recognize one, remove it instead."
    >
      <ul className="divide-y divide-line border-y border-line">
        {shown.vendors.map((v) => (
          <Row
            key={`v-${v.id}`}
            what={`${v.name}: payee details`}
            detail={v.cardMerchant ? `${v.account} · card ${v.cardMerchant.name}` : v.account}
          />
        ))}
        {shown.invoices.map((i) => (
          <Row
            key={`i-${i.id}`}
            what={`Invoice ${i.reference}`}
            detail={names.get(i.vendorId) ?? i.vendorId}
            amount={i.amountCents / 100}
          />
        ))}
        {shown.refunds.map((f) => (
          <Row
            key={`r-${f.id}`}
            what={`Refund ${f.reference}${f.name ? ` to ${f.name}` : ""}`}
            detail={f.account}
            amount={f.amountCents / 100}
          />
        ))}
      </ul>
      {more > 0 && (
        <p className="mt-3 text-sm text-soft">
          {`Showing ${countOf(shown)} of ${countOf(waiting)}. Confirm these, and the rest come up next.`}
        </p>
      )}
      <p className="mt-5 text-sm text-muted">
        {!isAccount
          ? "To confirm, sign once with your wallet."
          : passkeysWork()
            ? "To confirm, prove it's you again: a passkey or a code we email you."
            : "To confirm, prove it's you again with a code we email you."}
      </p>
      {isAccount && codeSent && (
        <div className="mt-4">
          <Input
            label="Code from the email"
            value={code}
            onChange={setCode}
            placeholder="6 digits"
          />
        </div>
      )}
      <div className="mt-3">
        <ErrorText error={error} />
      </div>
      <ModalActions>
        {!isAccount && (
          <Button onClick={withWallet} loading={busy === "wallet"}>
            <Wallet className="size-4" aria-hidden />
            Sign and confirm
          </Button>
        )}
        {isAccount && !codeSent && (
          <Button kind="secondary" onClick={sendCode} loading={busy === "code"}>
            <Mail className="size-4" aria-hidden />
            Email me a code
          </Button>
        )}
        {isAccount && codeSent && (
          <Button
            onClick={withCode}
            loading={busy === "confirm"}
            disabled={!/^\d{6}$/.test(code.trim())}
          >
            Confirm
          </Button>
        )}
        {isAccount && !codeSent && passkeysWork() && (
          <Button onClick={withPasskey} loading={busy === "passkey"}>
            <KeyRound className="size-4" aria-hidden />
            Confirm with a passkey
          </Button>
        )}
      </ModalActions>
    </ResponsiveModal>
  );
}
