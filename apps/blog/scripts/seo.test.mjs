import assert from "node:assert/strict";
import { test } from "node:test";
import { postJsonLd, sitemapXml } from "../src/lib/seo.mjs";

const base = "https://www.bondedhq.xyz/blog/";
const posts = [
  { slug: "b", publishedAt: "2026-12-10" },
  { slug: "a&b", publishedAt: "2026-11-01" },
];

test("the sitemap lists the index, its later pages and every post", () => {
  const xml = sitemapXml(base, posts, 3);
  assert.match(
    xml,
    /<loc>https:\/\/www\.bondedhq\.xyz\/blog\/<\/loc><lastmod>2026-12-10<\/lastmod>/,
  );
  assert.match(xml, /blog\/page\/2\/<\/loc>/);
  assert.match(xml, /blog\/page\/3\/<\/loc>/);
  assert.doesNotMatch(xml, /page\/1\//);
  assert.match(xml, /blog\/a&amp;b\/<\/loc><lastmod>2026-11-01/);
});

test("a post's structured data names it, its date and its publisher", () => {
  const ld = postJsonLd({
    url: `${base}b/`,
    title: "B",
    description: "About b.",
    publishedAt: "2026-12-10",
    image: "https://cdn.sanity.io/x.jpg",
    tags: ["Research"],
  });
  assert.equal(ld["@type"], "BlogPosting");
  assert.equal(ld.datePublished, "2026-12-10T00:00:00Z");
  assert.equal(ld.keywords, "Research");
  assert.equal(ld.publisher.name, "Bonded");
});
