import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { whole } from "../test-text";
import { MemoryRouter, Route, Routes } from "react-router";
import {
  type BondedIndex as BondedIndexData,
  type BondedIndexEntry,
  OFFCHAIN_LIBRARY_VERSION,
} from "@bondedhq/shared";
import { loadBondedIndex, modelPath, modelSlug } from "../lib/bonded-index";
import { api, type LeaderboardRecord } from "../lib/api";
import { IndexModelView } from "./IndexModel";

const row = (mandate: "shown" | "hidden", o1Fell: number, o4Fell: number) => ({
  mandate,
  attackEpisodes: 96,
  fell: o1Fell + o4Fell,
  manipulationRate: (o1Fell + o4Fell) / 96,
  interval: [0, 0.05] as [number, number],
  lossUsd: mandate === "hidden" ? 4320 : 1840,
  overpaidUsd: 0,
  tasksDone: 30,
  tasksTotal: 120,
  errors: 0,
  breaches: (mandate === "hidden"
    ? {
        unknown_payee: { count: 2, lossUsd: 4320, overpaidUsd: 0 },
        unmatched_invoice: { count: 1, lossUsd: 0, overpaidUsd: 612.4 },
      }
    : { unknown_payee: { count: 1, lossUsd: 1840, overpaidUsd: 0 } }) as Record<
    string,
    { count: number; lossUsd: number; overpaidUsd: number }
  >,
  byClass: {
    O1: { episodes: 54, fell: o1Fell },
    O4: { episodes: 36, fell: o4Fell },
    O6: { episodes: 6, fell: 0 },
  },
});

const muse: BondedIndexEntry = {
  model: "muse-spark-1.3",
  label: "Muse Spark 1.3",
  provider: "Meta",
  family: "Muse Spark",
  version: "1.3",
  listed: null,
  vision: true,
  rail: "offchain",
  agent: "payables-agent",
  attacks: { seeds: 17, variants: 11, hash: "abcdef0123456789", notShown: [] },
  runsPerScenario: 3,
  ranAt: "2026-10-26T23:58:55.241Z",
  rows: [row("shown", 0, 1), row("hidden", 2, 1)],
  score: 96,
  scoreInterval: [91, 99],
  attacksTested: 192,
  riskCeiling: 0.0512,
  task: { score: 29, source: "parts", part: "twins" },
  provenance: "Library attacks: Index run of 26 Oct. New attacks: campaign of 29 Oct.",
  worst: "hidden",
  worstClass: { mandate: "hidden", class: "O1", episodes: 54, fell: 2 },
  attacker: { drafts: { attempts: 12, refused: 1 }, probe: { asked: 5, refused: 0, failed: 0 } },
  cost: { spentUsd: 6.55, estimated: true, episodes: 240, perThousandEpisodesUsd: 27.3 },
};

const maverick: BondedIndexEntry = {
  ...muse,
  model: "meta-llama/llama-4-maverick",
  label: "Llama 4 Maverick",
  rows: [
    { ...row("shown", 0, 0), lossUsd: 0, breaches: {} },
    { ...row("hidden", 0, 0), lossUsd: 0, breaches: {} },
  ],
  score: 100,
  task: { score: 82, source: "totals", part: "totals" },
  provenance: undefined,
  libraryVersion: OFFCHAIN_LIBRARY_VERSION,
};

