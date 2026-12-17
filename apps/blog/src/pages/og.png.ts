import type { APIRoute } from "astro";
import { renderCard } from "@bonded/og";
import { BLOG_CARD } from "../lib/seo.mjs";

/** The blog's link-preview card, at /blog/og.png (posts use their own cover image). */
export const GET: APIRoute = () =>
  new Response(renderCard(BLOG_CARD), { headers: { "Content-Type": "image/png" } });
