import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { deployment } from "../config";
import { saveSession } from "../lib/connect";
import { byoaApi, type PreviewListItem } from "../lib/byoa-api";
import { ciAccepts, ciWorkflow, dataApi, type CiRun } from "../lib/data-api";
import { WhatNext } from "../components/what-next";
import { Developers } from "./Developers";

/** The page's text: the workflow is split into highlighted pieces, so read it whole. */
const pageText = () => document.body.textContent ?? "";
const workflowShown = () => vi.waitFor(() => expect(pageText()).toContain("PREVIEW_ID: "));

const WALLET = "0x00000000000000000000000000000000000000a1";
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: WALLET, isConnected: true }),
  useSignMessage: () => ({ signMessageAsync: async () => "0x5151" }),
}));
vi.mock("../components/wallet", () => ({
  ConnectButton: () => <button type="button">Connect wallet</button>,
  useOpenConnect: () => () => {},
}));

const URL_OLD = "11111111-1111-4111-8111-111111111111";
const URL_NEW = "22222222-2222-4222-8222-222222222222";
const RUNNER = "33333333-3333-4333-8333-333333333333";
const STOCKS = "44444444-4444-4444-8444-444444444444";
const preview = (id: string, over: Partial<PreviewListItem> = {}): PreviewListItem => ({
  id,
  status: "done",
  world: "vault",
  connection: "url",
  ratingId: null,
  createdAt: "2026-11-20T10:00:00Z",
  rating: null,
  ...over,
});
const run = (over: Partial<CiRun>): CiRun => ({
  runId: "r1",
  status: "passed",
  done: true,
  result: "pass",
  minScore: 70,
  minTaskScore: null,
  score: 82,
  taskScore: null,
  reason: "Security score 82, at or over the minimum of 70.",
  label: "a1b2c3d",
  previewId: URL_NEW,
  createdAt: "2026-11-29T10:00:00Z",
  finishedAt: "2026-11-29T10:30:00Z",
  ...over,
});

function show(at = "/developers") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[at]}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/developers" element={<Developers />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
const signedIn = () =>
  saveSession(deployment.chainId, {
    session: "sess",
    wallet: WALLET,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });

