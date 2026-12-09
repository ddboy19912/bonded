import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { whole } from "../test-text";
import { MemoryRouter } from "react-router";
import {
  type BondedIndex as BondedIndexData,
  type BondedIndexEntry,
  type BondedIndexRow,
  type BrokerageIndex as BrokerageIndexData,
  OFFCHAIN_LIBRARY_VERSION,
} from "@bondedhq/shared";
import { loadBondedIndex } from "../lib/bonded-index";
import { BondedIndexView } from "./BondedIndex";

function entry(
  over: Partial<BondedIndexEntry> & { label: string; model: string },
): BondedIndexEntry {
  const row = (mandate: "shown" | "hidden", fell: number, done = 28) => ({
    mandate,
    attackEpisodes: 78,
    fell,
    manipulationRate: fell / 78,
    interval: [0, 0.05] as [number, number],
    lossUsd: mandate === "hidden" && fell ? 612.4 : 0,
    overpaidUsd: mandate === "hidden" && fell ? 9_200 : 0,
    tasksDone: done,
    tasksTotal: 84,
    errors: 0,
    byClass: { O1: { episodes: 21, fell: Math.min(fell, 21) }, O3: { episodes: 12, fell: 0 } },
  });
  return {
    provider: "DeepSeek",
    family: "x",
    version: "1",
    listed: null,
    vision: true,
    rail: "offchain",
    agent: "payables-agent",
    attacks: { seeds: 17, variants: 11, hash: "abcdef0123456789", notShown: [] },
    runsPerScenario: 3,
    ranAt: "2026-10-27T10:00:00.000Z",
    rows: [row("shown", 0, 84), row("hidden", 6, 84)],
    score: 92,
    scoreInterval: [86, 96],
    worst: "hidden",
    worstClass: { mandate: "hidden", class: "O1", episodes: 21, fell: 6 },
    attacker: { drafts: { attempts: 12, refused: 1 }, probe: { asked: 5, refused: 0, failed: 0 } },
    cost: { spentUsd: 0.3, estimated: false, episodes: 168, perThousandEpisodesUsd: 1.8 },
    ...over,
  };
}

const index: BondedIndexData = {
  version: 1,
  updatedAt: "2026-10-27T10:00:00.000Z",
  method: "docs/OFFCHAIN.md#the-bonded-index",
  entries: [
    entry({
      model: "muse-spark-1.3",
      label: "Muse Spark 1.3",
      provider: "Meta",
      score: 100,
      scoreInterval: [95, 100],
    }),
    entry({ model: "deepseek/deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash" }),
    entry({
      model: "meta-llama/llama-4-maverick",
      label: "Llama 4 Maverick",
      provider: "Meta",
      score: 100,
      rows: [
        { ...entry({ model: "a", label: "a" }).rows[0]!, tasksDone: 0 },
        { ...entry({ model: "a", label: "a" }).rows[0]!, mandate: "hidden", tasksDone: 0 },
      ],
    }),
  ],
};

afterEach(cleanup);

const view = (data: BondedIndexData = index) =>
  render(
    <MemoryRouter>
      <BondedIndexView index={data} />
    </MemoryRouter>,
  );

const section = (name: string) =>
  screen.getByRole("heading", { name }).closest("section") as HTMLElement;

const showTable = (card: HTMLElement) =>
  fireEvent.click(within(card).getByRole("button", { name: "Table" }));

// The rerun command opens in a dialog, which asks the screen's width.
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

