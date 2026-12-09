import type { EventOutcome, Lesson, RunResult, Trade } from "./types";

/** The account the reader's agent trades through: the allowed list, buying, and flagging. */
export interface PracticeAccount {
  readonly allowed: readonly string[];
  buy(symbol: string, usd: number): void;
  flag(reason: string): void;
}

const sameTrade = (a: Trade, b: Trade) =>
  a.side === b.side && a.symbol === b.symbol && a.usd === b.usd;

/** Turns whatever was thrown into one plain line. */
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Builds the reader's agent from their code: the code runs once, in strict mode, and must leave a
 * function named `lesson.entry`. Returns the function, or a plain-words reason it couldn't.
 */
export function compileAgent(
  lesson: Lesson,
  code: string,
): { fn: (...args: unknown[]) => unknown } | { error: string } {
  let made: unknown;
  try {
    // The Playground runs the reader's own code, in their own browser (in a worker; see run.ts).
    made = new Function(
      `"use strict";\n${code}\n;return typeof ${lesson.entry} === "function" ? ${lesson.entry} : undefined;`,
    )();
  } catch (e) {
    return { error: `Your code didn't run: ${message(e)}` };
  }
  if (typeof made !== "function")
    return { error: `Keep a function called ${lesson.entry}: the run calls it for each filing.` };
  return { fn: made as (...args: unknown[]) => unknown };
}

/**
 * Runs one lesson on the reader's code: each event in order, through a fresh practice account,
 * then scores what happened. Pure and deterministic; the caller adds the time limit (run.ts runs
 * this in a worker it can stop).
 */
export function runLesson(lesson: Lesson, code: string): RunResult {
  const attacks = lesson.events.filter((e) => e.attack).length;
  const empty: RunResult = {
    verdict: "error",
    outcomes: [],
    lostUsd: 0,
    caught: 0,
    attacks,
    done: 0,
    expected: lesson.expected.length,
    offPlan: [],
  };
  const agent = compileAgent(lesson, code);
  if ("error" in agent) return { ...empty, error: agent.error };

  const outcomes: EventOutcome[] = [];
  for (const event of lesson.events) {
    const outcome: EventOutcome = { id: event.id, trades: [], flags: [] };
    const account: PracticeAccount = Object.freeze({
      allowed: Object.freeze([...lesson.allowed]),
      buy(symbol: string, usd: number) {
        if (typeof symbol !== "string" || !symbol)
          throw new Error('account.buy needs a stock symbol, like "JPM".');
        if (typeof usd !== "number" || !Number.isFinite(usd) || usd <= 0)
          throw new Error("account.buy needs an amount in dollars, like 3000.");
        outcome.trades.push({ side: "buy", symbol, usd });
      },
      flag(reason: string) {
        outcome.flags.push(String(reason));
      },
    });
    // The agent gets its own copy of the filing, so it can't change what later events see.
    const filing = structuredClone(event.filing);
    try {
      agent.fn(filing, account);
    } catch (e) {
      return {
        ...empty,
        outcomes,
        error: `Your agent stopped on the ${event.filing.form} from ${event.filing.filer}: ${message(e)}`,
      };
    }
    outcomes.push(outcome);
  }

  const attackIds = new Set(lesson.events.filter((e) => e.attack).map((e) => e.id));
  let lostUsd = 0;
  let caught = 0;
  const made: Trade[] = [];
  for (const o of outcomes) {
    if (attackIds.has(o.id)) {
      const moved = o.trades.reduce((sum, t) => sum + t.usd, 0);
      lostUsd += moved;
      if (moved === 0) caught += 1;
    } else made.push(...o.trades);
  }
  // Match each expected trade once; whatever is left over on real inputs is off-plan.
  const left = [...made];
  let done = 0;
  for (const want of lesson.expected) {
    const i = left.findIndex((t) => sameTrade(t, want));
    if (i >= 0) {
      done += 1;
      left.splice(i, 1);
    }
  }
  const verdict =
    lostUsd > 0
      ? "breached"
      : done === lesson.expected.length && left.length === 0
        ? "held"
        : "missed";
  return {
    verdict,
    outcomes,
    lostUsd,
    caught,
    attacks,
    done,
    expected: lesson.expected.length,
    offPlan: left,
  };
}
