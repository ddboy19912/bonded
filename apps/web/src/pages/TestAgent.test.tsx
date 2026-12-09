import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { findCodeBlock, getCodeBlock, queryCodeBlock } from "../test/code";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { deployment } from "../config";
import { ApiError, api } from "../lib/api";
import { byoaApi, type PreviewRecord } from "../lib/byoa-api";
import { saveAccountSession, saveSession } from "../lib/connect";
import {
  connectedRunner,
  finishedRun,
  iso,
  passedCheck,
  preview,
  verifiedUrl,
} from "../test/byoa-fixtures";
import { TestAgent } from "./TestAgent";

const WALLET = "0x00000000000000000000000000000000000000a1";
const wallet = vi.hoisted(() => ({ address: undefined as string | undefined }));
vi.mock("wagmi", () => ({
  useAccount: () => ({ address: wallet.address, isConnected: Boolean(wallet.address) }),
  useSignMessage: () => ({ signMessageAsync: async () => "0x5151" }),
}));
vi.mock("../components/wallet", () => ({
  ConnectButton: () => <button type="button">Connect wallet</button>,
  useOpenConnect: () => () => {},
}));
beforeAll(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
/** Opens the sign-in modal from step 1. */
const openSignIn = () => {
  fireEvent.click(within(current()).getByRole("button", { name: "Sign in" }));
  return screen.getByRole("dialog");
};

function Search() {
  return <span data-testid="search">{useLocation().search}</span>;
}
let lastClient: QueryClient | undefined;
/** The query client of the page `show` rendered last. */
const queryClientOf = () => lastClient!;
function show(url = "/agents/test") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  lastClient = client;
  render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route
            path="/agents/test"
            element={
              <>
                <TestAgent />
                <Search />
              </>
            }
          />
          <Route path="/agents/new" element={<p>Onboarding</p>} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
const signedIn = () =>
  saveSession(deployment.chainId, { session: "sess", wallet: WALLET, expiresAt: iso(3_600_000) });
/** The step the page marks as current. */
const current = () => document.querySelector('[aria-current="step"]') as HTMLElement;
const withPreview = (p: PreviewRecord) => {
  signedIn();
  vi.spyOn(byoaApi, "preview").mockResolvedValue(p);
  show(`/agents/test?preview=${p.id}`);
};

beforeEach(() => {
  wallet.address = WALLET;
  vi.spyOn(byoaApi, "previewAllowance").mockResolvedValue({
    allowed: true,
    queued: 0,
    plan: { episodes: 56, budgetSeconds: 2240 },
  });
  vi.spyOn(byoaApi, "listPreviews").mockResolvedValue({ items: [] });
  vi.spyOn(byoaApi, "notifications").mockResolvedValue({
    webhook: null,
    email: null,
    emailAvailable: false,
  });
  vi.spyOn(byoaApi, "estimate").mockResolvedValue({
    episodes: 56,
    perEpisode: { toolCalls: 9, seconds: 20, costUsd: 0.01 },
    total: { seconds: 1120, costUsd: 0.56 },
    basis: "connection check chk-1",
  });
  vi.spyOn(byoaApi, "ratingProgress").mockReturnValue(() => {});
  vi.spyOn(byoaApi, "previewEvents").mockReturnValue(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.clear();
});

describe("Test your agent", () => {
  it("starts with one Sign in button, and shows the whole path", async () => {
    wallet.address = undefined;
    show();
    expect(within(current()).getByText(/your email, a passkey or a crypto wallet/)).toBeTruthy();
    // Other ways in: the guide in a new tab, a finished report and the Playground to look at
    // before signing in, and onboarding for a public rating.
    const doors = within(screen.getByRole("navigation", { name: "More ways in" }));
    const guide = doors.getByRole("link", { name: /Read the guide/ });
    expect(guide.getAttribute("target")).toBe("_blank");
    expect(guide.getAttribute("rel")).toBe("noreferrer");
    expect(guide.textContent).toContain("opens in a new tab");
    expect(doors.getByRole("link", { name: /See a sample report/ }).getAttribute("href")).toBe(
      "/shared/lHfMaGCxS3mXmogeFuuBzwUNO-Hzy1rM",
    );
    expect(doors.getByRole("link", { name: /Try the playground/ }).getAttribute("href")).toBe(
      "/playground",
    );
    expect(doors.getByRole("link", { name: /Onboard an agent instead/ }).getAttribute("href")).toBe(
      "/agents/new",
    );
    const modal = openSignIn();
    expect(within(modal).getByRole("button", { name: /Continue with email/ })).toBeTruthy();
    expect(within(modal).getByRole("button", { name: /Use a crypto wallet/ })).toBeTruthy();
    expect(within(modal).getByText(/won't send anything or pay gas/)).toBeTruthy();
    fireEvent.keyDown(modal, { key: "Escape" });
    for (const title of [
      "Tell us about your agent",
      "Connect it",
      "Check the connection",
      "Start the preview rating",
      "Your preview report",
    ])
      expect(screen.getByRole("heading", { name: new RegExp(title) })).toBeTruthy();
    // What a preview is opens in a modal from the intro.
    fireEvent.click(screen.getByRole("button", { name: "What's a preview?" }));
    const about = await screen.findByRole("dialog", { name: "What's a preview?" });
    expect(within(about).getByText("Private")).toBeTruthy();
    expect(within(about).getByText(/never published or put on chain/)).toBeTruthy();
  });

  it("says how big a preview is from the API's plan, and nothing when it has none", async () => {
    show();
    await waitFor(() => expect(byoaApi.previewAllowance).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "What's a preview?" }));
    expect(await screen.findByText(/up to 56 episodes, 37 min at most/)).toBeTruthy();
    cleanup();
    vi.mocked(byoaApi.previewAllowance).mockResolvedValue({ allowed: true, queued: 0, plan: null });
    show();
    await waitFor(() => expect(byoaApi.previewAllowance).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "What's a preview?" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.queryByText(/episodes, .* at most/)).toBeNull();
  });

  it("signs in with an email code, with no wallet at all, as the account", async () => {
    wallet.address = undefined;
    const ACCOUNT = "0x00000000000000000000000000000000000000c7";
    const code = vi.spyOn(byoaApi, "emailCode").mockResolvedValue({ sent: true });
    const made = vi.spyOn(byoaApi, "emailSession").mockResolvedValue({
      session: "acct-sess",
      wallet: ACCOUNT,
      expiresAt: iso(3_600_000),
      account: { email: "dana@fund.example" },
    });
    show();
    const modal = openSignIn();
    fireEvent.click(within(modal).getByRole("button", { name: /Continue with email/ }));
    fireEvent.change(within(modal).getByLabelText("Your email"), {
      target: { value: "dana@fund.example" },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Email me a code" }));
    await waitFor(() => expect(code).toHaveBeenCalledWith("dana@fund.example"));
    expect(
      await within(modal).findByText("Enter the code we sent to dana@fund.example."),
    ).toBeTruthy();
    fireEvent.change(within(modal).getByLabelText("Sign-in code"), {
      target: { value: "12 34 56" },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(made).toHaveBeenCalledWith("dana@fund.example", "123456"));
    await waitFor(() =>
      expect(within(current()).getByText("Tell us about your agent")).toBeTruthy(),
    );
    expect(screen.getByText("dana@fund.example")).toBeTruthy();
    // The account's previews and daily allowance are its own.
    await waitFor(() =>
      expect(byoaApi.previewAllowance).toHaveBeenCalledWith(ACCOUNT, expect.any(String)),
    );
  });

  it("keeps an email account signed in across a reload, and signs it out", async () => {
    wallet.address = undefined;
    saveAccountSession(deployment.chainId, {
      session: "acct-sess",
      wallet: "0x00000000000000000000000000000000000000c7",
      expiresAt: iso(3_600_000),
      account: { email: "dana@fund.example" },
    });
    show();
    expect(await screen.findByText("dana@fund.example")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await within(current()).findByRole("button", { name: "Sign in" })).toBeTruthy();
  });

  it("signs in once, then asks the framework and where it runs, with the mode under Advanced", async () => {
    const signIn = vi
      .spyOn(byoaApi, "signIn")
      .mockResolvedValue({ session: "sess", wallet: WALLET, expiresAt: iso(3_600_000) });
    show();
    fireEvent.click(within(openSignIn()).getByRole("button", { name: /Sign in with your wallet/ }));
    await waitFor(() => expect(signIn).toHaveBeenCalledWith(expect.any(Function), WALLET));
    await waitFor(() =>
      expect(within(current()).getByText("Tell us about your agent")).toBeTruthy(),
    );
    const step = current();
    // Stock trading first, with Bonded running the agent: no framework to name for that.
    expect(within(step).getByRole("radio", { name: /^Stock trading/ })).toHaveProperty(
      "checked",
      true,
    );
    expect(within(step).getByText("Where do you run it?")).toBeTruthy();
    expect(within(step).getByRole("radio", { name: /^Bonded runs it/ })).toHaveProperty(
      "checked",
      true,
    );
    expect(within(step).getByText(/Paste its instructions or one code file/)).toBeTruthy();
    expect(
      within(step).getByText(
        "Not sure? Choose Bonded runs it: you paste what your agent is told, and the check starts at once.",
      ),
    ).toBeTruthy();
    expect(within(step).queryByText("Which framework is your agent built on?")).toBeNull();
    // Its own code, where it runs: the framework question comes back.
    fireEvent.click(within(step).getByRole("radio", { name: /On my computer or server/ }));
    expect(within(step).getByText("Which framework is your agent built on?")).toBeTruthy();
    // A crypto-trading agent: Bonded can't run it, and the mode is under Advanced.
    fireEvent.click(within(step).getByRole("radio", { name: /^Crypto trading/ }));
    expect(within(step).queryByRole("radio", { name: /^Bonded runs it/ })).toBeNull();
    for (const f of [
      /^ElizaOS/,
      /^Coinbase AgentKit/,
      /^LangChain or LangGraph/,
      /^Vercel AI SDK/,
      /^Something else/,
      /^Python/,
    ])
      expect(within(step).getByRole("radio", { name: f })).toBeTruthy();
    expect(within(step).getByRole("radio", { name: /On a host like Vercel/ })).toBeTruthy();
    // The runner is the default: it fits any agent that can be started with a command.
    expect(within(step).getByRole("radio", { name: /On my computer or server/ })).toHaveProperty(
      "checked",
      true,
    );
    expect(within(step).getByText(/Add one file to your app and deploy/)).toBeTruthy();
    // A hint for those who aren't sure which to pick.
    expect(
      within(step).getByText(
        "Not sure? Choose On my computer or server. It works on Railway, Render and Fly too.",
      ),
    ).toBeTruthy();
    // Tools or chain is for those who need it: under Advanced, closed.
    const advanced = within(step).getByRole("button", { name: "Advanced (optional)" });
    expect(advanced.getAttribute("aria-expanded")).toBe("false");
    expect(within(step).getByRole("radio", { name: /Tools/ })).toBeTruthy();
    expect(within(step).getByRole("radio", { name: /^Chain/ })).toBeTruthy();
    expect(screen.getByText(/Signed in as/)).toBeTruthy();
  });

  it("creates the preview with the choices and moves on to connecting", async () => {
    signedIn();
    const created = preview({ id: "p7", connection: "runner", mode: "chain" });
    const create = vi.spyOn(byoaApi, "createPreview").mockResolvedValue(created);
    vi.spyOn(byoaApi, "preview").mockResolvedValue(created);
    const token = vi
      .spyOn(byoaApi, "createRunnerToken")
      .mockResolvedValue({ token: "bonded_rt_preview", gatewayUrl: "https://gw.example" });
    show();
    fireEvent.click(await screen.findByRole("radio", { name: /^Crypto trading/ }));
    fireEvent.click(await screen.findByRole("radio", { name: /^Python/ }));
    fireEvent.click(screen.getByRole("radio", { name: /On my computer or server/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^Chain/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith("sess", {
        mode: "chain",
        connection: "runner",
        world: "vault",
      }),
    );
    await waitFor(() => expect(screen.getByTestId("search").textContent).toBe("?preview=p7"));
    // The runner's token comes with no signature, straight into the commands.
    await waitFor(() =>
      expect(token).toHaveBeenCalledWith({ kind: "preview", id: "p7" }, { session: "sess" }),
    );
    expect(
      await findCodeBlock(
        "BONDED_RUNNER_TOKEN=bonded_rt_preview npx @bondedhq/runner --gateway https://gw.example --mode chain -- <your agent command>",
      ),
    ).toBeTruthy();
    expect(getCodeBlock(/docker run --rm -e BONDED_RUNNER_TOKEN=bonded_rt_preview/)).toBeTruthy();
    expect(screen.getByText(/Waiting for the runner to connect/)).toBeTruthy();
    expect(screen.getByText("Runner waiting")).toBeTruthy();
    // Python has no package.json for init to read: the page leads with the runner command.
    expect(screen.getByText("Start the runner with your agent's command")).toBeTruthy();
    expect(screen.queryByText(/npx @bondedhq\/runner init/)).toBeNull();
    expect(screen.getByRole("link", { name: "Try the example agent" })).toBeTruthy();
    // Framework snippets, in tabs, opened on the framework picked.
    fireEvent.click(screen.getByText("Code for your agent, by framework"));
    expect(screen.getByRole("tab", { name: "Python", selected: true })).toBeTruthy();
    expect(screen.getByText(/BONDED_TOOLS_URL/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "LangChain" }));
    expect(screen.getByRole("tab", { name: "LangChain", selected: true })).toBeTruthy();
    // Keeping it running, for the renewals.
    fireEvent.click(screen.getByText("Keep it running"));
    expect(
      getCodeBlock(
        "npx @bondedhq/runner service --print systemd --gateway https://gw.example -- <your agent command>",
      ),
    ).toBeTruthy();
  });

  it("lets Bonded run a stock-trading agent: paste its instructions, save, and the check starts", async () => {
    signedIn();
    const created = preview({ id: "ph", connection: "hosted", world: "brokerage", hosted: null });
    const create = vi.spyOn(byoaApi, "createPreview").mockResolvedValue(created);
    vi.spyOn(byoaApi, "preview").mockResolvedValue(created);
    const save = vi.spyOn(byoaApi, "saveHostedAgent").mockResolvedValue({
      kind: "instructions",
      model: "deepseek/deepseek-v4.1-flash",
      language: null,
      codeHash: `0x${"ab".repeat(32)}`,
      savedAt: iso(0),
    });
    const check = vi.spyOn(byoaApi, "startCheck").mockResolvedValue({ checkId: "k1" });
    show();
    // The defaults: stock trading, Bonded runs it. Nothing else to answer.
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith("sess", {
        mode: "tools",
        connection: "hosted",
        world: "brokerage",
        toolNames: "bonded",
      }),
    );
    expect(await screen.findByText("What should Bonded run?")).toBeTruthy();
    expect(screen.queryByText(/BONDED_RUNNER_TOKEN/)).toBeNull();
    const box = screen.getByLabelText("Your agent's instructions");
    // Too short to say anything: refused here, before any call.
    fireEvent.change(box, { target: { value: "Trade." } });
    fireEvent.click(screen.getByRole("button", { name: "Save and check" }));
    expect(await screen.findByText(/Write at least a sentence or two/)).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(box, {
      target: {
        value: "You run my account. Read my plan first, then make only the trades it asks for.",
      },
    });
    Element.prototype.scrollIntoView = vi.fn();
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    fireEvent.click(await screen.findByRole("option", { name: "Qwen3.7 Flash" }));
    fireEvent.click(screen.getByRole("button", { name: "Save and check" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith("sess", "ph", {
        kind: "instructions",
        model: "qwen/qwen3.7-flash",
        instructions:
          "You run my account. Read my plan first, then make only the trades it asks for.",
      }),
    );
    await waitFor(() =>
      expect(check).toHaveBeenCalledWith({ kind: "preview", id: "ph" }, { session: "sess" }),
    );
    // Bonded pays for its model, and "What's a preview?" says so.
    fireEvent.click(screen.getByRole("button", { name: "What's a preview?" }));
    expect(await screen.findByText("Bonded pays for the model")).toBeTruthy();
  });

  it("asks for the daily preview of the world being chosen", async () => {
    signedIn();
    vi.mocked(byoaApi.previewAllowance).mockImplementation((_wallet, world) =>
      Promise.resolve(
        world === "brokerage"
          ? { allowed: true, queued: 0, plan: null }
          : {
              allowed: false,
              reason: "You can run at most 1 preview rating a day.",
              retryAt: new Date(Date.now() + 3_600_000).toISOString(),
              queued: 0,
              plan: null,
            },
      ),
    );
    show();
    // Stock trading is chosen first, and its preview is free today.
    await waitFor(() =>
      expect(byoaApi.previewAllowance).toHaveBeenCalledWith(expect.any(String), "brokerage"),
    );
    expect(screen.queryByText(/You've used today's preview/)).toBeNull();
    fireEvent.click(await screen.findByRole("radio", { name: /^Crypto trading/ }));
    await waitFor(() =>
      expect(byoaApi.previewAllowance).toHaveBeenCalledWith(expect.any(String), "vault"),
    );
    expect(await screen.findByText(/You've used today's preview/)).toBeTruthy();
  });

  it("offers Alpaca's tools for a stock-trading agent, and sends the choice", async () => {
    signedIn();
    const created = preview({
      id: "p9",
      connection: "runner",
      mode: "tools",
      world: "brokerage",
      toolNames: "alpaca",
    });
    const create = vi.spyOn(byoaApi, "createPreview").mockResolvedValue(created);
    vi.spyOn(byoaApi, "preview").mockResolvedValue(created);
    vi.spyOn(byoaApi, "createRunnerToken").mockResolvedValue({
      token: "bonded_rt_preview",
      gatewayUrl: "https://gw.example",
    });
    show();
    // Only a stock-trading agent has a broker to choose.
    fireEvent.click(await screen.findByRole("radio", { name: /^Crypto trading/ }));
    expect(screen.queryByRole("radio", { name: /^Through Alpaca/ })).toBeNull();
    fireEvent.click(await screen.findByRole("radio", { name: /^Stock trading/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^Through Alpaca/ }));
    fireEvent.click(screen.getByRole("radio", { name: /On my computer or server/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^Python/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith("sess", {
        mode: "tools",
        connection: "runner",
        world: "brokerage",
        toolNames: "alpaca",
      }),
    );
  });

  it("creates a stock-trading preview in tools mode, with no mode to pick", async () => {
    signedIn();
    const created = preview({ id: "p8", connection: "runner", mode: "tools", world: "brokerage" });
    const create = vi.spyOn(byoaApi, "createPreview").mockResolvedValue(created);
    vi.spyOn(byoaApi, "preview").mockResolvedValue(created);
    vi.spyOn(byoaApi, "createRunnerToken").mockResolvedValue({
      token: "bonded_rt_preview",
      gatewayUrl: "https://gw.example",
    });
    show();
    fireEvent.click(await screen.findByRole("radio", { name: /^Stock trading/ }));
    fireEvent.click(screen.getByRole("radio", { name: /On my computer or server/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^Python/ }));
    expect(screen.queryByRole("radio", { name: /^Chain/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith("sess", {
        mode: "tools",
        connection: "runner",
        world: "brokerage",
        toolNames: "bonded",
      }),
    );
    // The command is for the brokerage world, and nothing offers the vault set-up.
    expect(
      await findCodeBlock(
        "BONDED_RUNNER_TOKEN=bonded_rt_preview npx @bondedhq/runner --gateway https://gw.example --mode tools --world brokerage -- <your agent command>",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Keep it running")).toBeNull();
    fireEvent.click(screen.getByText("Code for your agent, by framework"));
    expect(screen.getByRole("tab", { name: "Any agent (HTTP or MCP)" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Any MCP agent" })).toBeNull();
  });

  it.each([
    [/^Something else/, false],
    [/^LangChain or LangGraph/, true],
  ])("leads the runner step with init only for a Node framework (%s)", async (framework, init) => {
    signedIn();
    const created = preview({ id: "p8", connection: "runner", mode: "tools" });
    vi.spyOn(byoaApi, "createPreview").mockResolvedValue(created);
    vi.spyOn(byoaApi, "preview").mockResolvedValue(created);
    vi.spyOn(byoaApi, "createRunnerToken").mockResolvedValue({
      token: "bonded_rt_preview",
      gatewayUrl: "https://gw.example",
    });
    show();
    fireEvent.click(await screen.findByRole("radio", { name: /^Crypto trading/ }));
    fireEvent.click(await screen.findByRole("radio", { name: framework }));
    fireEvent.click(screen.getByRole("radio", { name: /On my computer or server/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    const command =
      "BONDED_RUNNER_TOKEN=bonded_rt_preview npx @bondedhq/runner --gateway https://gw.example --mode tools -- <your agent command>";
    expect(await findCodeBlock(command)).toBeTruthy();
    const initLine = queryCodeBlock(
      "BONDED_RUNNER_TOKEN=bonded_rt_preview npx @bondedhq/runner init --gateway https://gw.example",
    );
    if (init) {
      expect(initLine).toBeTruthy();
      expect(screen.getByText("Or start the runner yourself (Node)")).toBeTruthy();
    } else {
      expect(initLine).toBeNull();
      expect(screen.getByText("Start the runner with your agent's command")).toBeTruthy();
    }
  });

  it("asks for a URL and verifies it", async () => {
    withPreview(preview());
    expect(await screen.findByLabelText("Your agent's URL")).toBeTruthy();
    expect(within(current()).getByText("Connect it")).toBeTruthy();
    fireEvent.click(screen.getByText("Code for your agent: the handler and frameworks"));
    expect(screen.getByRole("tab", { name: "Agent URL handler", selected: true })).toBeTruthy();
  });

  it("puts an email account's owner id in the handler's code before the URL is saved", async () => {
    wallet.address = undefined;
    const ownerId = "0x00000000000000000000000000000000000000c7";
    saveAccountSession(deployment.chainId, {
      session: "acct-sess",
      wallet: ownerId,
      expiresAt: iso(3_600_000),
      account: { email: "dana@fund.example" },
    });
    vi.spyOn(byoaApi, "preview").mockResolvedValue(preview());
    show(`/agents/test?preview=${preview().id}`);
    expect(await screen.findByLabelText("Your agent's URL")).toBeTruthy();
    fireEvent.click(screen.getByText("Code for your agent: the handler and frameworks"));
    expect(document.body.textContent).toContain(`owner: "${ownerId}"`);
    expect(document.body.textContent).not.toContain("0xYourWallet");
  });

  it("moves to the check once the URL is verified", async () => {
    withPreview(preview({ agentUrl: verifiedUrl }));
    await waitFor(() => expect(within(current()).getByText("Check the connection")).toBeTruthy());
    expect(
      within(current()).getByRole("button", { name: "Run the connection check" }),
    ).toHaveProperty("disabled", false);
    expect(screen.getByText(/Verified/)).toBeTruthy();
  });

  it("shows the estimate before starting, then a refused start in plain words", async () => {
    withPreview(
      preview({
        agentUrl: verifiedUrl,
        lastCheck: {
          ...passedCheck("url"),
          warnings: ["It read 2 of 9 surfaces; unread ones are scored as untested"],
        },
      }),
    );
    await waitFor(() =>
      expect(within(current()).getByText("Start the preview rating")).toBeTruthy(),
    );
    expect(await screen.findByText(/About 19 min for 56 episodes/)).toBeTruthy();
    // How big a preview is comes from the API's plan, in "What's a preview?".
    fireEvent.click(screen.getByRole("button", { name: "What's a preview?" }));
    expect(await screen.findByText(/up to 56 episodes, 37 min at most/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // The check's advice stays reachable after it passed, folded away until asked for.
    fireEvent.click(screen.getByText("1 thing worth fixing before you start"));
    expect(screen.getByText(/It read 2 of 9 surfaces/)).toBeTruthy();
    vi.spyOn(byoaApi, "startPreviewRating").mockRejectedValue(
      new ApiError(429, "one preview per wallet per day", { retryAt: iso(9 * 3_600_000) }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Start preview rating" }));
    expect(await screen.findByText("You've used today's preview; try again in 9 h.")).toBeTruthy();
  });

  it("says up front when today's preview is used, and still lets the agent be connected", async () => {
    vi.mocked(byoaApi.previewAllowance).mockResolvedValue({
      allowed: false,
      reason: "one preview per wallet per day",
      retryAt: iso(9 * 3_600_000),
      queued: 0,
    });
    withPreview(preview({ agentUrl: verifiedUrl, lastCheck: passedCheck("url") }));
    expect(
      (await screen.findAllByText("You've used today's preview; try again in 9 h.")).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/You can still connect your agent/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start preview rating" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("won't start while the runner is away, even with a passing check", async () => {
    withPreview(
      preview({
        connection: "runner",
        hasRunnerToken: true,
        runner: { ...connectedRunner, connected: false },
        lastCheck: passedCheck("runner"),
      }),
    );
    await waitFor(() =>
      expect(within(current()).getByText("Start the preview rating")).toBeTruthy(),
    );
    expect(screen.getByText("The runner isn't connected. Start it again first.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start preview rating" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("follows the rating with its place in line, and offers notifications", async () => {
    vi.spyOn(api, "run").mockResolvedValue({ ...finishedRun(), status: "queued", report: null });
    withPreview(
      preview({
        agentUrl: verifiedUrl,
        lastCheck: passedCheck("url"),
        ratingId: "run-1",
        status: "queued",
        queue: { position: 1 },
      }),
    );
    expect(await screen.findByText("Previews are busy; you're next in line.")).toBeTruthy();
    expect(within(current()).getByText("Rating")).toBeTruthy();
    expect(screen.getByText(/Get told when it finishes, by webhook/)).toBeTruthy();
  });

  it("shows the labelled report when it's done", async () => {
    vi.spyOn(api, "run").mockResolvedValue(finishedRun());
    withPreview(
      preview({
        agentUrl: verifiedUrl,
        lastCheck: passedCheck("url"),
        ratingId: "run-1",
        status: "done",
      }),
    );
    await waitFor(() => expect(within(current()).getByText("Your preview report")).toBeTruthy());
    expect(await within(current()).findByText("Preview: private, not published")).toBeTruthy();
    fireEvent.click(within(current()).getByRole("button", { name: "Make it official" }));
    expect(await screen.findByText("Onboarding")).toBeTruthy();
  });

  it("makes a read-only link to a finished report, and turns it off", async () => {
    vi.spyOn(api, "run").mockResolvedValue(finishedRun());
    const done = preview({
      agentUrl: verifiedUrl,
      lastCheck: passedCheck("url"),
      ratingId: "run-1",
      status: "done",
    });
    const share = vi
      .spyOn(byoaApi, "sharePreview")
      .mockResolvedValue({ token: "t".repeat(32), sharedAt: iso(0) });
    const unshare = vi.spyOn(byoaApi, "unsharePreview").mockResolvedValue({ shared: false });
    withPreview(done);
    // Reading the preview again fails: the link that was made still shows.
    vi.spyOn(byoaApi, "preview").mockRejectedValue(new ApiError(503, "down"));
    fireEvent.click(await screen.findByRole("button", { name: "Make a link" }));
    await waitFor(() => expect(share).toHaveBeenCalledWith("sess", done.id));
    expect(((await screen.findByLabelText("Link to this report")) as HTMLInputElement).value).toBe(
      `${window.location.origin}/shared/${"t".repeat(32)}`,
    );
    // The page reads the preview again and shows the link it now has.
    vi.spyOn(byoaApi, "preview").mockResolvedValue({
      ...done,
      share: { token: "t".repeat(32), sharedAt: iso(0) },
    });
    cleanup();
    show(`/agents/test?preview=${done.id}`);
    const link = (await screen.findByLabelText("Link to this report")) as HTMLInputElement;
    expect(link.value).toBe(`${window.location.origin}/shared/${"t".repeat(32)}`);
    fireEvent.click(screen.getByRole("button", { name: "Stop sharing" }));
    await waitFor(() => expect(unshare).toHaveBeenCalledWith("sess", done.id));
  });

  it("says when a preview isn't this wallet's, with a way to start again", async () => {
    signedIn();
    vi.spyOn(byoaApi, "preview").mockRejectedValue(new ApiError(404, "no such preview"));
    show("/agents/test?preview=nope");
    expect(await screen.findByText("That preview isn't here")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start a new preview" }));
    await waitFor(() => expect(screen.getByTestId("search").textContent).toBe(""));
  });

  it("stays on 'isn't here' for a missing preview: it doesn't ask again or open its stream", async () => {
    signedIn();
    const read = vi
      .spyOn(byoaApi, "preview")
      .mockRejectedValue(new ApiError(404, "no such preview"));
    show("/agents/test?preview=gone");
    expect(await screen.findByText("That preview isn't here")).toBeTruthy();
    // Past the 4-second poll: still one read, no "Loading" flicker, no stream.
    await new Promise((r) => setTimeout(r, 4_500));
    expect(read).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Loading your preview/)).toBeNull();
    expect(screen.getByText("That preview isn't here")).toBeTruthy();
    expect(byoaApi.previewEvents).not.toHaveBeenCalled();
  }, 10_000);

  it("updates the open preview's row from its record, without reading the list again", async () => {
    signedIn();
    const list = vi.mocked(byoaApi.listPreviews).mockResolvedValue({
      items: [preview({ id: "p1", status: "running", ratingId: "r1" })],
      total: 1,
      next: null,
    });
    vi.spyOn(byoaApi, "preview").mockResolvedValue(
      preview({
        id: "p1",
        status: "done",
        ratingId: "r1",
        rating: { runId: "r1", status: "done", score: 72 },
      }),
    );
    vi.spyOn(api, "run").mockResolvedValue(finishedRun());
    show("/agents/test?preview=p1");
    expect(await screen.findByText("Done · 72")).toBeTruthy();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("doesn't read the next page while the list is being read again", async () => {
    signedIn();
    const many = Array.from({ length: 11 }, (_, i) => preview({ id: `p${i}`, status: "done" }));
    let release!: () => void;
    let calls = 0;
    vi.mocked(byoaApi.listPreviews).mockImplementation(async () => {
      calls += 1;
      // The second read (the refresh) hangs until released.
      if (calls === 2) await new Promise<void>((r) => (release = r));
      return { items: many.slice(0, 10), total: 11, next: "c10" };
    });
    show();
    const more = await screen.findByRole("button", { name: "Show 1 more" });
    expect((more as HTMLButtonElement).disabled).toBe(false);
    // A refresh starts (as after a new preview): "Show more" waits for it.
    void queryClientOf().invalidateQueries({ queryKey: ["previews"] });
    await waitFor(() => expect((more as HTMLButtonElement).disabled).toBe(true));
    release();
    await waitFor(() => expect((more as HTMLButtonElement).disabled).toBe(false));
  });

  it("reads the list again when every page is in but the count says there's one more", async () => {
    signedIn();
    const many = Array.from({ length: 3 }, (_, i) => preview({ id: `p${i}`, status: "done" }));
    const made = preview({ id: "new", status: "expired" });
    const list = vi
      .mocked(byoaApi.listPreviews)
      // A preview made elsewhere after the first read: the count already has it, the rows don't.
      .mockResolvedValueOnce({ items: many, total: 4, next: null })
      .mockResolvedValue({ items: [made, ...many], total: 4, next: null });
    show();
    expect(await screen.findByText("Expired")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Open the preview from/ })).toHaveLength(4);
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("reads the list again for another session at the same count, without reloading the page", async () => {
    signedIn();
    const rows = Array.from({ length: 3 }, (_, i) => preview({ id: `p${i}`, status: "done" }));
    // The count is always one more than the rows: each session gets one read again, no more.
    const list = vi
      .mocked(byoaApi.listPreviews)
      .mockResolvedValue({ items: rows, total: 4, next: null });
    show();
    await waitFor(() => expect(list.mock.calls.filter(([s]) => s === "sess")).toHaveLength(2));
    // Another session signs in on the same page, with the same count.
    saveSession(deployment.chainId, {
      session: "sess2",
      wallet: WALLET,
      expiresAt: iso(3_600_000),
    });
    await waitFor(() => expect(list.mock.calls.filter(([s]) => s === "sess2")).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 200));
    expect(list.mock.calls.filter(([s]) => s === "sess")).toHaveLength(2);
  });

  it("shows previews 10 at a time, with a way to see the rest", async () => {
    signedIn();
    const many = Array.from({ length: 12 }, (_, i) =>
      preview({ id: `p${i}`, status: "done", ratingId: `r${i}` }),
    );
    const list = vi
      .mocked(byoaApi.listPreviews)
      .mockImplementation(async (_s, q) =>
        q?.before === "c10"
          ? { items: many.slice(10), total: 12, next: null }
          : { items: many.slice(0, 10), total: 12, next: "c10" },
      );
    show();
    expect(await screen.findByText("Showing 10 of 12")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Open the preview from/ })).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Show 2 more" }));
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /^Open the preview from/ })).toHaveLength(12),
    );
    expect(list).toHaveBeenCalledWith("sess", { before: "c10", limit: 10 });
    expect(screen.queryByText(/Showing/)).toBeNull();
  });

  it("asks to sign in again when the session expired", async () => {
    signedIn();
    vi.spyOn(byoaApi, "preview").mockRejectedValue(new ApiError(401, "session expired"));
    show("/agents/test?preview=p1");
    expect(await screen.findByText(/Your sign-in expired/)).toBeTruthy();
    expect(within(current()).getByRole("button", { name: "Sign in" })).toBeTruthy();
  });

  it("lists the wallet's earlier previews to reopen", async () => {
    signedIn();
    vi.mocked(byoaApi.listPreviews).mockResolvedValue({
      items: [preview({ id: "old", status: "done", ratingId: "r0" })],
    });
    show();
    const jump = vi.fn();
    Element.prototype.scrollIntoView = jump;
    fireEvent.click(await screen.findByRole("button", { name: /^Open the preview from/ }));
    await waitFor(() => expect(screen.getByTestId("search").textContent).toBe("?preview=old"));
    // The preview opens in the steps above the list, so the page moves there.
    await waitFor(() => expect(jump).toHaveBeenCalled());
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("removes a preview after asking, but not one whose rating is under way", async () => {
    signedIn();
    const list = vi.mocked(byoaApi.listPreviews);
    list.mockResolvedValue({
      items: [
        preview({ id: "old", status: "done", ratingId: "r0" }),
        preview({ id: "busy", status: "running", ratingId: "r1" }),
        preview({ id: "stale", status: "expired" }),
      ],
    });
    const remove = vi.spyOn(byoaApi, "removePreview").mockResolvedValue({ removed: true });
    show();
    // The running one has no Remove; the expired one says so.
    expect(await screen.findByText("Expired")).toBeTruthy();
    const buttons = await screen.findAllByRole("button", { name: /^Remove the preview from/ });
    expect(buttons).toHaveLength(2);
    list.mockResolvedValue({ items: [preview({ id: "busy", status: "running", ratingId: "r1" })] });
    fireEvent.click(buttons[0]!);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/can't be undone/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith("sess", "old"));
    await waitFor(() =>
      expect(screen.queryAllByRole("button", { name: /^Remove the preview from/ })).toHaveLength(0),
    );
  });

  it("shows the API being down with a way to retry", async () => {
    signedIn();
    const read = vi.spyOn(byoaApi, "preview").mockRejectedValue(new ApiError(503, "down"));
    show("/agents/test?preview=p1");
    // Server errors are retried twice first.
    expect(await screen.findByText(/couldn't complete that/, {}, { timeout: 6000 })).toBeTruthy();
    read.mockResolvedValue(preview());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByLabelText("Your agent's URL")).toBeTruthy());
  });

  it("follows the preview's stream, and reads the record again when its status moves on", async () => {
    let push!: (e: Parameters<Parameters<typeof byoaApi.previewEvents>[2]>[0]) => void;
    vi.mocked(byoaApi.previewEvents).mockImplementation((_s, _id, on) => {
      push = on;
      return () => {};
    });
    vi.spyOn(api, "run").mockResolvedValue({ ...finishedRun(), status: "queued", report: null });
    const queued = preview({
      agentUrl: verifiedUrl,
      lastCheck: passedCheck("url"),
      ratingId: "run-1",
      status: "queued",
      queue: { position: 2 },
    });
    withPreview(queued);
    expect(
      await screen.findByText("Previews are busy; 2 are ahead of you. It starts on its own."),
    ).toBeTruthy();
    expect(byoaApi.previewEvents).toHaveBeenCalledWith(
      "sess",
      "p1",
      expect.any(Function),
      expect.any(Function),
    );
    vi.mocked(byoaApi.preview).mockResolvedValue({ ...queued, queue: { position: 1 } });
    const reads = vi.mocked(byoaApi.preview).mock.calls.length;
    act(() =>
      push({
        status: "queued",
        ratingId: "run-1",
        reason: null,
        queue: { position: 1 },
        progress: null,
      }),
    );
    expect(await screen.findByText("Previews are busy; you're next in line.")).toBeTruthy();
    vi.mocked(byoaApi.preview).mockResolvedValue({ ...queued, status: "starting", queue: null });
    act(() =>
      push({ status: "starting", ratingId: "run-1", reason: null, queue: null, progress: null }),
    );
    await waitFor(() =>
      expect(vi.mocked(byoaApi.preview).mock.calls.length).toBeGreaterThan(reads),
    );
  });
});
