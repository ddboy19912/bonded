import type { APIRoute } from "astro";
import { paginate } from "../lib/paginate.mjs";
import { indexPosts } from "../lib/sanity";
import { sitemapXml } from "../lib/seo.mjs";

/** /blog/sitemap.xml, listed in the public site's sitemap index. */
export const GET: APIRoute = async ({ site }) => {
  const posts = await indexPosts();
  const base = new URL(import.meta.env.BASE_URL, site).href;
  return new Response(sitemapXml(base, posts, paginate(posts).length), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
