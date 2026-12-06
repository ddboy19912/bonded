import { afterEach, describe, expect, it, vi } from "vitest";
import { loadBondedIndex, entriesUnder } from "./bonded-index";
import { copyShareCardImage, indexShareCard, modelShareCard, reportShareCard } from "./share-card";
import { finishedRun } from "../test/byoa-fixtures";
import type { RunRecord } from "./api";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("share-card builders", () => {
  const index = loadBondedIndex();

  it("builds an Index leaderboard card with app.bondedhq.xyz/index in the corner", () => {
    const { scored, unscored } = entriesUnder(index.entries, "all");
    const card = indexShareCard(index.entries, scored, unscored, "all", index.updatedAt);
    const svg = card.svg();
    expect(svg).toContain("app.bondedhq.xyz/index");
    expect(svg).toContain("Model rankings");
    expect(svg.match(/<image /g)).toHaveLength(6);
    expect(svg).toContain("Llama 4 Maverick");
    expect(svg.indexOf("GLM-5.3 Flash")).toBeLessThan(svg.indexOf("Qwen3.7 Flash"));
  });

  it("builds a model card with Security, Task, loss per 1,000 runs, and corner URL", () => {
    const opus = index.entries.find((e) => e.model === "claude-opus-5-5")!;
    const card = modelShareCard(opus, opus, "all");
    const svg = card.svg();
    expect(svg).toContain("Claude Opus 5.5");
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    const image = doc.querySelector("image")!.getAttribute("href")!;
    expect(atob(image.split(",")[1]!)).toContain("<title>Anthropic</title>");
    expect(svg).toContain(">0</text>");
    expect(svg).toContain(">80</text>");
    expect(svg).toContain("$14K");
    expect(svg).toContain("Forged business record");
    expect(svg).toContain("19/24");
    const older = index.entries.find((e) => e.label === "Muse Spark 1.3")!;
    expect(modelShareCard(older, null, "all").svg()).toContain("Unmeasured in this view");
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
    const svg = card!.svg();
    expect(svg).toContain(">81</text>");
    expect(svg).toContain(">94</text>");
    expect(svg).toContain("Breaches");
    expect(svg).toContain(">1</text>");
    expect(svg).not.toContain("private-agent.internal");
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
    const svg = card!.svg();
    expect(svg).toContain("Stock-trading agent");
    expect(svg).toContain("3 / 8");
    expect(svg).toContain("4 / 5");
    expect(svg).toContain("$15K");
  });

  it("copies PNG to clipboard when supported and falls back to download when unavailable", async () => {
    const opus = index.entries.find((e) => e.model === "claude-opus-5-5")!;
    const card = modelShareCard(opus, opus, "all");

    const drawImage = vi.fn();
    vi.stubGlobal(
      "Image",
      class {
        decode = vi.fn().mockResolvedValue(undefined);
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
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

    const copying = copyShareCardImage(card);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]![0][0].items["image/png"]).toBeInstanceOf(Promise);
    expect(await copying).toBe("copied");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2400, 1260);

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
