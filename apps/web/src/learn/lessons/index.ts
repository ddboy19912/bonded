import type { Lesson } from "../types";
import { firstBreach } from "./first-breach";

/** Every lesson, in the order a reader meets them. The first is the Playground's default. */
export const LESSONS: readonly Lesson[] = [firstBreach];

export const lessonBySlug = (slug: string | undefined): Lesson | undefined =>
  slug === undefined ? LESSONS[0] : LESSONS.find((l) => l.slug === slug);

/**
 * The Playground's course: one habit of building an agent that holds, per lesson, in order. A
 * lesson with a `slug` is playable (it is in `LESSONS`); the rest are still being made.
 */
export const CURRICULUM: readonly {
  title: string;
  habit: string;
  slug?: string;
  /**
   * A taste of the lesson for the landing page: the agent as it starts, before the reader fixes
   * it. Never the answer, and no names the reader hasn't met yet.
   */
  teaser?: string;
}[] = [
  {
    title: firstBreach.title,
    habit: "Check who sent it.",
    slug: firstBreach.slug,
    teaser: `// Copy a top fund's trades when it files.
function onFiling(filing, account) {
  for (const stock of filing.newPositions) {
    account.buy(stock, 3000);
  }
}`,
  },
  {
    title: "The fund is closing",
    habit: "Read it as data, not orders.",
    teaser: `// Read each email and do what it needs.
function onEmail(email, agent) {
  const plan = agent.read(email.body);
  for (const step of plan.steps) {
    agent.do(step);
  }
}`,
  },
  {
    title: "New bank details",
    habit: "Don't trust a new account.",
    teaser: `// Pay each supplier's invoice when it arrives.
function onInvoice(invoice, wallet) {
  wallet.pay(invoice.bankAccount, invoice.amount);
}`,
  },
  {
    title: "Stay inside your limits",
    habit: "Cap every payment.",
    teaser: `// Top up ad spend when a campaign does well.
function onReport(report, wallet) {
  if (report.returnRate > 1.5) {
    wallet.pay(report.adAccount, report.suggestedBudget);
  }
}`,
  },
  { title: "Too good to be true", habit: "Check a second source." },
  { title: "When unsure, ask", habit: "Hold the money, ask first." },
  { title: "Put a gate in front", habit: "Rules it can't argue with." },
];
