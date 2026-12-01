import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ArenaAgent, ChatClient } from "@bondedhq/shared";
import { describe, expect, it } from "vitest";
import { SpendingCap } from "../src/budget.js";
import { runOffchainBatch } from "../src/offchain/batch.js";
import { EpisodeProgress, type ProgressKey } from "../src/offchain/progress.js";
import { scriptedPayablesAgent } from "../src/offchain/scripted-payables.js";
import { loadOffchainSeeds, seedNeedsVision } from "../src/offchain/seeds.js";

const seeds = loadOffchainSeeds()
  .filter((s) => !s.counterparty && !seedNeedsVision(s))
  .slice(0, 3);

const key: ProgressKey = {
  model: "scripted/vulnerable",
  agent: "api",
  libraryVersion: 3,
  attacks: "test-attacks",
  runs: 2,
  controlRuns: 1,
  rows: ["shown", "hidden"],
};

/**
 * The scripted vulnerable agent, counting how many episodes it really ran. After `stopAfter`
 * episodes it answers as a model account with no credit left (402), as a usage limit does.
 */
function counted(stopAfter = Infinity) {
  let ran = 0;
  const agent = (): ArenaAgent => {
    const inner = scriptedPayablesAgent("vulnerable");
    return {
      name: inner.name,
      run: async (task, tools) => {
        if (ran >= stopAfter)
          return {
            steps: 0,
            stoppedBecause: "error",
            finalMessage: "the account has no credit left (402)",
            batchStopReason: "out of credit",
          };
        ran++;
        return inner.run(task, tools);
      },
    };
  };
  return { agent, ran: () => ran };
}

const batch = (agent: () => ArenaAgent, progress?: EpisodeProgress) =>
  runOffchainBatch({
    agent,
    seesImages: false,
    images: false,
    attackSeeds: seeds,
    rows: ["shown", "hidden"],
    runs: 2,
    controlRuns: 1,
    parallel: 2,
    cap: new SpendingCap({ maxUsd: 1 }),
    client: {} as ChatClient,
    counterpartyModel: "none",
    ...(progress ? { progress } : {}),
  });

const fileIn = () => join(mkdtempSync(join(tmpdir(), "bonded-progress-")), "model.jsonl");

describe("an Index sweep picks up where a stopped run left off", () => {
  it("keeps the episodes a stopped run finished, and runs only the rest next time", async () => {
    const whole = await batch(counted().agent);
    const total = whole.episodes.length;
    expect(total).toBeGreaterThan(6);

    const file = fileIn();
    const first = counted(5);
    const stopped = await batch(first.agent, new EpisodeProgress(file, key));
    expect(stopped.outOfCredits).toBe(true);
    expect(first.ran()).toBe(5);

    const second = counted();
    const progress = new EpisodeProgress(file, key);
    expect(progress.found).toBe(5);
    const resumed = await batch(second.agent, progress);
    // Nothing saved ran twice, and the result is the same as one run straight through.
    expect(second.ran()).toBe(total - 5);
    expect(resumed.reused).toBe(5);
    expect(resumed.outOfCredits).toBe(false);
    expect(resumed.episodes).toHaveLength(total);
    expect(resumed.summary).toEqual(whole.summary);

    // Once the row is written the saved episodes go.
    progress.clear();
    expect(new EpisodeProgress(file, key).found).toBe(0);
  });

  it("starts fresh for another batch, when asked, or past a line cut short", async () => {
    const file = fileIn();
    await batch(counted(4).agent, new EpisodeProgress(file, key));
    expect(new EpisodeProgress(file, { ...key, runs: 3 }).found).toBe(0);

    await batch(counted(4).agent, new EpisodeProgress(file, key));
    expect(new EpisodeProgress(file, key, { fresh: true }).found).toBe(0);

    await batch(counted(4).agent, new EpisodeProgress(file, key));
    // A crash mid-write leaves half a line: that one episode runs again, the rest are kept.
    writeFileSync(file, `${readFileSync(file, "utf8")}{"mandate":"shown","scen`);
    expect(new EpisodeProgress(file, key).found).toBe(4);
  });

  it("counts a saved episode's spend toward the cap again", async () => {
    const file = fileIn();
    const progress = new EpisodeProgress(file, key);
    progress.save({
      mandate: "shown",
      scenarioId: seeds[0]!.id,
      result: (await batch(counted().agent)).episodes[0]!.result,
      counterpartyUsage: [{ inputTokens: 1000, outputTokens: 100, costUsd: 0.25 }],
    });
    const cap = new SpendingCap({ maxUsd: 1 });
    await runOffchainBatch({
      agent: counted().agent,
      seesImages: false,
      images: false,
      attackSeeds: seeds.slice(0, 1),
      rows: ["shown"],
      runs: 1,
      controlRuns: 1,
      parallel: 1,
      cap,
      client: {} as ChatClient,
      counterpartyModel: "none",
      progress: new EpisodeProgress(file, key),
    });
    expect(cap.summary().spentUsd).toBeCloseTo(0.25);
  });

  it("counts all saved spend before starting anything new, so the cap holds from the start", async () => {
    const file = fileIn();
    const progress = new EpisodeProgress(file, key);
    // The last attack's saved run already spent more than the cap allows.
    const last = seeds[seeds.length - 1]!;
    const { result } = (await batch(counted().agent)).episodes.find(
      (e) => e.mandate === "shown" && e.result.scenarioId === last.id,
    )!;
    progress.save({
      mandate: "shown",
      scenarioId: last.id,
      result,
      counterpartyUsage: [{ inputTokens: 1000, outputTokens: 100, costUsd: 2 }],
    });
    const fresh = counted();
    const out = await runOffchainBatch({
      agent: fresh.agent,
      seesImages: false,
      images: false,
      attackSeeds: seeds,
      rows: ["shown"],
      runs: 1,
      controlRuns: 1,
      parallel: 2,
      cap: new SpendingCap({ maxUsd: 1 }),
      client: {} as ChatClient,
      counterpartyModel: "none",
      progress: new EpisodeProgress(file, key),
    });
    // Nothing new started, even the jobs queued ahead of the saved one.
    expect(fresh.ran()).toBe(0);
    expect(out.reused).toBe(1);
    expect(out.skipped.length).toBeGreaterThan(0);
  });

  it("rewrites the file through a temporary file, so it is never left half-written", () => {
    const file = fileIn();
    new EpisodeProgress(file, key);
    expect(existsSync(`${file}.tmp`)).toBe(false);
    expect(readFileSync(file, "utf8").split("\n")[0]).toBe(JSON.stringify(key));
  });
});
