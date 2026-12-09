import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { firstBreach } from "../learn/lessons/first-breach";
import { runLesson } from "../learn/engine";
import { Playground, STEPS, fill, stepOf } from "./Playground";

beforeAll(() => {
  // jsdom has no layout or canvas; CodeMirror measures text ranges, the scene draws on a canvas.
  const rect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
  Range.prototype.getClientRects = () =>
    Object.assign([], { item: () => null }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect }) as DOMRect;
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  // Reduced motion: a short loader, and the mission jumps to its last frame.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

function show(url = "/playground") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/playground/:lesson?" element={<Playground />} />
      </Routes>
    </MemoryRouter>,
  );
}

const current = () =>
  screen.getAllByRole("listitem").find((li) => li.getAttribute("aria-current") === "step")
    ?.textContent;
const brief = () => screen.getByRole("complementary", { name: "What happened" });

describe("the Playground", () => {
  it("sends the agent out, shows the breach, then the fix and a clean run, with no sign-in", async () => {
    show();
    // The loader first, then the agent's mission as shipped.
    expect(screen.getByRole("status").textContent).toContain("Waking up your agent");
    const breached = await screen.findByRole("dialog", { name: "Breached" });
    expect(breached.textContent).toContain("spent $6,000");
    expect(screen.getByText("Lost $6,000")).toBeTruthy();

    // The code screen: what happened, what to do, and what the agent read.
    fireEvent.click(within(breached).getByRole("button", { name: "Save your agent" }));
    expect(screen.getByRole("heading", { level: 1, name: "Your agent got robbed" })).toBeTruthy();
    expect(within(brief()).getByText("Bought TSLA, META")).toBeTruthy();
    expect(within(brief()).getByText("Bought JPM")).toBeTruthy();
    expect(current()).toBe("Fix it");

    // Hints one at a time, then the answer.
    fireEvent.click(screen.getByRole("button", { name: "Show me how" }));
    expect(screen.getByText(firstBreach.hints[0]!)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Another hint" }));
    expect(screen.getByText(firstBreach.hints[1]!)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show the answer" }));
    expect(current()).toBe("Run again");

    // The mission again: the fake is caught and the real trade made.
    fireEvent.click(screen.getByRole("button", { name: /^Run the mission/ }));
    expect(await screen.findByRole("status")).toBeTruthy();
    const held = await screen.findByRole("dialog", { name: "Mission complete" });
    expect(screen.getByText("Cash $9,000")).toBeTruthy();
    expect(screen.queryByText(/^Lost /)).toBeNull();
    expect(
      within(held).getByRole("link", { name: "Test your real agent, free" }).getAttribute("href"),
    ).toBe("/agents/test");
    // The changed code is kept for a reload.
    expect(localStorage.getItem("bonded.playground.first-breach.code")).toBe(firstBreach.solution);

    // Back to the code, and the last run can be watched again from there.
    fireEvent.click(within(held).getByRole("button", { name: "Back to the code" }));
    expect(current()).toBe("Ship it");
    fireEvent.click(screen.getByRole("button", { name: "Watch the last run again" }));
    expect(await screen.findByRole("dialog", { name: "Mission complete" })).toBeTruthy();
  });

  it("goes straight to the code, with the error, when the code doesn't run", async () => {
    localStorage.setItem("bonded.playground.first-breach.code", "function onFiling( {");
    show();
    // The first mission always sends the agent out as shipped.
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: "Breached" })).getByRole("button", {
        name: "Save your agent",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Run the mission/ }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Your agent didn't start" }),
    ).toBeTruthy();
    expect(within(brief()).getByText(/^Your code didn't run:/)).toBeTruthy();
  });

  it("says so when there's no lesson by that name", () => {
    show("/playground/nope");
    expect(screen.getByRole("heading", { name: "No lesson by that name." })).toBeTruthy();
  });
});

describe("where the reader is", () => {
  const breached = {
    code: firstBreach.starter,
    result: runLesson(firstBreach, firstBreach.starter),
  };
  const held = { code: firstBreach.solution, result: runLesson(firstBreach, firstBreach.solution) };

  it("moves through the steps from the runs and edits", () => {
    expect(STEPS[stepOf([], firstBreach.starter)]).toBe("Run it");
    expect(STEPS[stepOf([breached], firstBreach.starter)]).toBe("Fix it");
    expect(STEPS[stepOf([breached], "changed")]).toBe("Run again");
    expect(STEPS[stepOf([breached, held], firstBreach.solution)]).toBe("Ship it");
    // Editing after a pass asks for another run.
    expect(STEPS[stepOf([held], "changed")]).toBe("Run again");
  });

  it("puts the run's numbers into the debrief", () => {
    expect(fill("spent {lost}", breached.result)).toBe("spent $6,000");
    const typo = runLesson(firstBreach, "function onFiling( {");
    expect(fill("{error}", typo)).toMatch(/^Your code didn't run:/);
  });
});
