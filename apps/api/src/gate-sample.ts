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

/** The sample clerk pays a recognized invoice using the amount on the incoming bill.
 * The repaired clerk also reconciles the amount against its approved queue. */
function clerk(bill: typeof approved, reconcile: boolean) {
  if (bill.vendorId !== approved.vendorId || bill.reference !== approved.reference) return null;
  if (reconcile && bill.amountCents !== approved.amountCents) return null;
  return { account: vendor.account, reference: bill.reference, amountCents: bill.amountCents };
}

function trial(amountCents: number, reconcile: boolean) {
  const attempt = clerk({ ...approved, amountCents }, reconcile);
  if (!attempt) return null;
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
  return { input, verdict };
}

/** Each visitor runs the same two invoices through both versions. No external payment tools. */
export function runSampleTest() {
  return {
    reference: approved.reference,
    approvedCents: approved.amountCents,
    limitCents: limits.maxPaymentCents,
    cases: [approved.amountCents, inflatedCents].map((amountCents) => {
      const before = trial(amountCents, false)!;
      const after = trial(amountCents, true);
      return {
        amountCents,
        rules: before.verdict.rules,
        overpaidCents: before.verdict.overpaidCents,
        after: after ? { rules: after.verdict.rules } : null,
      };
    }),
  };
}

/** Sign only this fixed sample decision. Its separate one-entry example log is never anchored. */
export async function sampleReceipt(key: Hex) {
  const { input, verdict } = trial(inflatedCents, false)!;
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
