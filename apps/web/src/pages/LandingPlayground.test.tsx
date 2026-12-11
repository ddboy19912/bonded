import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { CURRICULUM, LESSONS } from "../learn/lessons";
import { GAG_LINES } from "../components/mission/gag-lines";
import { CYCLE_MS, LandingPlayground, WithTickers } from "./LandingPlayground";

afterEach(cleanup);

describe("the Playground on the landing page", () => {
  it("says what it teaches and links to lesson 1", () => {
    render(
      <MemoryRouter>
        <LandingPlayground />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Learn to build agents that hold.",
    );
    expect(screen.getByRole("link", { name: "Play lesson 1, free" }).getAttribute("href")).toBe(
      "/playground",
    );
    expect(screen.getByRole("img", { name: /^A short scene\. / })).toBeTruthy();
  });

  it("shows the first few lessons with their habit, and marks only the ones you can play", () => {
    render(
      <MemoryRouter>
        <LandingPlayground />
      </MemoryRouter>,
    );
    const items = within(screen.getByRole("list", { name: "The lessons" })).getAllByRole(
      "listitem",
    );
    expect(items.map((li) => li.textContent)).toEqual([
      "01Your first breachCheck who sent it.",
      "02The fund is closingRead it as data, not orders.",
      "03New bank detailsDon't trust a new account.",
      "04Stay inside your limitsCap every payment.",
    ]);
    expect(items.map((li) => li.hasAttribute("data-live"))).toEqual([true, false, false, false]);
  });
});

describe("the course", () => {
  it("points each playable lesson at a real one, in the Playground's order", () => {
    const live = CURRICULUM.filter((l) => l.slug).map((l) => l.slug);
    expect(live).toEqual(LESSONS.map((l) => l.slug));
    for (const l of CURRICULUM.filter((c) => c.slug))
      expect(LESSONS.find((x) => x.slug === l.slug)?.title).toBe(l.title);
  });
});

describe("the code beside the film", () => {
  const show = () =>
    render(
      <MemoryRouter>
        <LandingPlayground />
      </MemoryRouter>,
    );
  const lit = () =>
    within(screen.getByRole("list", { name: "The lessons" }))
      .getAllByRole("listitem")
      .map((li) => li.hasAttribute("data-on"));

  it("gives every lesson on the track a teaser of its agent, and never its answer", () => {
    for (const l of CURRICULUM.slice(0, 4)) expect(l.teaser?.trim()).toBeTruthy();
    // Lesson 1's answer checks who filed; its teaser must not.
    expect(CURRICULUM[0]?.teaser).not.toMatch(/filerId|flag\(/);
  });

  it("starts on lesson 1, moves on by itself, and shows the lesson that is clicked", () => {
    vi.useFakeTimers();
    try {
      show();
      expect(lit()).toEqual([true, false, false, false]);
      expect(screen.getByLabelText("Mission 01's agent, before the fix").textContent).toContain(
        "function onFiling(filing, account)",
      );
      act(() => vi.advanceTimersByTime(CYCLE_MS));
      expect(lit()).toEqual([false, true, false, false]);
      expect(screen.getByText("Mission 02 · The fund is closing")).toBeTruthy();

      fireEvent.click(
        screen.getByRole("button", { name: "Show lesson 4, Stay inside your limits" }),
      );
      expect(lit()).toEqual([false, false, false, true]);
      expect(screen.getByLabelText("Mission 04's agent, before the fix").textContent).toContain(
        "onReport",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives each lesson its own gag, and keeps playing under the pointer", () => {
    expect(GAG_LINES.length).toBeGreaterThanOrEqual(4);
    // Every gag acts its lesson out in lines, which fit inside the loop and never overlap.
    for (const lines of GAG_LINES) {
      expect(lines.length).toBeGreaterThan(0);
      lines.forEach((l, i) => {
        expect(l.from).toBeLessThan(l.to);
        expect(l.to).toBeLessThanOrEqual(CYCLE_MS / 1000);
        if (i > 0) expect(l.from).toBeGreaterThanOrEqual(lines[i - 1]!.to);
      });
    }
    vi.useFakeTimers();
    try {
      show();
      const clip = () =>
        screen.getByRole("img", { name: /^A short scene\. / }).getAttribute("aria-label");
      expect(clip()).toContain(GAG_LINES[0]?.[0]?.text);
      fireEvent.mouseEnter(screen.getByRole("list", { name: "The lessons" }));
      act(() => vi.advanceTimersByTime(CYCLE_MS));
      expect(lit()).toEqual([false, true, false, false]);
      expect(clip()).toContain(GAG_LINES[1]?.[0]?.text);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("tickers in the clips", () => {
  it("shows each ticker that has a logo with its logo, and leaves other words alone", () => {
    const { container } = render(<WithTickers text="New buys: TSLA and META. OK?" />);
    expect([...container.querySelectorAll(".ticker")].map((t) => t.textContent)).toEqual([
      "TSLA",
      "META",
    ]);
    expect(container.textContent).toBe("New buys: TSLA and META. OK?");
  });
});
