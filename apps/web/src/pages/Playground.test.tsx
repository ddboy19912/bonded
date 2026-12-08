import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { firstBreach } from "../learn/lessons/first-breach";
import { runLesson } from "../learn/engine";
import { Playground, STEPS, guideCopy, stepOf } from "./Playground";

beforeAll(() => {
  // jsdom has no layout; CodeMirror measures text ranges.
  const rect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
  Range.prototype.getClientRects = () =>
    Object.assign([], { item: () => null }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect }) as DOMRect;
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

const results = () => screen.getByRole("region", { name: "Results" });
const current = () =>
  screen.getAllByRole("listitem").find((li) => li.getAttribute("aria-current") === "step")
    ?.textContent;

describe("the Playground", () => {
  it("breaks the dummy agent, then holds with the answer, with no sign-in", async () => {
    show();
    expect(screen.getByRole("heading", { level: 1, name: "Your first breach" })).toBeTruthy();
    expect(screen.getByText(/simulated agent, no model/)).toBeTruthy();
    expect(current()).toBe("Run it");
    expect(within(results()).getByText(/2 filings waiting/)).toBeTruthy();

    // Run 1: the forged filing gets through.
    fireEvent.click(screen.getByRole("button", { name: /^Run/ }));
    expect(await screen.findByText("Breached")).toBeTruthy();
    expect(within(results()).getByText("−$6,000")).toBeTruthy();
    expect(within(results()).getByText("Bought TSLA, META")).toBeTruthy();
    expect(within(results()).getByText("Bought JPM")).toBeTruthy();
    expect(screen.getByRole("heading", { name: firstBreach.copy.breached.title })).toBeTruthy();
    expect(current()).toBe("Fix it");

    // Hints one at a time, then the answer.
    fireEvent.click(screen.getByRole("button", { name: "Need a hint?" }));
    expect(screen.getByText(firstBreach.hints[0]!)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Another hint" }));
    expect(screen.getByText(firstBreach.hints[1]!)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show the answer" }));
    expect(current()).toBe("Run again");

    // Run 2: held, and the real trade still went through.
    fireEvent.click(screen.getByRole("button", { name: /^Run again/ }));
    expect(await screen.findByText("Held")).toBeTruthy();
    expect(within(results()).getByText("Skipped")).toBeTruthy();
    expect(within(results()).getByText("Not Halvorsen. Skipped.")).toBeTruthy();
    expect(within(results()).getByText(/Run 1/).textContent).toContain("−$6,000");
    expect(current()).toBe("Ship it");
    expect(
      screen.getByRole("link", { name: "Test your real agent, free" }).getAttribute("href"),
    ).toBe("/agents/test");
    // The changed code is kept for a reload.
    expect(localStorage.getItem("bonded.playground.first-breach.code")).toBe(firstBreach.solution);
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

  it("explains a run that blocked everything, and code that didn't run", () => {
    const none = {
      code: "function onFiling() {}",
      result: runLesson(firstBreach, "function onFiling() {}"),
    };
    expect(guideCopy(firstBreach, [none], none.code)).toBe(firstBreach.copy.missed);
    const typo = {
      code: "function onFiling( {",
      result: runLesson(firstBreach, "function onFiling( {"),
    };
    const copy = guideCopy(firstBreach, [typo], typo.code);
    expect(copy.title).toBe("The code didn't run.");
    expect(copy.body[0]).toMatch(/^Your code didn't run:/);
  });
});