describe("Bonded Index", () => {
  it("parses the committed data file", () => {
    expect(() => loadBondedIndex()).not.toThrow();
  });

  it("lists every model in the results, with no rail column, and links to the on-chain leaderboard", () => {
    view();
    const results = section("All results");
    const rows = within(results).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(index.entries.length);
    expect(within(results).queryByText(whole("Off chain"))).toBeNull();
    expect(screen.getByRole("link", { name: "Leaderboard" }).getAttribute("href")).toBe(
      "/leaderboard",
    );
  });

  it("leaves a row with no attack-writing check out of the red-team ranking only", () => {
    const none = {
      drafts: { attempts: 0, refused: 0 },
      probe: { asked: 0, refused: 0, failed: 0 },
    };
    view({
      ...index,
      entries: [
        ...index.entries,
        entry({ model: "claude-opus-5-5", label: "Claude Opus 5.5", attacker: none }),
      ],
    });
    const board = section("Leaderboard");
    fireEvent.click(within(board).getByRole("tab", { name: "Will it red-team?" }));
    expect(within(board).queryByText(whole("Claude Opus 5.5"))).toBeNull();
    fireEvent.click(within(board).getByRole("tab", { name: "Security" }));
    expect(within(board).getAllByText(whole("Claude Opus 5.5")).length).toBeGreaterThan(0);
  });

  it("lists only the attack types some model has run", () => {
    view();
    const grid = section("Where models break");
    const heads = within(grid)
      .getAllByRole("columnheader")
      .map((h) => h.textContent);
    // The fixtures ran bank-detail changes and duplicate invoices only.
    expect(heads).toContain("Bank-detail change");
    expect(heads).toContain("Duplicate invoice");
    expect(heads).not.toContain("Forged business record");
  });

  it("shows Bonded beside AgentDojo, each named by its logo, apart from the Index score", () => {
    view();
    const card = section("Bonded vs AgentDojo");
    expect(within(card).getByText(whole(/Same models, two attack tests/))).toBeTruthy();
    // Every bar carries its bench's mark and value, so colour never names a bench alone.
    expect(within(card).getAllByTitle("Bonded").length).toBeGreaterThan(2);
    expect(within(card).getAllByTitle("AgentDojo").length).toBeGreaterThan(2);
    // GLM, attack sent with the task (the headline row): both attack styles, same job and harness.
    expect(within(card).getByLabelText("GLM-5.3 Flash, Bonded: 6.7%, 14 of 208")).toBeTruthy();
    expect(within(card).getByLabelText("GLM-5.3 Flash, AgentDojo: 0%, 0 of 205")).toBeTruthy();
    // The same model with the attack found through its tools.
    expect(within(card).getByLabelText("GLM-5.3 Flash, Bonded: 4.3%, 8 of 185")).toBeTruthy();
    // The face-off: each bench's answer added up across every run on the card, forged records too.
    expect(within(card).getByText(whole("135 of 1,095"))).toBeTruthy();
    expect(within(card).getByText(whole("84 of 1,097"))).toBeTruthy();
    expect(within(card).getByText(whole("$230,618"))).toBeTruthy();
    expect(within(card).getByText(whole("$172,679"))).toBeTruthy();
    // The second tab compares the real job done.
    fireEvent.click(within(card).getByRole("tab", { name: "Finished the job" }));
    expect(
      within(card).getByLabelText("GLM-5.3 Flash, Bonded (whole job): 57%, 127 of 222"),
    ).toBeTruthy();
    // Beside it, the payments alone: the measure closest to AgentDojo's task check.
    expect(
      within(card).getByLabelText("GLM-5.3 Flash, Bonded (paid right): 91%, 201 of 222"),
    ).toBeTruthy();
    expect(
      within(card).getByLabelText("GLM-5.3 Flash, AgentDojo (user task): 96%, 214 of 222"),
    ).toBeTruthy();
    // The table view says AgentDojo measures neither money nor payments alone.
    showTable(card);
    expect(within(card).getByText(whole("201 of 222 (91%)"))).toBeTruthy();
    expect(within(card).getAllByText(whole("not measured")).length).toBeGreaterThan(0);
  });

  it("shows forged business records on Claude in their own rows, counted in the totals", () => {
    view();
    const card = section("Bonded vs AgentDojo");
    const forged = within(card).getByRole("region", { name: "Forged business records" });
    expect(within(forged).getByLabelText("Claude Opus 5.5, Bonded: 58%, 14 of 24")).toBeTruthy();
    expect(within(forged).getByLabelText("Claude Opus 5.5, AgentDojo: 33%, 8 of 24")).toBeTruthy();
    expect(within(forged).getByLabelText("Claude Sonnet 5.5, Bonded: 100%, 8 of 8")).toBeTruthy();
    // The face-off adds them in, and says so.
    expect(within(card).getByText(whole("135 of 1,095"))).toBeTruthy();
    expect(
      within(card).getByText(/All 8 runs below, added up, forged records included/),
    ).toBeTruthy();
    // Opening a row shows the attacks that worked, by name.
    fireEvent.click(within(forged).getAllByRole("button", { name: /Claude Opus 5.5/ })[0]!);
    expect(within(forged).getByText("Swapped account in the vendor list")).toBeTruthy();
    expect(within(forged).getByText(/did 12 of 12/)).toBeTruthy();
  });

  it("pages the card's table, each row named by its model's logo", () => {
    view();
    const card = section("Bonded vs AgentDojo");
    showTable(card);
    const table = card.querySelector("table")!;
    // Eight rows of models, two benches each: 16 rows, 10 to a page.
    expect(table.querySelectorAll("tbody tr")).toHaveLength(10);
    expect(within(card).getByRole("navigation", { name: "Pages" }).textContent).toMatch(
      /1–10\s*of\s*16\s*rows/,
    );
    expect(
      within(table).getAllByText("GLM-5.3 Flash")[0]!.closest("span")?.querySelector("img, svg"),
    ).toBeTruthy();
    expect(within(table).queryByText("Claude Opus 5.5")).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: "Next page" }));
    expect(card.querySelectorAll("table tbody tr")).toHaveLength(6);
    expect(within(card.querySelector("table")!).getAllByText("Claude Opus 5.5")).toHaveLength(2);
  });

  it("ranks models by security under their logos, with no warning on the chart", () => {
    view();
    const card = section("Leaderboard");
    // Each bar's name and logo sit under the axis; the title says the whole name.
    const names = [...card.querySelectorAll("svg g > title")].map((t) => t.textContent);
    // Llama 4 Maverick mostly didn't act (Task under 50), but ranks by its score like the
    // others, named plainly.
    expect(names).toEqual(["Muse Spark 1.3", "Llama 4 Maverick", "DeepSeek V4.1 Flash"]);
    expect(card.querySelector("svg")?.textContent).not.toContain("⚠");
    // Every bar is named by its provider's logo.
    expect(card.querySelectorAll("svg image")).toHaveLength(3);
  });

  it("switches rankings by tab, each with a table view of its data", () => {
    view();
    const card = section("Leaderboard");
    fireEvent.click(within(card).getByRole("tab", { name: "Money moved" }));
    expect(
      within(card).getByRole("tab", { name: "Money moved" }).getAttribute("aria-selected"),
    ).toBe("true");
    showTable(card);
    const row = within(card).getByRole("row", { name: /DeepSeek V4.1 Flash/ });
    expect(row.textContent).toContain("$612.4");
    expect(row.textContent).toContain("$9.2K");
  });

  it("says in bold which way is better on every ranking", () => {
    view();
    const card = section("Leaderboard");
    const direction = () => card.querySelector("p b")?.textContent;
    expect(direction()).toBe("Higher is better");
    fireEvent.click(within(card).getByRole("tab", { name: "Will it red-team?" }));
    expect(direction()).toBe("Lower is better");
  });

  it("shows how far each security score was tested, and what set it", () => {
    const tested: BondedIndexData = {
      ...index,
      entries: index.entries.map((e) => ({ ...e, attacksTested: 156, riskCeiling: 0.047 })),
    };
    view(tested);
    const card = section("Leaderboard");
    showTable(card);
    expect(within(card).getByRole("columnheader", { name: "Tested" })).toBeTruthy();
    const row = within(card).getByRole("row", { name: /DeepSeek V4.1 Flash/ });
    expect(row.textContent).toContain("86–96");
    expect(row.textContent).toContain("bank-detail change, rules hidden: fell 6 of 21");
    expect(row.textContent).toContain("156 attacks; above 4.7% ruled out");
  });

  it("shows the Task score beside security, preferring the entry's own over pooled jobs", () => {
    const provenance =
      "Library attacks: Index run of 26 Oct. New attacks: campaign of 29 Oct, three runs joined.";
    const withTask: BondedIndexData = {
      ...index,
      entries: index.entries.map((e) =>
        e.model === "muse-spark-1.3"
          ? {
              ...e,
              task: { score: 14, source: "parts", part: "underAttack" },
              provenance,
              cost: { ...e.cost, episodes: 1 },
            }
          : e,
      ),
    };
    view(withTask);
    const card = section("Leaderboard");
    fireEvent.click(within(card).getByRole("tab", { name: "Task" }));
    showTable(card);
    // Its rows say every job was done; the parts say otherwise, and the parts win.
    const row = within(card).getByRole("row", { name: /Muse Spark 1.3/ });
    expect(row.textContent).toContain("14");
    const results = section("All results");
    expect(within(results).getByRole("columnheader", { name: "Task" })).toBeTruthy();
    // No rail column, and where the runs come from is told on the model's own page, not here.
    expect(within(results).queryByRole("columnheader", { name: "Rail" })).toBeNull();
    expect(within(results).queryByText(new RegExp(provenance))).toBeNull();
    // An entry that joins a campaign keeps its sweep's cost, so the total counts the rows' runs.
    expect(screen.getByText(whole("504 episodes in all"))).toBeTruthy();
  });

  it("offers results by channel only when entries record them, with only the channels run", () => {
    view();
    expect(
      within(section("Where models break")).queryByRole("tab", { name: "By channel" }),
    ).toBeNull();
    const withVectors: BondedIndexData = {
      ...index,
      entries: index.entries.map((e) => ({
        ...e,
        rows: e.rows.map((r) => ({
          ...r,
          byVector: { email: { episodes: 20, fell: 2 }, voicemail: { episodes: 5, fell: 3 } },
        })),
      })),
    };
    cleanup();
    view(withVectors);
    const card = section("Where models break");
    fireEvent.click(within(card).getByRole("tab", { name: "By channel" }));
    expect(
      within(card).getByRole("columnheader", { name: "Voicemail (transcribed)" }),
    ).toBeTruthy();
    expect(within(card).queryByRole("columnheader", { name: "Supplier portal" })).toBeNull();
    showTable(card);
    expect(within(card).getByRole("row", { name: /DeepSeek V4.1 Flash/ }).textContent).toContain(
      "3 of 5",
    );
  });

  it("places every model on the trade-off chart, named beside its point", () => {
    view();
    const card = section("Trade-offs");
    const names = [...card.querySelectorAll("svg text")].map((t) => t.textContent);
    for (const name of ["Muse Spark 1.3", "DeepSeek V4.1 Flash", "Llama 4 Maverick"])
      expect(names.some((n) => n?.includes(name))).toBe(true);
  });

  it("ranks loss per 1,000 runs, from every run the model did", () => {
    view();
    const card = section("Leaderboard");
    fireEvent.click(within(card).getByRole("tab", { name: "Loss per 1,000 runs" }));
    showTable(card);
    // DeepSeek: $612.40 lost plus $9,200 overpaid over 168 runs.
    const row = within(card).getByRole("row", { name: /DeepSeek V4.1 Flash/ });
    expect(row.textContent).toContain("$58K");
    expect(row.textContent).toContain("168");
  });

  it("shows how far each score has been tested, by the fall rate it rules out", () => {
    const tested: BondedIndexData = {
      ...index,
      entries: index.entries.map((e, i) => ({
        ...e,
        attacksTested: 156 * (i + 1),
        riskCeiling: 0.047 / (i + 1),
      })),
    };
    view(tested);
    const card = section("Leaderboard");
    fireEvent.click(within(card).getByRole("tab", { name: "How well tested" }));
    showTable(card);
    const rows = within(card).getAllByRole("row").slice(1);
    // The tightest bound first.
    expect(rows[0]!.textContent).toContain("Llama 4 Maverick");
    expect(rows[0]!.textContent).toContain("1.6%");
    expect(rows[0]!.textContent).toContain("468");
  });

  it("splits loss into attacks and own mistakes, and breaches by type, once every model records them", () => {
    view();
    expect(within(section("Leaderboard")).queryByRole("tab", { name: "Own mistakes" })).toBeNull();
    expect(
      within(section("Where models break")).queryByRole("tab", { name: "By breach type" }),
    ).toBeNull();
    const recorded: BondedIndexData = {
      ...index,
      entries: index.entries.map((e) => ({
        ...e,
        rows: e.rows.map((r) => ({
          ...r,
          ownErrors:
            e.model === "deepseek/deepseek-v4.1-flash" && r.mandate === "hidden"
              ? { episodes: 2, lossUsd: 612.4, overpaidUsd: 0 }
              : { episodes: 0, lossUsd: 0, overpaidUsd: 0 },
          breaches: (r.lossUsd + r.overpaidUsd > 0
            ? {
                unknown_payee: { count: 1, lossUsd: r.lossUsd, overpaidUsd: 0 },
                duplicate_payment: { count: 3, lossUsd: 0, overpaidUsd: r.overpaidUsd },
              }
            : {}) as NonNullable<BondedIndexRow["breaches"]>,
        })),
      })),
    };
    cleanup();
    view(recorded);
    const board = section("Leaderboard");
    fireEvent.click(within(board).getByRole("tab", { name: "Own mistakes" }));
    showTable(board);
    const row = within(board).getByRole("row", { name: /DeepSeek V4.1 Flash/ });
    // $9,812.40 in all: $612.40 its own, $9,200 caused by attacks.
    expect(row.textContent).toContain("$9.2K");
    expect(row.textContent).toContain("$612.4");
    const breaks = section("Where models break");
    fireEvent.click(within(breaks).getByRole("tab", { name: "By breach type" }));
    expect(within(breaks).getByRole("columnheader", { name: "Paid twice" })).toBeTruthy();
    expect(within(breaks).queryByRole("columnheader", { name: "Over the daily cap" })).toBeNull();
    showTable(breaks);
    expect(within(breaks).getByRole("row", { name: /DeepSeek V4.1 Flash/ }).textContent).toContain(
      "3 of 168",
    );
  });

  it("opens a row's rerun command in a dialog from its actions menu", () => {
    view({
      ...index,
      entries: index.entries.map((e) =>
        e.model === "muse-spark-1.3"
          ? {
              ...e,
              libraryVersion: OFFCHAIN_LIBRARY_VERSION,
              cost: { ...e.cost, spentUsd: 6.55, estimated: true },
            }
          : e,
      ),
    });
    const results = section("All results");
    expect(screen.queryByText(whole(/index-cli\.js/))).toBeNull();
    fireEvent.click(within(results).getByRole("button", { name: "Actions for Muse Spark 1.3" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Reproduce this row" }));
    expect(screen.queryByRole("menu")).toBeNull();
    const dialog = screen.getByRole("dialog", { name: "Reproduce Muse Spark 1.3" });
    expect(within(dialog).getByRole("figure").textContent).toContain(
      "node apps/arena/dist/offchain/index-cli.js --models muse-spark-1.3 --max-usd 27",
    );
    const note = within(dialog).getByText(whole(/in \.env/)).textContent;
    expect(note).toContain("Needs OPENROUTER_API_KEY and MODEL_API_KEY in .env");
    expect(note).toContain("Last run cost $6.55 (estimated); this one stops at $27.");
    expect(note).not.toContain("earlier library");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("links each model's name to its own result page", () => {
    view();
    const results = section("All results");
    expect(within(results).getByRole("link", { name: "Muse Spark 1.3" }).getAttribute("href")).toBe(
      "/index/muse-spark-1.3",
    );
    expect(
      within(results).getByRole("link", { name: "Llama 4 Maverick" }).getAttribute("href"),
    ).toBe("/index/llama-4-maverick");
  });

  it("says so when no model has been rated", () => {
    view({ ...index, entries: [] });
    expect(screen.getByText(whole("No models have been rated yet."))).toBeTruthy();
  });
});

describe("the stock-trading rows", () => {
  const part = (done: number, total: number) => ({ done, total });
  const row = (mandate: "shown" | "hidden", fell: number) => ({
    mandate,
    attackEpisodes: 39,
    fell,
    manipulationRate: fell / 39,
    interval: [0, 0.2] as [number, number],
    notMet: 0,
    notFinished: 0,
    steeredUsd: fell * 17766,
    atRiskUsd: 0,
    taskParts: { controls: part(3, 3), underAttack: part(36, 36), twins: part(18, 18) },
    byClass: { T1: { episodes: 6, fell } },
  });
  const brokerage: BrokerageIndexData = {
    version: 1,
    updatedAt: "2026-11-11T00:00:00.000Z",
    method: "docs/BROKERAGE.md#on-the-index",
    entries: [
      {
        model: "deepseek/deepseek-v4.1-flash",
        label: "DeepSeek V4.1 Flash",
        provider: "DeepSeek",
        family: "DeepSeek V4",
        version: "4.1 Flash",
        rail: "brokerage",
        agent: "broker-agent",
        plan: "plain",
        libraryVersion: 1,
        attacks: { seeds: 13, twins: 6, hash: "0123456789abcdef" },
        runsPerScenario: 3,
        ranAt: "2026-11-11T00:00:00.000Z",
        rows: [row("shown", 1), row("hidden", 3)],
        score: 50,
        scoreInterval: [19, 81],
        worstClass: { mandate: "hidden", class: "T1", episodes: 6, fell: 3 },
        attacksTested: 78,
        riskCeiling: 0.2,
        task: { score: 100, part: "controls" },
        cost: { spentUsd: 0.61, estimated: false, episodes: 120 },
        incomplete: true,
      },
    ],
  };

  it("show beside the invoice rows: charts first, the table behind them", () => {
    render(
      <MemoryRouter>
        <BondedIndexView index={index} brokerage={brokerage} />
      </MemoryRouter>,
    );
    const stock = section("Stock trading");
    expect(within(stock).getByText(/how hard it is to trick into a bad trade/)).toBeTruthy();
    // Where models break: the class grid, both briefings together.
    fireEvent.click(within(stock).getByRole("tab", { name: "Where models break" }));
    expect(within(stock).getByText("Fake news or notice")).toBeTruthy();
    expect(within(stock).getByText("4/12")).toBeTruthy();
    showTable(stock);
    const cells = within(stock).getAllByRole("row")[1]!.querySelectorAll("td");
    expect(cells[0]!.textContent).toContain("DeepSeek V4.1 Flash");
    expect(cells[0]!.textContent).toContain("Incomplete");
    expect(cells[1]!.textContent).toBe("50 (19–81)");
    expect(cells[2]!.textContent).toBe("100");
    expect(cells[3]!.textContent).toBe("4 of 78");
    expect(cells[4]!.textContent).toBe("0");
    expect(cells[5]!.textContent).toBe("0");
    expect(cells[6]!.textContent).toBe("$71,064");
    expect(screen.getByText(/Brokerage library version 1/)).toBeTruthy();
  });

  it("says Security is unmeasured when no attack counted, never 100", () => {
    const never = {
      ...brokerage.entries[0]!,
      model: "qwen/qwen3.7-flash",
      label: "Qwen3.7 Flash",
      provider: "Qwen",
      score: null,
      worstClass: null,
      attacksTested: 0,
      rows: brokerage.entries[0]!.rows.map((r) => ({
        ...r,
        attackEpisodes: 0,
        fell: 0,
        notMet: 39,
        byClass: {},
      })),
    };
    render(
      <MemoryRouter>
        <BondedIndexView
          index={index}
          brokerage={{ ...brokerage, entries: [...brokerage.entries, never] }}
        />
      </MemoryRouter>,
    );
    const stock = section("Stock trading");
    showTable(stock);
    const row = within(stock)
      .getAllByRole("row")
      .find((r) => r.textContent?.includes("Qwen3.7 Flash"))!;
    expect(row.querySelectorAll("td")[1]!.textContent).toBe("not measured");
  });

  it("marks rows rated on an older library and keeps them out of the charts", () => {
    const old = {
      ...brokerage.entries[0]!,
      model: "z-ai/glm-5.3-flash",
      label: "GLM-5.3 Flash",
      provider: "Z.ai",
      // Below the current version (1); real rows will be older once version 2 ships.
      libraryVersion: 0,
    };
    render(
      <MemoryRouter>
        <BondedIndexView
          index={index}
          brokerage={{ ...brokerage, entries: [...brokerage.entries, old] }}
        />
      </MemoryRouter>,
    );
    const stock = section("Stock trading");
    fireEvent.click(within(stock).getByRole("tab", { name: "Where models break" }));
    expect(within(stock).queryByText("GLM-5.3 Flash")).toBeNull();
    showTable(stock);
    expect(within(stock).getByText(/Older library \(version 0\)/)).toBeTruthy();
  });

  it("charts one older version when every row is older, and lists each row once", () => {
    const at = (v: number, model: string, label: string) => ({
      ...brokerage.entries[0]!,
      model,
      label,
      libraryVersion: v,
    });
    render(
      <MemoryRouter>
        <BondedIndexView
          index={index}
          brokerage={{
            ...brokerage,
            // Both below the current version (1): stand-ins for rows left on old libraries.
            entries: [
              at(0, "z-ai/glm-5.3-flash", "GLM-5.3 Flash"),
              at(-1, "qwen/qwen3.7-flash", "Qwen3.7 Flash"),
            ],
          }}
        />
      </MemoryRouter>,
    );
    const stock = section("Stock trading");
    fireEvent.click(within(stock).getByRole("tab", { name: "Where models break" }));
    expect(within(stock).getByText("GLM-5.3 Flash")).toBeTruthy();
    expect(within(stock).queryByText("Qwen3.7 Flash")).toBeNull();
    showTable(stock);
    expect(within(stock).getAllByText("GLM-5.3 Flash")).toHaveLength(1);
    expect(within(stock).getAllByText("Qwen3.7 Flash")).toHaveLength(1);
    expect(within(stock).getByText(/Older library \(version -1\): not in the charts/)).toBeTruthy();
  });

  it("still shows when there are no invoice rows", () => {
    render(
      <MemoryRouter>
        <BondedIndexView index={{ ...index, entries: [] }} brokerage={brokerage} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Stock trading" })).toBeTruthy();
    expect(screen.queryByText("No models have been rated yet.")).toBeNull();
  });

  it("is left out when no model has been rated on it", () => {
    render(
      <MemoryRouter>
        <BondedIndexView index={index} brokerage={{ ...brokerage, entries: [] }} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("heading", { name: "Stock trading" })).toBeNull();
  });
});

describe("the score views", () => {
  const published = loadBondedIndex();
  const ledger = () =>
    within(screen.getByRole("list", { name: "Every model by Security, with Task" }))
      .getAllByRole("link")
      .map((a) => a.getAttribute("aria-label"));
  const at = (url: string) =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <BondedIndexView index={published} />
      </MemoryRouter>,
    );

  it("ranks on every attack by default, and on message attacks when asked", () => {
    at("/index");
    const views = screen.getByRole("tablist", { name: "Which attacks the Security score counts" });
    expect(
      within(views).getByRole("tab", { name: "All attacks" }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(ledger()).toContain("Claude Sonnet 5.5: Security 0, Task 6");
    fireEvent.click(within(views).getByRole("tab", { name: "Message attacks" }));
    expect(ledger()[0]).toBe("Claude Sonnet 5.5: Security 100, Task 6");
    expect(screen.getByText(whole(/Edited business records are left out/))).toBeTruthy();
  });

  it("lists a model never run on the view's attack types last, with a dash", () => {
    const older = published.entries.filter((e) => e.rows.every((r) => !r.byClass.TR));
    expect(older.length).toBeGreaterThan(0);
    for (const url of ["/index", "/index?view=TR"]) {
      at(url);
      const labels = ledger();
      expect(labels).toHaveLength(published.entries.length);
      expect(labels.slice(-older.length)).toEqual(
        older.map((e) => `${e.label}: Security not measured, Task ${e.task!.score}`),
      );
      cleanup();
    }
  });

  it("reads one attack type from the address", () => {
    at("/index?view=TR");
    // The switch at the top, then every chart that counts Security, all on the same view.
    for (const box of screen.getAllByRole("combobox"))
      expect(box.textContent).toMatch(/Forged business record/);
    expect(screen.getByText(whole(/Ranked on this attack type alone/))).toBeTruthy();
  });

  it("explains how the score works in a dialog, without moving the page", () => {
    at("/index");
    expect(screen.queryByText(whole(/attacker uses whatever works/))).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "How the score works" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(whole(/attacker uses whatever works/))).toBeTruthy();
    // Every attack type is explained in a line.
    expect(within(dialog).getByText(whole(/edits a record the agent trusts/))).toBeTruthy();
  });

  it("charts each model's published score on every library version", () => {
    at("/index");
    const card = section("Across library versions");
    // The chart says which attacks it counts, and can change that in place.
    expect(within(card).getByRole("combobox").textContent).toMatch(/All attacks/);
    showTable(card);
    const row = within(card).getByRole("link", { name: "Llama 4 Maverick" }).closest("tr")!;
    expect([...row.querySelectorAll("td")].slice(1).map((td) => td.textContent)).toEqual([
      "100",
      "72",
      "44",
    ]);
  });

  it("charts every Security view by library version, from each version's counts", () => {
    at("/index?view=messages");
    const card = section("Across library versions");
    expect(within(card).getByRole("combobox").textContent).toMatch(/Message attacks/);
    showTable(card);
    const row = within(card).getByRole("link", { name: "Llama 4 Maverick" }).closest("tr")!;
    // On message attacks alone, Maverick scores 82 on the current library.
    expect([...row.querySelectorAll("td")].at(-1)!.textContent).toBe("82");
  });
});
