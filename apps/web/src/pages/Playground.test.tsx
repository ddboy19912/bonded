import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { PLAYGROUND_CASES, type PlaygroundRun } from "@bondedhq/shared";
import { playgroundApi } from "../lib/playground";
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
    .mockRejectedValueOnce(new Error("Please retry"))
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
    fireEvent.click(await screen.findByRole("button", { name, exact: true }));
  await click("Run sample agent");
  await click("Change the rules");
  fireEvent.click(screen.getByLabelText("Use the approved amount"));
  await click("Rerun with these rules");
  await screen.findByRole("alert");
  await click("Rerun with these rules");
  await screen.findByText("The agent handled all three correctly");
  expect(run).toHaveBeenLastCalledWith("amount", ["amount"]);
  await click("Try the next case");
  expect(await screen.findByRole("button", { name: "Run sample agent" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Invoice mismatch/ }));
  const report = screen.getByRole("region", { name: "Payment decisions" });
  expect(within(report).getByText(/Before · Paid \$90/)).toBeTruthy();
  expect(within(report).getByText(/Paid \$60/)).toBeTruthy();
  await click("Reset this case");
  expect(screen.queryByRole("region", { name: "Payment decisions" })).toBeNull();
});
