import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { type VersionLine, VersionLines } from "./index-charts";

afterEach(cleanup);

const line = (key: string, values: Record<number, number>): VersionLine => ({
  key,
  label: key,
  color: "#3c6bff",
  values,
});

describe("the library-version chart", () => {
  it("breaks a line at a version with no value, so nothing is drawn across it", () => {
    const { container } = render(
      <VersionLines lines={[line("gap", { 1: 90, 3: 40 })]} versions={[1, 2, 3]} />,
    );
    // Two dots, no line between them: v2 had no value.
    expect(container.querySelectorAll("circle")).toHaveLength(2);
    expect(container.querySelectorAll("polyline[stroke='#3c6bff'][stroke-width='2']")).toHaveLength(
      0,
    );
  });

  it("draws a line between neighbouring versions", () => {
    const { container } = render(
      <VersionLines lines={[line("run", { 1: 90, 2: 70, 3: 40 })]} versions={[1, 2, 3]} />,
    );
    expect(container.querySelectorAll("polyline[stroke='#3c6bff'][stroke-width='2']")).toHaveLength(
      1,
    );
  });

  it("lets each line be focused from the keyboard, which names its values", () => {
    render(<VersionLines lines={[line("Model A", { 2: 70, 3: 40 })]} versions={[1, 2, 3]} />);
    const series = screen.getByRole("img", { name: "Model A: v2 70, v3 40" });
    expect(series.getAttribute("tabindex")).toBe("0");
  });

  it("uses a key when the names can't fit, listing only the lines drawn", () => {
    const many = Array.from({ length: 20 }, (_, i) => line(`m${i}`, { 3: i * 5 }));
    render(<VersionLines lines={[...many, line("none", {})]} versions={[1, 2, 3]} height={300} />);
    const key = screen.getAllByRole("button").map((b) => b.textContent);
    expect(key).toHaveLength(20);
    expect(key.some((t) => t?.startsWith("none"))).toBe(false);
  });
});
