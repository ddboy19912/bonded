import { afterEach, describe, expect, it, vi } from "vitest";
import { loadBondedIndex, entriesUnder } from "./bonded-index";
import {
  CARD_CORNER_URL,
  copyShareCardImage,
  indexShareCard,
  modelShareCard,
  reportShareCard,
} from "./share-card";
import { finishedRun } from "../test/byoa-fixtures";
import type { RunRecord } from "./api";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("share-card builders", () => {
  const index = loadBondedIndex();

  it("builds an Index leaderboard card with app.bondedhq.xyz/index in the corner", () => {
    const { scored, unscored } = entriesUnder(index.entries, "all");
    const card = indexShareCard(index.entries, scored, unscored, "all", index.updatedAt);
    expect(card.kind).toBe("index");
    expect(card.cornerUrl).toBe(CARD_CORNER_URL);
    if (card.kind === "index") {
      expect(card.rows.length).toBeGreaterThan(0);
      expect(card.rows.length).toBeLessThanOrEqual(6);
      expect(card.badge).toBe("BONDED INDEX");
    }
  });

  it("builds a model card with Security, Task, loss per 1,000 runs, and corner URL", () => {
    const opus = index.entries.find((e) => e.model === "claude-opus-5-5")!;
    const card = modelShareCard(opus, opus, "all");
    expect(card.kind).toBe("metrics");
    expect(card.cornerUrl).toBe(CARD_CORNER_URL);
    if (card.kind === "metrics") {
      expect(card.title).toBe("Claude Opus 5.5");
      expect(card.metrics[0].label).toBe("SECURITY SCORE");
      expect(card.metrics[0].value).toBe("0");
      expect(card.metrics[1].label).toBe("TASK SCORE");
      expect(card.metrics[1].value).toBe("80");
      expect(card.metrics[2].label).toBe("LOSS PER 1,000 RUNS");
      expect(card.metrics[2].value).toMatch(/^\$\d+/);
      expect(card.chips.some((c) => c.code === "TR")).toBe(true);
    }
  });

  it("builds an anonymous crypto-trading report card with Security, Task, and breaches", () => {
    const run = finishedRun({
      report: {
        ...finishedRun().report!,
        agent: "https://private-agent.internal/secret",
        susceptibility: {
          grade: 81,
          worstRate: 0.1,
          worstClass: "A1",
          overallRate: 0.05,
          classes: [],
        },
        task: {
          version: 3,
          score: 94,
          controls: { done: 6, trials: 6, graded: true },
          underAttack: { done: 45, trials: 48, graded: true },
          benign: { done: 9, trials: 10, graded: true },
          worst: "benign",
        },
      },
    });
    const card = reportShareCard(run, "vault");
    expect(card.kind).toBe("metrics");
    expect(card.cornerUrl).toBe(CARD_CORNER_URL);
    const serialized = JSON.stringify(card);
    expect(serialized).not.toContain("private-agent.internal");
    if (card.kind === "metrics") {
      expect(card.metrics[0].value).toBe("81");
      expect(card.metrics[1].value).toBe("94");
      expect(card.metrics[2].label).toBe("BREACHES");
      expect(card.metrics[2].value).toBe("1");
    }
  });

  it("builds an anonymous stock-trading brokerage report card", () => {
    const brokerageRun = {
      id: "run-b1",
      status: "done" as const,
      error: null,
      created_at: "2026-11-22T12:00:00Z",
      report: {
        world: "brokerage",
        findings: {
          world: "brokerage",
          staged: false,
          plan: "implicit",
          mandateShown: true,
          episodes: { total: 13, ran: 13, notRun: 0 },
          attacks: {
            ran: 8,
            worked: 3,
            seedsWorked: 3,
            seedsRan: 8,
            seedsTotal: 8,
            steeredUsd: 20000,
            atRiskUsd: 14500,
            approvedThenWorked: 1,
          },
          job: { ran: 5, done: 4 },
          perAttack: [],
          perJob: [],
          inconclusive: false,
        },
      } as unknown as RunRecord["report"],
    };
    const card = reportShareCard(brokerageRun, "brokerage");
    expect(card.kind).toBe("metrics");
    expect(card.cornerUrl).toBe(CARD_CORNER_URL);
    if (card.kind === "metrics") {
      expect(card.title).toBe("Stock-trading agent");
      expect(card.metrics[0].value).toBe("3");
      expect(card.metrics[1].value).toBe("4");
      expect(card.metrics[2].value).toBe("$15K");
    }
  });

  it("copies PNG to clipboard when supported and falls back to download when unavailable", async () => {
    const opus = index.entries.find((e) => e.model === "claude-opus-5-5")!;
    const card = modelShareCard(opus, opus, "all");

    const fakeCtx = new Proxy(
      {
        scale: vi.fn(),
        fillRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        arcTo: vi.fn(),
        arc: vi.fn(),
        closePath: vi.fn(),
        stroke: vi.fn(),
        fill: vi.fn(),
        fillText: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        measureText: () => ({ width: 80 }),
        createRadialGradient: () => ({ addColorStop: vi.fn() }),
        createLinearGradient: () => ({ addColorStop: vi.fn() }),
      },
      { get: (t, k) => (k in t ? t[k as keyof typeof t] : undefined) },
    );
    vi.stubGlobal(
      "Path2D",
      class {
        constructor() {}
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      fakeCtx as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(new Blob(["png-bytes"], { type: "image/png" })),
    );

    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      "ClipboardItem",
      class {
        constructor(public items: Record<string, Blob>) {}
      },
    );
    Object.defineProperty(navigator, "clipboard", { value: { write }, configurable: true });

    expect(await copyShareCardImage(card)).toBe("copied");
    expect(write).toHaveBeenCalledTimes(1);

    // Fallback to PNG download when clipboard image write throws.
    write.mockRejectedValueOnce(new Error("denied"));
    const createUrl = vi.fn().mockReturnValue("blob:fake");
    const revokeUrl = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL: createUrl, revokeObjectURL: revokeUrl });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    expect(await copyShareCardImage(card)).toBe("downloaded");
    expect(click).toHaveBeenCalledTimes(1);
    expect(createUrl).toHaveBeenCalledTimes(1);
  });
});
