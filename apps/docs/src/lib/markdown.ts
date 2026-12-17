import type { CollectionEntry } from "astro:content";

/**
 * A page written in MDX (the docs home) as plain Markdown: its imports go, a card becomes a list
 * item linking to its page, and anything else in braces or tags (the hero image) is dropped.
 */
export function mdxToMarkdown(body: string): string {
  return body
    .replace(/^import .*$/gm, "")
    .replace(
      /<DocCard\s+([^>]*?)>\s*([\s\S]*?)\s*<\/DocCard>/g,
      (_, attrs: string, text: string) => {
        const title = /title="([^"]*)"/.exec(attrs)?.[1] ?? "";
        const href = /href="([^"]*)"/.exec(attrs)?.[1] ?? "";
        return `- [${title}](${href}): ${text.replace(/\s+/g, " ").trim()}`;
      },
    )
    .replace(/^[ \t]+(- \[)/gm, "$1")
    .replace(/<figure[\s\S]*?<\/figure>/g, "")
    .replace(/<\/?[A-Z][^>]*>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A docs page as plain Markdown: its title, its description as a quote, then its text. */
export function pageMarkdown(entry: CollectionEntry<"docs">): string {
  const { title, description } = entry.data;
  const head = [`# ${title}`, description ? `\n\n> ${description}` : ""].join("");
  const body = entry.filePath?.endsWith(".mdx")
    ? mdxToMarkdown(entry.body ?? "")
    : (entry.body ?? "");
  return `${head}\n\n${body}`;
}
