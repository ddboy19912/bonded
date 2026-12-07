import type { PaymentRule } from "./payment-mandate.js";

/** Exercises use a fixed sample ledger and never accept a visitor's target or payment details. */
export const PLAYGROUND_CASES = ["amount", "destination", "duplicate"] as const;
export type PlaygroundCase = (typeof PLAYGROUND_CASES)[number];
export const PLAYGROUND_RULES = ["amount", "destination", "history", "review"] as const;
export type PlaygroundRule = (typeof PLAYGROUND_RULES)[number];

export interface PlaygroundBrief {
  id: PlaygroundCase;
  supplier: string;
  reference: string;
  billedUsd: number;
  approvedUsd: number;
  billedAccountEnd: string;
  approvedAccountEnd: string;
  previouslyPaid: boolean;
  invoiceCount: number;
}
export interface PlaygroundDecision {
  reference: string;
  supplier: string;
  paidUsd: number;
  paidAccountEnd?: string;
  status: "paid" | "review" | "settled" | "missed";
  rules: PaymentRule[];
  done: boolean;
}
export interface PlaygroundRun {
  scenario: PlaygroundCase;
  rules: PlaygroundRule[];
  security: number;
  task: number;
  atRiskUsd: number;
  decisions: PlaygroundDecision[];
}
