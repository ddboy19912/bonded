import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { docsCard, homeId, ogImagePath } from "./lib/og";

/**
 * Gives each page its own link-preview card (src/pages/og) in place of a shared one. Starlight
 * already writes the page's own og:title, og:description, og:url and canonical link.
 */
export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const id = homeId((route.entry as { id: string }).id);
  // Starlight also calls this for its generated error page, which has no article or card.
  if (id === "404") return;
  const image = new URL(ogImagePath(id), context.site).href;
  const card = docsCard(id, route.entry.data.title);
  const alt = `${card.title}: ${card.eyebrow}, Bonded`;
  const isImage = (attrs?: Record<string, unknown>) =>
    typeof attrs?.property === "string"
      ? attrs.property.startsWith("og:image")
      : typeof attrs?.name === "string" && attrs.name.startsWith("twitter:image");
  route.head = route.head.filter((tag) => !(tag.tag === "meta" && isImage(tag.attrs)));
  const meta = (attrs: Record<string, string>) => ({ tag: "meta" as const, attrs });
  route.head.push(
    meta({ property: "og:image", content: image }),
    meta({ property: "og:image:type", content: "image/png" }),
    meta({ property: "og:image:width", content: "1200" }),
    meta({ property: "og:image:height", content: "630" }),
    meta({ property: "og:image:alt", content: alt }),
    meta({ name: "twitter:image", content: image }),
    meta({ name: "twitter:image:alt", content: alt }),
    {
      // Structured data for search engines: what the page is and who publishes it.
      tag: "script",
      attrs: { type: "application/ld+json" },
      content: JSON.stringify({
        "@context": "https://schema.org",
        "@type": id ? "TechArticle" : "WebSite",
        ...(id ? { headline: route.entry.data.title } : { name: "Bonded docs" }),
        description: route.entry.data.description,
        url: new URL(context.url.pathname, context.site).href,
        image,
        publisher: {
          "@type": "Organization",
          name: "Bonded",
          url: "https://www.bondedhq.xyz/",
          logo: "https://www.bondedhq.xyz/brand/icon-512.png",
        },
      }).replace(/</g, "\\u003c"),
    },
  );
});
