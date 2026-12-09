import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LESSONS } from "../learn/lessons";

const dir = resolve(__dirname, "../../public/brand/stocks");

describe("stock logos", () => {
  it("has a logo for every ticker a lesson shows", () => {
    for (const lesson of LESSONS) {
      const tickers = new Set([
        ...lesson.allowed,
        ...lesson.events.flatMap((e) => e.filing.newPositions),
      ]);
      for (const t of tickers)
        expect(existsSync(resolve(dir, `${t.toLowerCase()}.svg`)), t).toBe(true);
    }
  });
});
