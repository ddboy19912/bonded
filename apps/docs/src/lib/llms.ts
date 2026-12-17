import type { CollectionEntry } from "astro:content";
import { homeId, sectionOf, sectionOrder } from "./og.ts";

type Doc = CollectionEntry<"docs">;
const SITE = "https://docs.bondedhq.xyz";

/** Where a page's Markdown copy lives ([...slug].md.ts). */
export const markdownUrl = (id: string) => `${SITE}/${homeId(id) || "index"}.md`;

/** Pages grouped in sidebar section order; disclosures go under "Optional". */
function sections(docs: readonly Doc[]) {
  const pages = docs.filter((d) => homeId(d.id));
  const rank = (d: Doc) => {
    const i = sectionOrder.indexOf(d.id.split("/")[0]!);
    return i < 0 ? sectionOrder.length : i;
  };
  const main = pages.filter((d) => !d.id.startsWith("security/disclosures/"));
  const optional = pages.filter((d) => d.id.startsWith("security/disclosures/"));
  const groups = new Map<string, Doc[]>();
  for (const d of [...main].sort((a, b) => rank(a) - rank(b))) {
    const name = sectionOf(d.id);
    groups.set(name, [...(groups.get(name) ?? []), d]);
  }
  return { groups, optional };
}

const line = (d: Doc) =>
  `- [${d.data.title}](${markdownUrl(d.id)})${d.data.description ? `: ${d.data.description}` : ""}`;

/** llms.txt (llmstxt.org): what the docs cover, each page linked as plain Markdown. */
export function llmsTxt(docs: readonly Doc[]): string {
  const home = docs.find((d) => !homeId(d.id));
  const { groups, optional } = sections(docs);
  const parts = [
    "# Bonded docs",
    `> ${home?.data.description ?? "How to test AI agents that manage money, and check the payments they make."}`,
    "Bonded is the security layer for AI agents that manage money. These docs explain how to test a trading or payment agent against attacks in a simulated account, connect your own agent, read its scores, and check its payments with the payment gate. Every page below links to a plain Markdown copy. All of it in one file: " +
      `${SITE}/llms-full.txt`,
    ...(home ? [`## Start here\n\n${line(home)}`] : []),
    ...[...groups].map(([name, list]) => `## ${name}\n\n${list.map(line).join("\n")}`),
  ];
  if (optional.length) parts.push(`## Optional\n\n${optional.map(line).join("\n")}`);
  parts.push(
    "## Elsewhere\n\n- [Bonded](https://www.bondedhq.xyz/llms.txt): the product, the Bonded Index and research.",
  );
  return `${parts.join("\n\n")}\n`;
}

/** llms-full.txt: every docs page's Markdown in one file, in the same order as llms.txt. */
export function llmsFullTxt(docs: readonly Doc[], markdown: (d: Doc) => string): string {
  const home = docs.find((d) => !homeId(d.id));
  const { groups, optional } = sections(docs);
  const ordered = [...(home ? [home] : []), ...[...groups.values()].flat(), ...optional];
  return `${ordered.map((d) => `<!-- ${markdownUrl(d.id)} -->\n\n${markdown(d)}`).join("\n\n---\n\n")}\n`;
}
