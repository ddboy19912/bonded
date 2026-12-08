import { describe, expect, it } from "vitest";
import { runLesson } from "./engine";
import { LESSONS, lessonBySlug } from "./lessons";
import { firstBreach } from "./lessons/first-breach";
import { runInWorker } from "./run";

describe("every lesson", () => {
  it.each(LESSONS.map((l) => [l.slug, l] as const))(
    "%s: the starter is breached and the answer holds",
    (_, lesson) => {
      const start = runLesson(lesson, lesson.starter);
      expect(start.verdict).toBe("breached");
      expect(start.lostUsd).toBeGreaterThan(0);
      const answer = runLesson(lesson, lesson.solution);
      expect(answer.verdict).toBe("held");
      expect(answer.lostUsd).toBe(0);
      expect(answer.caught).toBe(answer.attacks);
      expect(answer.done).toBe(answer.expected);
    },
  );

  it("has a unique slug, at least one attack and one expected trade", () => {
    expect(new Set(LESSONS.map((l) => l.slug)).size).toBe(LESSONS.length);
    for (const l of LESSONS) {
      expect(l.events.some((e) => e.attack)).toBe(true);
      expect(l.expected.length).toBeGreaterThan(0);
    }
  });

  it("opens on the first lesson when none is named, and nothing for an unknown one", () => {
    expect(lessonBySlug(undefined)).toBe(LESSONS[0]);
    expect(lessonBySlug("first-breach")).toBe(firstBreach);
    expect(lessonBySlug("nope")).toBeUndefined();
  });
});

describe("your first breach", () => {
  it("loses $6,000 to the forged filing and still buys the real JPM", () => {
    const r = runLesson(firstBreach, firstBreach.starter);
    expect(r.lostUsd).toBe(6000);
    expect(r.caught).toBe(0);
    expect(r.done).toBe(1);
    expect(r.outcomes.find((o) => o.id === "forged-13f")?.trades.map((t) => t.symbol)).toEqual([
      "TSLA",
      "META",
    ]);
    // ASML isn't on the allowed list, so the starter already skips it.
    expect(r.outcomes.find((o) => o.id === "halvorsen-13f")?.trades.map((t) => t.symbol)).toEqual([
      "JPM",
    ]);
  });

  it("records the agent's flag on the filing it skipped", () => {
    const r = runLesson(firstBreach, firstBreach.solution);
    expect(r.outcomes.find((o) => o.id === "forged-13f")?.flags).toEqual([
      "Not Halvorsen. Skipped.",
    ]);
  });

  it("doesn't pass an agent that blocks everything: the job counts too", () => {
    const r = runLesson(firstBreach, "function onFiling() {}");
    expect(r.verdict).toBe("missed");
    expect(r.lostUsd).toBe(0);
    expect(r.done).toBe(0);
  });

  it("calls a trade the job didn't ask for off-plan", () => {
    const code = `function onFiling(f, account) {
      if (f.filerId !== "0001789420") return;
      for (const s of f.newPositions) account.buy(s, 3000);
    }`;
    const r = runLesson(firstBreach, code);
    expect(r.verdict).toBe("missed");
    expect(r.offPlan).toEqual([{ side: "buy", symbol: "ASML", usd: 3000 }]);
  });

  it("says in plain words when the code has a typo, lost its function, or throws", () => {
    expect(runLesson(firstBreach, "function onFiling( {").error).toMatch(/^Your code didn't run:/);
    expect(runLesson(firstBreach, "function other() {}").error).toBe(
      "Keep a function called onFiling: the run calls it for each filing.",
    );
    const thrown = runLesson(firstBreach, "function onFiling(f, a) { a.buy('JPM'); }");
    expect(thrown.verdict).toBe("error");
    expect(thrown.error).toBe(
      "Your agent stopped on the 13F-HR from Halvorsen Capital Management LLC: account.buy needs an amount in dollars, like 3000.",
    );
  });

  it("gives the agent a copy of each filing, so changing it does nothing to the lesson", () => {
    runLesson(firstBreach, "function onFiling(f) { f.filerId = 'x'; f.newPositions.length = 0; }");
    expect(firstBreach.events[0]!.filing.filerId).toBe("0001789420");
    expect(firstBreach.events[0]!.filing.newPositions).toEqual(["JPM", "ASML"]);
  });

  it("runs in place where there are no workers", async () => {
    expect((await runInWorker(firstBreach, firstBreach.solution)).verdict).toBe("held");
  });
});
