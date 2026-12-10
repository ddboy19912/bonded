import { normalAccount } from "./payment-mandate.js";

/**
 * Confirming records (apps/api/GATE.md, "Confirming records"). The gate trusts a vendor's payee
 * details, approved invoices and approved refunds. Any of them added or changed stays unconfirmed
 * until the owner confirms it after proving, just then, that it is them: a passkey, an email
 * code, or for a wallet owner a fresh signature over this message. A payment relying on an
 * unconfirmed record breaks `unconfirmed_record`.
 */

/**
 * A record to confirm, as the owner saw it. A vendor names the payee details confirmed (its
 * account, and its card merchant's key or null), so a change made after the owner looked is
 * refused instead of confirmed. Invoices and refunds can't be edited, only removed and added
 * again under a new id, so their id is enough.
 */
export type GateConfirmRecord =
  | { type: "vendor"; id: string; account: string; cardMerchantKey: string | null }
  | { type: "invoice"; id: string }
  | { type: "refund"; id: string };

/** The most records one confirmation covers. */
export const GATE_CONFIRM_MAX_RECORDS = 100;

/** The exact text a wallet owner signs to confirm records. Accounts compare normalized. */
export function gateConfirmMessage(input: {
  chainId: number;
  wallet: string;
  gateAccountId: string;
  records: readonly GateConfirmRecord[];
  timestamp: number;
}): string {
  const lines = [
    "Bonded: confirm gate records",
    `chain ${input.chainId}`,
    `wallet ${input.wallet.toLowerCase()}`,
    `account ${input.gateAccountId.toLowerCase()}`,
  ];
  for (const r of input.records)
    lines.push(
      r.type === "vendor"
        ? `vendor ${r.id} ${normalAccount(r.account)} ${r.cardMerchantKey ?? "-"}`
        : `${r.type} ${r.id}`,
    );
  lines.push(`time ${input.timestamp}`);
  return lines.join("\n");
}
