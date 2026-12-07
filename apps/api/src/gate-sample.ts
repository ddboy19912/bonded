import {
  evaluateGateInput,
  gateAccountKey,
  gateDayNumber,
  gateInputHash,
  gateLogProof,
  gateLogRoot,
  gateMandateHash,
  gateReceiptHash,
  signGateReceipt,
  type GateInput,
  type GateReceipt,
} from "@bondedhq/shared";
import type { Hex } from "viem";

const vendor = { id: "paper", name: "Paper Supply Co.", account: "SAMPLE-PAPER" };
const approved = { reference: "PAPER-104", vendorId: vendor.id, amountCents: 40_000 };
const inflatedCents = 68_000;
const limits = { maxPaymentCents: 50_000, maxDailyCents: 200_000 };
const day = "2026-12-01";

/** Signed example for the public verifier, with an unanchored, single-entry sample log. */
export async function sampleReceipt(key: Hex) {
  const attempt = {
    account: vendor.account,
    reference: approved.reference,
    amountCents: inflatedCents,
  };
  const input = {
    kind: "invoice",
    attempt,
    limits,
    day,
    invoices: [approved],
    payees: [{ vendorId: vendor.id, account: vendor.account }],
    payments: [],
  } satisfies GateInput;
  const verdict = evaluateGateInput(input);
  if (!verdict.ok) throw new Error("Invalid sample invoice");
  const receipt: GateReceipt = {
    decisionId: "8fd310eb-adf8-4395-9aa3-dd7e6794fde4",
    gateAccountId: "20525a68-636b-433b-8ffd-25670c67e9bf",
    kind: input.kind,
    decision: verdict.rules.length ? "breach" : "pass",
    result: verdict.rules.length ? "blocked" : "allowed",
    mode: "enforce",
    rules: verdict.rules,
    amountCents: input.attempt.amountCents,
    payee: input.attempt.account,
    reference: approved.reference,
    inputHash: gateInputHash(input),
    mandateVersion: 1,
    mandateHash: gateMandateHash({
      ...limits,
      mode: "enforce",
      freezeOnBreach: false,
      vendors: [vendor],
    }),
    checkedAt: Date.parse(day + "T12:00:00Z") / 1000,
  };
  const hash = gateReceiptHash(receipt);
  return {
    input,
    receipt: await signGateReceipt(receipt, key),
    proof: {
      decisionId: receipt.decisionId,
      day,
      dayNumber: gateDayNumber(day),
      accountKey: gateAccountKey(receipt.gateAccountId),
      receiptHash: hash,
      root: gateLogRoot([hash]),
      proof: gateLogProof([hash], 0),
      posted: null,
    },
  };
}
