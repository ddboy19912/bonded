import { Fragment } from "react";

/**
 * A figure in running text: a number with its money sign, thousands commas, decimals and unit
 * (%, K, M), and a count like "24 of 302" or a range like "19 to 73" kept whole.
 */
const FIGURE =
  /\$?\d[\d,]*(?:\.\d+)?(?:%|K\b|M\b)?(?:\s+(?:of|to|and)\s+(?:the\s+)?\$?\d[\d,]*(?:\.\d+)?(?:%|K\b|M\b)?)?/g;

/** Splits text into plain runs and figures, in order. */
export function splitFigures(text: string): { text: string; figure: boolean }[] {
  const parts: { text: string; figure: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(FIGURE)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), figure: false });
    parts.push({ text: m[0], figure: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), figure: false });
  return parts;
}

/** Running text with its figures in bold white, so the numbers are easy to find and read. */
export function WithFigures({ text }: { text: string }) {
  return (
    <>
      {splitFigures(text).map((p, i) =>
        p.figure ? (
          <b key={i} className="font-medium text-ink">
            {p.text}
          </b>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}
