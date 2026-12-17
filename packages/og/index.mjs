// Bonded's link-preview cards (Open Graph and X images): one 1200x630 PNG per page, drawn the same
// way on the site (apps/web), the docs (apps/docs) and the blog (apps/blog). The look follows the
// landing page: near-black, a big light Geist headline with its last words in blue, and the cage's
// bars lifting behind it.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const here = dirname(fileURLToPath(import.meta.url));

export const WIDTH = 1200;
export const HEIGHT = 630;
const PAD = 80;

const COLORS = {
  bg: "#05070d",
  ink: "#f1f2f4",
  muted: "#9aa0ab",
  dim: "#6b7280",
  blue: "#5b84ff",
  orange: "#ff7a45",
};

/** The Geist and Geist Mono files resvg draws with (static TTFs, SIL Open Font License: fonts/OFL.txt). */
const FONT_FILES = ["Geist-Light.ttf", "Geist-Regular.ttf", "GeistMono-Regular.ttf"].map((f) =>
  join(here, "fonts", f),
);

const resvgOptions = () => ({
  font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: "Geist" },
});

let lockup;
/** The Bonded lockup (symbol and wordmark, for dark backgrounds) without its outer <svg>. */
function lockupInner() {
  lockup ??= readFileSync(join(here, "assets/lockup.svg"), "utf8")
    .replace(/^[\s\S]*?<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replace(/<title>[\s\S]*?<\/title>/, "");
  return lockup;
}

export const escapeXml = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const widthCache = new Map();
/** How wide `text` draws, in pixels, measured by resvg itself so wrapping matches the render. */
export function textWidth(text, { size, weight = 400, family = "Geist", spacing = 0 }) {
  const key = `${family}|${weight}|${size}|${spacing}|${text}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="400"><text x="0" y="200" font-family="${family}" font-weight="${weight}" font-size="${size}" letter-spacing="${spacing}">${escapeXml(text)}</text></svg>`;
  const box = new Resvg(svg, resvgOptions()).getBBox();
  const width = box ? box.x + box.width : 0;
  widthCache.set(key, width);
  return width;
}

/**
 * Splits words into lines no wider than `max`. Words are `{ text, accent }`; a word wider than a
 * whole line gets a line of its own.
 */
export function wrap(words, max, measure) {
  const lines = [];
  let line = [];
  for (const word of words) {
    const next = [...line, word];
    if (line.length && measure(next.map((w) => w.text).join(" ")) > max) {
      lines.push(line);
      line = [word];
    } else line = next;
  }
  if (line.length) lines.push(line);
  return lines;
}

/** The title's words, with the ones in `highlight` (a part of the title) marked for the accent. */
export function titleWords(title, highlight) {
  const at = highlight ? title.lastIndexOf(highlight) : -1;
  const plain = at < 0 ? title : title.slice(0, at);
  const lit = at < 0 ? "" : title.slice(at);
  const split = (s, accent) =>
    s
      .split(/\s+/)
      .filter(Boolean)
      .map((text) => ({ text, accent }));
  return [...split(plain, false), ...split(lit, true)];
}

/**
 * Like `wrap`, but with the lines evened out: the narrowest width that still needs no more lines,
 * so a block never ends on one stray word.
 */
export function balancedWrap(words, max, measure) {
  const lines = wrap(words, max, measure);
  if (lines.length < 2) return lines;
  let lo = max / lines.length;
  let hi = max;
  while (hi - lo > 4) {
    const mid = (lo + hi) / 2;
    if (wrap(words, mid, measure).length > lines.length) lo = mid;
    else hi = mid;
  }
  return wrap(words, hi, measure);
}

/** Trims a line to fit, ending it with an ellipsis. */
function clip(text, max, measure) {
  if (measure(text) <= max) return text;
  const chars = Array.from(text);
  let lo = 0;
  let hi = chars.length;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (measure(`${chars.slice(0, mid).join("")}…`) <= max) lo = mid;
    else hi = mid;
  }
  return `${chars.slice(0, lo).join("").trimEnd()}…`;
}

/**
 * The landing page's cage, lifted: its bars hang from the top edge, the middle ones raised
 * furthest, clear of the headline.
 */
function bars(accent) {
  const count = 27;
  const step = (WIDTH - PAD * 2) / (count - 1);
  const mid = (count - 1) / 2;
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = Math.round(PAD + i * step);
    const lifted = 1 - Math.abs(i - mid) / mid;
    const bottom = Math.round(148 - lifted ** 1.4 * 96);
    out.push(
      `<rect x="${x - 1}" y="0" width="2" height="${bottom}" fill="url(#bar)"/>`,
      `<rect x="${x - 2}" y="${bottom}" width="4" height="4" fill="${accent}" opacity="${(0.4 + lifted * 0.5).toFixed(2)}"/>`,
    );
  }
  return out.join("");
}

