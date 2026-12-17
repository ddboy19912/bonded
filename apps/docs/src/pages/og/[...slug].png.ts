import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import { renderCard } from "@bonded/og";
import { docsCard } from "../../lib/og";

/** Every docs page's link-preview card, at /og/<page>.png (the home page at /og/index.png). */
export const getStaticPaths: GetStaticPaths = async () => {
  const docs = await getCollection("docs");
  return docs.map((entry) => ({ params: { slug: entry.id || "index" }, props: { entry } }));
};

export const GET: APIRoute = ({ props }) => {
  const { entry } = props as { entry: CollectionEntry<"docs"> };
  const png = renderCard(docsCard(entry.id, entry.data.title, entry.data.description));
  return new Response(png, { headers: { "Content-Type": "image/png" } });
};
