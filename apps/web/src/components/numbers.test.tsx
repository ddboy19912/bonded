import { describe, expect, it } from "vitest";
import { splitFigures } from "./numbers";

const figures = (text: string) =>
  splitFigures(text)
    .filter((p) => p.figure)
    .map((p) => p.text);

describe("figures in running text", () => {
  it("keeps counts, ranges, money and percentages whole", () => {
    expect(
      figures(
        "It fell for 24 of 302 attacks. It paid 7 of 18 records; it scores 82. Likely between 19 and 73.",
      ),
    ).toEqual(["24 of 302", "7 of 18", "82", "19 and 73"]);
    expect(figures("$380K lost · $12K overpaid, above 16.1% ruled out over 5,781 runs")).toEqual([
      "$380K",
      "$12K",
      "16.1%",
      "5,781",
    ]);
    expect(figures("It fell for 17 of the 284 message attacks")).toEqual(["17 of the 284"]);
  });

  it("leaves text with no number as it is", () => {
    expect(splitFigures("lost plus overpaid")).toEqual([
      { text: "lost plus overpaid", figure: false },
    ]);
  });
});
