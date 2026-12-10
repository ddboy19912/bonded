import { expect } from "vitest";
import { gateConfirmMessage, type GateConfirmRecord } from "@bondedhq/shared";
import type { PrivateKeyAccount } from "viem/accounts";
import type { createApi } from "../src/index.js";

/**
 * Confirms every record waiting on a gate account (apps/api/GATE.md, "Confirming records"), the
 * way a wallet owner does: a fresh signature over the records, through the real route. Tests
 * whose records stand for ones the business already trusts call it after writing them.
 */
export async function confirmAll(
  app: ReturnType<typeof createApi>,
  o: { base: string; session: string; owner: PrivateKeyAccount; chainId: number; nowMs: number },
): Promise<number> {
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${o.session}` };
  const res = await app.request(`${o.base}/unconfirmed`, { headers });
  expect(res.status).toBe(200);
  const waiting = (await res.json()) as {
    vendors: { id: string; account: string; cardMerchant: { key: string } | null }[];
    invoices: { id: string }[];
    refunds: { id: string }[];
  };
  const records: GateConfirmRecord[] = [
    ...waiting.vendors.map((v) => ({
      type: "vendor" as const,
      id: v.id,
      account: v.account,
      cardMerchantKey: v.cardMerchant?.key ?? null,
    })),
    ...waiting.invoices.map((i) => ({ type: "invoice" as const, id: i.id })),
    ...waiting.refunds.map((r) => ({ type: "refund" as const, id: r.id })),
  ];
  if (!records.length) return 0;
  const gateAccountId = o.base.split("/")[3]!;
  const timestamp = Math.floor(o.nowMs / 1000);
  const signature = await o.owner.signMessage({
    message: gateConfirmMessage({
      chainId: o.chainId,
      wallet: o.owner.address,
      gateAccountId,
      records,
      timestamp,
    }),
  });
  const done = await app.request(`${o.base}/confirm`, {
    method: "POST",
    headers,
    body: JSON.stringify({ records, proof: { method: "wallet", timestamp, signature } }),
  });
  expect(done.status).toBe(200);
  return ((await done.json()) as { confirmed: number }).confirmed;
}
