import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  HEIGHT,
  WIDTH,
  balancedWrap,
  cardSvg,
  escapeXml,
  renderCard,
  textWidth,
  titleWords,
  wrap,
} from "../index.mjs";

const byLength = (t) => t.length * 10;
const words = (s) => s.split(" ").map((text) => ({ text, accent: false }));
const joined = (lines) => lines.map((l) => l.map((w) => w.text).join(" "));

test("titleWords marks the highlighted end of the title", () => {
  const w = titleWords("The security layer for agents that manage money.", "manage money.");
  assert.deepEqual(
    w.filter((x) => x.accent).map((x) => x.text),
    ["manage", "money."],
  );
  assert.equal(w.filter((x) => !x.accent).length, 6);
  assert.ok(titleWords("No highlight here").every((x) => !x.accent));
});

test("wrap keeps each line within the width, and gives a too-long word its own line", () => {
  assert.deepEqual(joined(wrap(words("aaaa bbbb cccc"), 95, byLength)), ["aaaa bbbb", "cccc"]);
  assert.deepEqual(joined(wrap(words("aaaaaaaaaaaaaaa b"), 50, byLength)), [
    "aaaaaaaaaaaaaaa",
    "b",
  ]);
});

test("balancedWrap evens the lines out without adding one", () => {
  const w = words("one two three four five six seven");
  assert.deepEqual(joined(wrap(w, 300, byLength)), ["one two three four five six", "seven"]);
  const balanced = joined(balancedWrap(w, 300, byLength));
  assert.equal(balanced.length, 2);
  assert.ok(balanced[1].split(" ").length > 1, `last line was "${balanced[1]}"`);
});

test("textWidth measures the drawn text", () => {
  const short = textWidth("Bonded", { size: 40 });
  const long = textWidth("Bonded Bonded", { size: 40 });
  assert.ok(short > 60 && short < 200, `width ${short}`);
  assert.ok(long > short * 1.8);
});

test("escapeXml escapes markup in page titles", () => {
  assert.equal(escapeXml(`<a & "b">`), "&lt;a &amp; &quot;b&quot;&gt;");
  assert.ok(cardSvg({ title: "Fees & <limits>" }).includes("Fees"));
  assert.ok(!cardSvg({ title: "Fees & <limits>" }).includes("<limits>"));
});

test("renderCard draws a 1200x630 PNG", () => {
  const png = renderCard({
    eyebrow: "Docs · Guides",
    title: "A rather long page title that has to wrap over more than one line to fit",
    description:
      "And a description long enough that it needs to be cut short with an ellipsis at the end of its second line, because it keeps going.",
    url: "docs.bondedhq.xyz/guides/a-page/",
  });
  assert.equal(Buffer.from(png.subarray(1, 4)).toString(), "PNG");
  const view = new DataView(png.buffer, png.byteOffset);
  assert.equal(view.getUint32(16), WIDTH);
  assert.equal(view.getUint32(20), HEIGHT);
});

test("very long titles and unbroken words stay within the card", () => {
  const svg = cardSvg({
    title: "W".repeat(100) + " long title".repeat(35),
    description: "W".repeat(150),
  });
  const lines = [...svg.matchAll(/<text [^>]*font-weight="300"[^>]*>(.*?)<\/text>/g)];
  assert.equal(lines.length, 3);
  assert.match(lines[2][1], /…/);
  assert.doesNotMatch(svg, /W{60}/);
  assert.doesNotMatch(svg, /font-size="44"/);
});
