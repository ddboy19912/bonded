import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import { pageMarkdown } from "../lib/markdown";

/**
 * Every docs page as plain Markdown at its own address plus ".md" (the home page at /index.md):
 * what "View as Markdown" opens and what the "Open in ChatGPT / Claude" links hand to the model.
 */
export const getStaticPaths: GetStaticPaths = async () => {
  const docs = await getCollection("docs");
  return docs.map((entry) => ({ params: { slug: entry.id }, props: { entry } }));
};

export const GET: APIRoute = ({ props }) => {
  const { entry } = props as { entry: CollectionEntry<"docs"> };
  return new Response(pageMarkdown(entry), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
};
