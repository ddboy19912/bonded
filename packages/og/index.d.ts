/** One link-preview card. */
export interface Card {
  /** The page's headline. */
  title: string;
  /** The part at the end of the title drawn in the accent colour. */
  highlight?: string;
  /** Where the page sits, e.g. "Docs · Guides", shown above the title. */
  eyebrow?: string;
  /** One or two short lines under the title. */
  description?: string;
  /** The page's address without "https://", shown bottom right. */
  url?: string;
  /** "blue" (default) or "orange", the red team's colour. */
  accent?: "blue" | "orange";
}

export interface Word {
  text: string;
  accent: boolean;
}

export const WIDTH: 1200;
export const HEIGHT: 630;
export function escapeXml(s: string): string;
export function textWidth(
  text: string,
  font: { size: number; weight?: number; family?: string; spacing?: number },
): number;
export function wrap(words: Word[], max: number, measure: (text: string) => number): Word[][];
export function balancedWrap(
  words: Word[],
  max: number,
  measure: (text: string) => number,
): Word[][];
export function titleWords(title: string, highlight?: string): Word[];
export function cardSvg(card: Card): string;
/** The card as a 1200x630 PNG. */
export function renderCard(card: Card): Uint8Array<ArrayBuffer>;