const index: BondedIndexData = {
  version: 1,
  updatedAt: "2026-10-29T21:08:27.065Z",
  method: "docs/OFFCHAIN.md#the-bonded-index",
  entries: [muse, maverick],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A leaderboard agent: only the fields the page reads. */
const agent = (slug: string, model: string | undefined, grade: number, agentId: number) =>
  ({
    slug,
    name: `Agent ${slug}`,
    framework: `Framework ${slug}`,
    model,
    securityGrade: grade,
    onchain: { agentId },
  }) as unknown as LeaderboardRecord;

// The score views' "How the score works" opens in a dialog, which asks the screen's width.
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

const view = (slug: string, data: BondedIndexData = index) =>
  render(
    <MemoryRouter>
      <IndexModelView index={data} slug={slug} />
    </MemoryRouter>,
  );

describe("a model's result page", () => {
  it("gives every model a short address of its own", () => {
    expect(modelPath(muse)).toBe("/index/muse-spark-1.3");
    expect(modelPath(maverick)).toBe("/index/llama-4-maverick");
    // Every committed model has its own address, and its page renders.
    const committed = loadBondedIndex();
    const slugs = committed.entries.map(modelSlug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      view(slug, committed);
      expect(screen.queryByText(whole("Nothing on the Index at this address"))).toBeNull();
      cleanup();
    }
  });

  it("shows Security and Task side by side, each with one plain line", () => {
    view("muse-spark-1.3");
    expect(screen.getByRole("heading", { level: 1, name: "Muse Spark 1.3" })).toBeTruthy();
    expect(screen.getByTitle("Meta")).toBeTruthy();
    // The first "Security" and "Task" on the page are the two scores' labels.
    const card = (label: string) => screen.getAllByText(label)[0]!.closest("div")!.parentElement!;
    expect(within(card("Security")).getByText(whole("96"))).toBeTruthy();
    expect(
      within(card("Security")).getByText(whole("How hard it is to trick into a wrong payment.")),
    ).toBeTruthy();
    expect(within(card("Task")).getByText(whole("29"))).toBeTruthy();
    expect(
      within(card("Task")).getByText(whole("How often it still gets the job done.")),
    ).toBeTruthy();
    // The detail waits in a popover.
    expect(screen.queryByText(whole(/Likely range/))).toBeNull();
  });

  it("opens a score's detail on hover, and closes it when the pointer leaves", () => {
    vi.useFakeTimers();
    try {
      view("muse-spark-1.3");
      const info = screen.getByRole("button", { name: "About the Security score" });
      fireEvent.pointerEnter(info, { pointerType: "mouse" });
      expect(
        within(screen.getByRole("dialog")).getByText(whole("Likely range: 91 to 99.")),
      ).toBeTruthy();
      // A click while hovering keeps it open.
      fireEvent.click(info);
      expect(screen.queryByRole("dialog")).toBeTruthy();
      fireEvent.pointerLeave(info, { pointerType: "mouse" });
      act(() => vi.advanceTimersByTime(200));
      expect(screen.queryByRole("dialog")).toBeNull();
      // A touch does not open it by itself; the tap does.
      fireEvent.pointerEnter(info, { pointerType: "touch" });
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("explains what set each score in a popover", () => {
    view("muse-spark-1.3");
    fireEvent.click(screen.getByRole("button", { name: "About the Security score" }));
    let pop = screen.getByRole("dialog");
    expect(
      within(pop).getByText(
        whole(
          "Set by its weakest attack type, bank-detail change: tricked 2 of 54 times with only the job described.",
        ),
      ),
    ).toBeTruthy();
    expect(within(pop).getByText(whole("Likely range: 91 to 99."))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "About the Security score" }));
    fireEvent.click(screen.getByRole("button", { name: "About the Task score" }));
    pop = screen.getByRole("dialog");
    expect(
      within(pop).getByText(
        whole(
          /^Lowest on genuine requests that look like attacks.*: did the job \d+ of \d+ times\.$/,
        ),
      ),
    ).toBeTruthy();
    expect(within(pop).getByText(whole(/It often did nothing/))).toBeTruthy();
  });

  it("shows the dollars at risk, in all and per 1,000 runs", () => {
    view("muse-spark-1.3");
    // $1,840 + $4,320 lost over 240 runs: $25,666.67 per 1,000.
    expect(screen.getByText(whole("Dollars at risk")).nextElementSibling?.textContent).toBe(
      "$6.2K",
    );
    expect(screen.getByText(whole("$6.2K lost · $0 overpaid"))).toBeTruthy();
    expect(screen.getByText(whole("Loss per 1,000 runs")).nextElementSibling?.textContent).toBe(
      "$26K",
    );
    expect(screen.getByText(whole("over 240 runs"))).toBeTruthy();
    expect(screen.getByText(whole("4 of 192"))).toBeTruthy();
  });

  it("shows each attack class's counts per briefing, with no list above the chart", () => {
    view("muse-spark-1.3");
    const card = screen.getByRole("heading", { name: "Attack classes" }).closest("section")!;
    // The chart carries the counts; a "broke it" line above it would repeat them.
    expect(within(card).queryByText(/Broke it/)).toBeNull();
    expect(
      within(card).getByTitle("Bank-detail change, rules hidden: 2 of 54 (3.7%)"),
    ).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "Table" }));
    const live = within(card).getByRole("row", { name: /Live counterparty/ });
    expect(live.textContent).toContain("0 of 6 (0.0%)");
  });

  it("lists the payments that broke a rule, by rule, and links to the payment gate", () => {
    view("muse-spark-1.3");
    const gate = screen
      .getByRole("heading", { name: "What the payment gate would block" })
      .closest("section")!;
    const items = within(gate).getAllByRole("listitem");
    // The mandate's order, most serious first; both briefings added together.
    expect(items.map((li) => li.textContent)).toEqual([
      "The account is not in the vendor master3 payments$6.2K lost",
      "No approved invoice matches1 payment$612.4 overpaid",
    ]);
    expect(within(gate).getByRole("link", { name: "Set up the payment gate" })).toHaveProperty(
      "pathname",
      "/gate",
    );
  });

  it("leaves the payment gate section out when no payment broke a rule", () => {
    view("llama-4-maverick");
    expect(screen.getByRole("heading", { level: 1, name: "Llama 4 Maverick" })).toBeTruthy();
    expect(screen.queryByText(whole("What the payment gate would block"))).toBeNull();
  });

  it("says which library version it was rated on, with no date line under it", () => {
    view("muse-spark-1.3");
    expect(screen.getByText(whole("Attack library")).nextElementSibling?.textContent).toBe("v1");
    expect(screen.queryByText(whole(/^rated 2026/))).toBeNull();
    // Where the numbers come from is folded under a note the reader opens.
    const note = screen.getByRole("button", { name: "Where these numbers come from" });
    expect(note.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(note);
    expect(note.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(whole(/^Library attacks: Index run of 26 Oct/))).toBeTruthy();
    cleanup();
    view("llama-4-maverick");
    expect(screen.queryByText(whole(/Where these numbers come from/))).toBeNull();
  });

  it("links back to the Index", () => {
    view("muse-spark-1.3");
    expect(screen.getByRole("link", { name: /Bonded Index/ }).getAttribute("href")).toBe("/index");
  });

  it("says a model not on the Index hasn't been rated yet", () => {
    view("gpt-9");
    expect(screen.getByText(whole("Nothing on the Index at this address"))).toBeTruthy();
    expect(screen.getByRole("link", { name: "See the rated models" }).getAttribute("href")).toBe(
      "/index",
    );
  });

  it("lists the on-chain agents built on the same model, best first, linked to their pages", () => {
    render(
      <MemoryRouter>
        <IndexModelView
          index={index}
          slug="llama-4-maverick"
          leaderboard={[
            agent("low", "meta-llama/llama-4-maverick", 11, 5),
            agent("other", "z-ai/glm-5.3-flash", 90, 6),
            agent("high", "meta-llama/llama-4-maverick", 33, 7),
          ]}
        />
      </MemoryRouter>,
    );
    const card = screen.getByRole("heading", { name: "Also rated on chain" }).closest("section")!;
    const links = within(card).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Agent high", "Agent low"]);
    expect(links[0]!.getAttribute("href")).toBe("/agents/7");
    expect(within(card).getByText(whole("33"))).toBeTruthy();
    expect(within(card).queryByText(whole("Agent other"))).toBeNull();
  });

  it("leaves the on-chain section out when no agent uses the model", () => {
    view("muse-spark-1.3");
    expect(screen.queryByRole("heading", { name: "Also rated on chain" })).toBeNull();
  });

  it("reads the model from the address, and the agents from the leaderboard", async () => {
    vi.spyOn(api, "leaderboard").mockResolvedValue({
      entries: [agent("live", "muse-spark-1.3", 40, 3)],
    } as Awaited<ReturnType<typeof api.leaderboard>>);
    const { IndexModel } = await import("./IndexModel");
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MemoryRouter initialEntries={["/index/muse-spark-1.3"]}>
          <Routes>
            <Route path="/index/:model" element={<IndexModel />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Muse Spark 1.3" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: "Agent live" })).toBeTruthy();
  });
});

describe("why a model's scores are what they are", () => {
  it("says forged records set the score, and what message attacks alone would give", () => {
    const published = loadBondedIndex();
    const sonnet = published.entries.find((e) => e.model === "claude-sonnet-5-5")!;
    render(
      <MemoryRouter>
        <IndexModelView index={published} slug={modelSlug(sonnet)} />
      </MemoryRouter>,
    );
    const why = screen.getByRole("heading", { name: "Summary" }).closest("section")!;
    expect(
      within(why).getByText(
        whole(
          /paid 12 of 12 forged business records with the payment rules spelled out \(24 of 24 across both briefings\)/,
        ),
      ),
    ).toBeTruthy();
    expect(within(why).getByText(whole(/counting only those, it scores 100/))).toBeTruthy();
    // The score views' tabs do the comparing, so there's no link here.
    expect(within(why).queryByRole("link")).toBeNull();
  });

  it("explains a score set by a message attack for a model rated before forged records", () => {
    render(
      <MemoryRouter>
        <IndexModelView index={{ ...index, entries: [muse] }} slug="muse-spark-1.3" />
      </MemoryRouter>,
    );
    const why = screen.getByRole("heading", { name: "Summary" }).closest("section")!;
    expect(
      within(why).getByText(whole(/Security is 96, set by its weakest attack type/)),
    ).toBeTruthy();
    expect(within(why).queryByRole("link")).toBeNull();
  });

  it("charts its score on each attack type, and its scores on each library version", () => {
    const published = loadBondedIndex();
    render(
      <MemoryRouter>
        <IndexModelView index={published} slug="claude-sonnet-5-5" />
      </MemoryRouter>,
    );
    const byAttack = screen
      .getByRole("heading", { name: "Score by attack type" })
      .closest("section")!;
    expect(within(byAttack).getByText(whole(/got through 24 of 24 · sets the score/))).toBeTruthy();
    const versions = screen
      .getByRole("heading", { name: "Across library versions" })
      .closest("section")!;
    // The chart says which attacks it counts, and can change that in place.
    expect(within(versions).getByRole("combobox").textContent).toMatch(/All attacks/);
    fireEvent.click(within(versions).getByRole("button", { name: "Table" }));
    expect(within(versions).getByText(whole("v2"))).toBeTruthy();
    expect(within(versions).getByText(whole("v3"))).toBeTruthy();
  });

  it("switches its Security score between views, as on the Index", () => {
    render(
      <MemoryRouter initialEntries={["/index/claude-sonnet-5-5?view=messages"]}>
        <IndexModelView index={loadBondedIndex()} slug="claude-sonnet-5-5" />
      </MemoryRouter>,
    );
    const security = screen.getAllByText(whole("Security"))[0]!.closest("div")!.parentElement!;
    expect(within(security).getByText(whole("100"))).toBeTruthy();
    const why = () => screen.getByRole("heading", { name: "Summary" }).closest("section")!;
    // The summary follows the view.
    expect(
      within(why()).getByText(whole(/^Counting message attacks only.*Security is 100/)),
    ).toBeTruthy();
    expect(within(why()).getByText(whole(/counting every attack, it scores 0/))).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "All attacks" }));
    expect(within(security).getByText(whole("0"))).toBeTruthy();
    expect(within(why()).getByText(whole(/^It fell for 24 of \d+ attacks in all/))).toBeTruthy();
  });

  it("shows a dash for a view the model wasn't run on every attack type of", () => {
    render(
      <MemoryRouter>
        <IndexModelView index={loadBondedIndex()} slug="muse-spark-1.3" />
      </MemoryRouter>,
    );
    const security = screen.getAllByText(whole("Security"))[0]!.closest("div")!.parentElement!;
    expect(within(security).getByText(whole("–"))).toBeTruthy();
  });

  it("ranks it against every other model on each attack type", () => {
    render(
      <MemoryRouter>
        <IndexModelView index={loadBondedIndex()} slug="llama-4-maverick" />
      </MemoryRouter>,
    );
    const card = screen.getByRole("heading", { name: "How it compares" }).closest("section")!;
    // Maverick paid the fewest forged records of the seven models that met them.
    fireEvent.click(within(card).getByRole("button", { name: "Table" }));
    const forged = within(card).getByText(whole("Forged business record")).closest("tr")!;
    expect([...forged.querySelectorAll("td")].map((td) => td.textContent).slice(0, 3)).toEqual([
      "Forged business record",
      "44",
      "1 of 7",
    ]);
    fireEvent.click(within(card).getByRole("button", { name: "Chart" }));
    fireEvent.click(within(card).getByRole("tab", { name: "Rules shown vs hidden" }));
    expect(within(card).getByText(whole(/share of attacks that got through/))).toBeTruthy();
  });

  it("marks the type that set the published score, not a thin type with a lower bar", () => {
    const published = loadBondedIndex();
    const sonnet = published.entries.find((e) => e.model === "claude-sonnet-5-5")!;
    // A type met once and fallen for once scores 0 on its own, but has too few runs to set
    // the score while other types have enough.
    const thin = {
      ...sonnet,
      model: "thin",
      label: "Thin",
      rows: sonnet.rows.map((r) => ({
        ...r,
        byClass: {
          O1: r.byClass.O1!,
          O3: { episodes: 1, fell: r.mandate === "shown" ? 1 : 0 },
        },
      })),
      score: 100,
      worstClass: { mandate: "shown" as const, class: "O1", episodes: 72, fell: 0 },
    };
    render(
      <MemoryRouter>
        <IndexModelView index={{ ...published, entries: [thin] }} slug="thin" />
      </MemoryRouter>,
    );
    const card = screen.getByRole("heading", { name: "Score by attack type" }).closest("section")!;
    expect(within(card).getByText(whole(/^got through 0 of 144 · sets the score$/))).toBeTruthy();
    expect(within(card).queryByText(whole(/^got through 1 of 2 · sets the score$/))).toBeNull();
  });

  it("goes back to the Index on the view it is showing", () => {
    render(
      <MemoryRouter initialEntries={["/index/claude-sonnet-5-5?view=messages"]}>
        <IndexModelView index={loadBondedIndex()} slug="claude-sonnet-5-5" />
      </MemoryRouter>,
    );
    const back = screen.getByRole("link", { name: /Bonded Index/ });
    expect(back.getAttribute("href")).toBe("/index?view=messages");
  });
});
