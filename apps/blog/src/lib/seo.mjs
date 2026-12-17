/** The blog's own link-preview card (src/pages/og.png.ts), used by the index pages. */
export const BLOG_CARD = {
  eyebrow: "Blog",
  title: "Notes from attacking AI agents that move money.",
  highlight: "move money.",
  description: "What we find when we test agents, and how to stop it happening for real.",
  url: "bondedhq.xyz/blog",
};

export const BLOG_DESCRIPTION =
  "Notes from Bonded on how AI agents that manage money get attacked, what we find when we test them, and how to stop it.";

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * The blog's sitemap: the index, its later pages and every post. `base` is the blog's absolute
 * address ending in "/"; `posts` have `slug` and `publishedAt` (YYYY-MM-DD).
 */
export function sitemapXml(base, posts, pageCount = 1) {
  const newest = posts
    .map((p) => p.publishedAt)
    .sort()
    .at(-1);
  const urls = [
    { loc: base, lastmod: newest },
    ...Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) => ({
      loc: `${base}page/${i + 2}/`,
    })),
    ...posts.map((p) => ({ loc: `${base}${p.slug}/`, lastmod: p.publishedAt })),
  ];
  const body = urls
    .map(
      (u) =>
        `  <url><loc>${escape(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** A post's structured data (schema.org BlogPosting). */
export function postJsonLd({ url, title, description, publishedAt, image, tags = [] }) {
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: title,
    description,
    url,
    mainEntityOfPage: url,
    datePublished: `${publishedAt}T00:00:00Z`,
    image,
    keywords: tags.join(", ") || undefined,
    author: { "@type": "Organization", name: "Bonded", url: "https://www.bondedhq.xyz/" },
    publisher: {
      "@type": "Organization",
      name: "Bonded",
      url: "https://www.bondedhq.xyz/",
      logo: { "@type": "ImageObject", url: "https://www.bondedhq.xyz/brand/icon-512.png" },
    },
  };
}
