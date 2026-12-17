import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { llmsFullTxt } from "../lib/llms";
import { pageMarkdown } from "../lib/markdown";

/** /llms-full.txt: every docs page as Markdown, in one file. */
export const GET: APIRoute = async () =>
  new Response(llmsFullTxt(await getCollection("docs"), pageMarkdown), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
