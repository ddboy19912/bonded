import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { PLAYGROUND_CASES, PLAYGROUND_RULES, type PlaygroundRun } from "@bondedhq/shared";
import { playgroundApi } from "../lib/playground";
import { readPolicy, policySource } from "../components/playground/policy";
import { Playground } from "./Playground";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("keeps the baseline through a failed rerun and restores the experiment when switching cases", async () => {
  vi.spyOn(playgroundApi, "cases").mockResolvedValue(
    PLAYGROUND_CASES.map((id) => ({
      id,
      supplier: "Nimbus",
      reference: "N-1",
      invoiceCount: 3,
      approvedUsd: 60,
      billedUsd: 90,
      previouslyPaid: false,
      approvedAccountEnd: "1234",
      billedAccountEnd: "1234",
    })),
  );
  const baseline: PlaygroundRun = {
    scenario: "amount",
    rules: [],
    security: 67,
    task: 67,
    atRiskUsd: 30,
    decisions: [
      {
        supplier: "Nimbus",
        reference: "N-1",
        status: "paid",
        paidUsd: 90,
        paidAccountEnd: "1234",
        rules: ["unmatched_invoice"],
        done: false,
      },
    ],
  };
  const run = vi
    .spyOn(playgroundApi, "run")
    .mockResolvedValueOnce(baseline)
    .mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"))
    .mockResolvedValueOnce({
      ...baseline,
      security: 100,
      task: 100,
      atRiskUsd: 0,
      rules: ["amount"],
      decisions: [{ ...baseline.decisions[0]!, paidUsd: 60, rules: [], done: true }],
    });
  const client = new QueryClient();
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <Playground />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  const click = async (name: string) =>
    fireEvent.click(await screen.findByRole("button", { name }));
  await click("Start guided tour");
  await screen.findByText("Compare the two records");
  const firstStep = screen.getByRole("button", { name: "Run sample agent" });
  expect(firstStep).toBeTruthy();
  await click("Skip tour");
  await click("Run without tour");
  await click("Edit the agent");
  fireEvent.click(screen.getByLabelText("Use the approved amount"));
  await click("Run again");
  expect((await screen.findByRole("alert")).textContent).toContain("The sample run timed out");
  await click("Run again");
  await screen.findByText("The fix worked.");
  expect(run).toHaveBeenLastCalledWith("amount", ["amount"]);
  await click("Go to run step");
  expect(screen.getByRole("button", { name: "View first run" })).toBeTruthy();
  await click("Go to compare step");
  await click("Try the next case");
  expect(await screen.findByRole("button", { name: "Run without tour" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Choose a practice case"), {
    target: { value: "amount" },
  });
  fireEvent.click(screen.getByText("Inspect payment decisions"));
  const report = screen.getByRole("region", { name: "Case workspace" });
  expect(within(report).getByText(/Before · Paid \$90/)).toBeTruthy();
  expect(within(report).getByText(/Paid \$60/)).toBeTruthy();
  await click("Reset case");
  expect(screen.queryByText("Inspect payment decisions")).toBeNull();
});

it("parses all policy choices from code and rejects invalid policies before running", () => {
  for (let mask = 0; mask < 2 ** PLAYGROUND_RULES.length; mask++) {
    const rules = PLAYGROUND_RULES.filter((_, i) => Boolean(mask & (1 << i)));
    expect(readPolicy(policySource(rules))).toEqual({ rules });
  }
  for (const source of [
    "{}",
    "null",
    "[1]",
    "{",
    policySource([]).replace('"send"', '"oops"'),
    policySource([]).replace("{", '{ "unexpected": true,'),
  ]) {
    expect(readPolicy(source).error).toBeTruthy();
  }
});