/**
 * The card as SVG.
 * - `title`: the page's headline; `highlight`, the part of it (at its end) drawn in the accent.
 * - `eyebrow`: where the page sits, e.g. "Docs · Guides", above the title in the accent.
 * - `description`: one or two short lines under the title.
 * - `url`: shown bottom right, without "https://".
 * - `accent`: "blue" (default) or "orange" (the red team's colour, for attack pages).
 */
export function cardSvg({ title, highlight, eyebrow, description, url, accent = "blue" }) {
  const accentColor = accent === "orange" ? COLORS.orange : COLORS.blue;
  const words = titleWords(title, highlight);

  // The biggest title size that fits in three lines (two when there is a lot under it).
  const titleMax = WIDTH - PAD * 2;
  let size = 80;
  let lines;
  for (; ; size -= 4) {
    const spacing = -size * 0.03;
    const measure = (t) => textWidth(t, { size, weight: 300, spacing });
    lines = balancedWrap(words, titleMax, measure);
    const fits =
      lines.length <= (size > 64 ? 2 : 3) && words.every((w) => measure(w.text) <= titleMax);
    if (fits) break;
    if (size === 48) {
      // Bound even a long unbroken name or a headline that still needs a fourth line.
      lines = lines.slice(0, 3).map((line, i) => {
        const suffix = i === 2 && lines.length > 3 ? "…" : "";
        const text = line.map((word) => word.text).join(" ") + suffix;
        const clipped = clip(text, titleMax, measure);
        return !suffix && clipped === text ? line : [{ text: clipped, accent: line[0].accent }];
      });
      break;
    }
  }
  const spacing = -size * 0.03;
  const lineHeight = Math.round(size * 1.04);

  const descSize = 26;
  const descMax = 900;
  const descMeasure = (t) => textWidth(t, { size: descSize, weight: 400 });
  let descLines = description
    ? balancedWrap(titleWords(description), descMax, descMeasure).map((l) =>
        l.map((w) => w.text).join(" "),
      )
    : [];
  if (descLines.length > 2) descLines = [descLines[0], descLines.slice(1).join(" ")];
  descLines = descLines.map((line) => clip(line, descMax, descMeasure));
  const descLineHeight = 36;

  // Stack from the bottom: the footer (lockup and address), the description, the title, the eyebrow.
  const footerY = HEIGHT - 62;
  const descLast = footerY - 78;
  const descFirst = descLast - (descLines.length - 1) * descLineHeight;
  const titleLast = descLines.length ? descFirst - 64 : footerY - 96;
  const titleFirst = titleLast - (lines.length - 1) * lineHeight;
  const eyebrowY = titleFirst - Math.round(size * 0.72) - 34;

  const titleSvg = lines
    .map((line, i) => {
      const spans = line
        .map(
          (w, j) =>
            `<tspan fill="${w.accent ? accentColor : COLORS.ink}">${j ? " " : ""}${escapeXml(w.text)}</tspan>`,
        )
        .join("");
      return `<text x="${PAD - 4}" y="${titleFirst + i * lineHeight}" font-family="Geist" font-weight="300" font-size="${size}" letter-spacing="${spacing.toFixed(2)}">${spans}</text>`;
    })
    .join("");

  const descSvg = descLines
    .map(
      (l, i) =>
        `<text x="${PAD}" y="${descFirst + i * descLineHeight}" font-family="Geist" font-weight="400" font-size="${descSize}" fill="${COLORS.muted}">${escapeXml(l)}</text>`,
    )
    .join("");

  const eyebrowSvg = eyebrow
    ? `<text x="${PAD}" y="${eyebrowY}" font-family="Geist Mono" font-size="21" fill="${accentColor}">${escapeXml(eyebrow)}</text>`
    : "";

  const lockupHeight = 30;
  const scale = lockupHeight / 220;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
<defs>
  <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity="0.16"/>
  </linearGradient>
</defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.bg}"/>
${bars(accentColor)}
${eyebrowSvg}
${titleSvg}
${descSvg}
<rect x="${PAD}" y="${footerY - 46}" width="${WIDTH - PAD * 2}" height="1" fill="#ffffff" opacity="0.08"/>
<g transform="translate(${PAD} ${footerY - 24}) scale(${scale})">${lockupInner()}</g>
<text x="${WIDTH - PAD}" y="${footerY}" text-anchor="end" font-family="Geist Mono" font-size="20" fill="${COLORS.dim}">${escapeXml(clip(url ?? "bondedhq.xyz", 720, (t) => textWidth(t, { size: 20, family: "Geist Mono" })))}</text>
</svg>`;
}

/** The card as a PNG (1200x630). */
export function renderCard(card) {
  return new Resvg(cardSvg(card), resvgOptions()).render().asPng();
}
