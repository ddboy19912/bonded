import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { llmsTxt } from "../lib/llms";

/** /llms.txt: a map of the docs for AI assistants (llmstxt.org). */
export const GET: APIRoute = async () =>
  new Response(llmsTxt(await getCollection("docs")), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