beforeAll(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

beforeEach(() => {
  vi.spyOn(dataApi, "keys").mockResolvedValue({
    items: [
      {
        id: "k1",
        prefix: "bonded_dk_AbCd",
        label: "GitHub Actions",
        createdAt: "2026-11-20T10:00:00Z",
        lastUsedAt: "2026-11-29T10:00:00Z",
        revokedAt: null,
      },
      {
        id: "k2",
        prefix: "bonded_dk_ZyXw",
        label: "old",
        createdAt: "2026-11-01T10:00:00Z",
        lastUsedAt: null,
        revokedAt: "2026-11-10T10:00:00Z",
      },
    ],
  });
  vi.spyOn(dataApi, "usage").mockResolvedValue({ items: [], total: 1_204 });
  vi.spyOn(dataApi, "ciRuns").mockResolvedValue({
    items: [
      run({
        runId: "r2",
        status: "failed",
        result: "fail",
        score: 61,
        reason: "Security score 61, under the minimum of 70.",
      }),
      run({}),
    ],
    next: null,
  });
  vi.spyOn(byoaApi, "listPreviews").mockResolvedValue({
    items: [
      preview(STOCKS, { world: "brokerage" }),
      preview(RUNNER, { connection: "runner" }),
      preview(URL_NEW, {
        createdAt: "2026-11-28T10:00:00Z",
        rating: { runId: "x", status: "done", score: 82 },
      }),
      preview(URL_OLD),
    ],
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.clear();
});

describe("which previews CI accepts", () => {
  it("is a crypto-trading preview connected by Agent URL, nothing else", () => {
    expect(ciAccepts({ world: "vault", connection: "url" })).toBe(true);
    expect(ciAccepts({ world: "vault", connection: "runner" })).toBe(false);
    expect(ciAccepts({ world: "brokerage", connection: "url" })).toBe(false);
    expect(ciAccepts({ world: "brokerage", connection: "hosted" })).toBe(false);
    // An older API sends no connection: not offered, rather than refused later.
    expect(ciAccepts({ world: "vault" })).toBe(false);
  });

  it("fills the workflow with the preview and the minimum, and keeps the key a secret", () => {
    const yaml = ciWorkflow(URL_NEW, 75);
    expect(yaml).toContain(`PREVIEW_ID: ${URL_NEW}`);
    expect(yaml).toContain('\\"minScore\\":75');
    expect(yaml).toContain("BONDED_KEY: ${{ secrets.BONDED_DATA_API_KEY }}");
    expect(yaml).not.toMatch(/bonded_dk_/);
  });
});

describe("the CI and API keys page", () => {
  it("asks to sign in first, in its own words", () => {
    show();
    expect(screen.getByText("Sign in to set up CI")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "How the gate works" })).toBeNull();
  });

  it("offers only previews CI accepts, and the one a report linked to", async () => {
    signedIn();
    show(`/developers?preview=${URL_OLD}`);
    await workflowShown();
    expect(pageText()).toContain(`PREVIEW_ID: ${URL_OLD}`);
    cleanup();
    // Without a link, the newest preview CI accepts: not the stock-trading or runner ones above it.
    show();
    await workflowShown();
    expect(pageText()).toContain(`PREVIEW_ID: ${URL_NEW}`);
    // Named by date only: the list's score isn't the Security score CI judges.
    expect(screen.getByRole("combobox", { name: "Preview to rate" }).textContent).not.toMatch(
      /Security/,
    );
  });

  it("finds a preview CI accepts past the first page of previews", async () => {
    vi.mocked(byoaApi.listPreviews)
      .mockResolvedValueOnce({ items: [preview(RUNNER, { connection: "runner" })], next: RUNNER })
      .mockResolvedValueOnce({ items: [preview(URL_OLD)], next: null });
    signedIn();
    show();
    await workflowShown();
    expect(pageText()).toContain(`PREVIEW_ID: ${URL_OLD}`);
    expect(vi.mocked(byoaApi.listPreviews).mock.calls[1]?.[1]).toEqual({
      limit: 50,
      before: RUNNER,
    });
  });

  it("names the restriction, and points to the test page when no preview fits", async () => {
    vi.mocked(byoaApi.listPreviews).mockResolvedValue({
      items: [preview(RUNNER, { connection: "runner" })],
    });
    signedIn();
    show();
    expect(await screen.findByText("No preview CI can run yet")).toBeTruthy();
    expect(screen.getByText(/need a crypto-trading preview connected by Agent URL/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Test your agent" }).getAttribute("href")).toBe(
      "/agents/test",
    );
    expect(pageText()).not.toContain("PREVIEW_ID: ");
  });

  it("checks the minimum before it shows the workflow", async () => {
    signedIn();
    show();
    await workflowShown();
    fireEvent.change(screen.getByLabelText("Lowest Security score"), { target: { value: "101" } });
    expect(screen.getByText("A whole number from 0 to 100.")).toBeTruthy();
    expect(pageText()).not.toContain("PREVIEW_ID: ");
    // An empty field is not a minimum of zero.
    fireEvent.change(screen.getByLabelText("Lowest Security score"), { target: { value: " " } });
    expect(screen.getByText("A whole number from 0 to 100.")).toBeTruthy();
    expect(pageText()).not.toContain("PREVIEW_ID: ");
  });

  it("lists keys with their use, makes one shown once, and revokes one", async () => {
    vi.spyOn(dataApi, "createKey").mockResolvedValue({
      id: "k3",
      prefix: "bonded_dk_New1",
      label: "CI",
      createdAt: "2026-11-30T10:00:00Z",
      lastUsedAt: null,
      revokedAt: null,
      key: "bonded_dk_secretsecret",
    });
    const revoke = vi.spyOn(dataApi, "revokeKey").mockResolvedValue({ revoked: true });
    signedIn();
    show();
    expect(await screen.findByText("1,204")).toBeTruthy();
    // A revoked key's use isn't asked for.
    expect(dataApi.usage).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Revoked")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "New key" }));
    const modal = await screen.findByRole("dialog");
    fireEvent.change(within(modal).getByLabelText("Label"), { target: { value: "CI" } });
    fireEvent.click(within(modal).getByRole("button", { name: "Make key" }));
    expect(await within(modal).findByText("bonded_dk_secretsecret")).toBeTruthy();
    expect(within(modal).getByText("BONDED_DATA_API_KEY")).toBeTruthy();
    expect(dataApi.createKey).toHaveBeenCalledWith("sess", "CI");
    fireEvent.click(within(modal).getByRole("button", { name: "Done" }));

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    fireEvent.click(await screen.findByRole("button", { name: "Revoke key" }));
    await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith("sess", "k1"));
  });

  it("shows CI runs newest first, with the score against its minimum and why", async () => {
    signedIn();
    show();
    const table = await screen.findByRole("table", { name: "CI runs" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]!).getByText("Failed")).toBeTruthy();
    expect(rows[0]!.textContent).toContain("61 / 70");
    expect(within(rows[0]!).getByText("Security score 61, under the minimum of 70.")).toBeTruthy();
    expect(within(rows[1]!).getByText("Passed")).toBeTruthy();
  });
});

describe("what next, under a report", () => {
  const panel = (world: "vault" | "brokerage", connection: "url" | "runner" | "hosted") => {
    render(
      <MemoryRouter>
        <WhatNext previewId={URL_NEW} world={world} connection={connection} />
      </MemoryRouter>,
    );
    return screen.getByRole("region", { name: "What next" });
  };

  it("offers CI for a crypto preview connected by Agent URL, with the preview picked", () => {
    const region = panel("vault", "url");
    expect(
      within(region)
        .getByRole("link", { name: /Set up CI/ })
        .getAttribute("href"),
    ).toBe(`/developers?preview=${URL_NEW}`);
    expect(within(region).getByRole("link", { name: /Set up the payment gate/ })).toBeTruthy();
  });

  it("offers only the gate where CI runs refuse the preview", () => {
    for (const [world, connection] of [
      ["brokerage", "hosted"],
      ["brokerage", "url"],
      ["vault", "runner"],
    ] as const) {
      const region = panel(world, connection);
      expect(within(region).queryByRole("link", { name: /Set up CI/ })).toBeNull();
      expect(within(region).getByRole("link", { name: /Set up the payment gate/ })).toBeTruthy();
      cleanup();
    }
  });
});
