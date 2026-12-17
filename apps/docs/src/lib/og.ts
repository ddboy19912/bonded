/**
 * Each docs page's link-preview card (drawn by packages/og at build time, served at
 * /og/<page>.png) and the words on it.
 */
const SECTIONS: Record<string, string> = {
  overview: "Overview",
  concepts: "Concepts",
  guides: "Guides",
  sentinel: "Sentinel",
  security: "Security",
  reference: "Reference",
};

export const sectionOrder = Object.keys(SECTIONS);

/** The home page: Starlight's route gives it an empty id, the content collection "index". */
export const homeId = (id: string) => (id === "index" ? "" : id);

/** The section a page sits in, from the first part of its id ("guides/payment-gate"). */
export function sectionOf(raw: string): string {
  const id = homeId(raw);
  const first = id.split("/")[0] ?? "";
  if (!id || !first) return "";
  return SECTIONS[first] ?? first.charAt(0).toUpperCase() + first.slice(1).replace(/-/g, " ");
}

/** The card's path on the docs site; the home page (empty id) is /og/index.png. */
export const ogImagePath = (id: string) => `/og/${homeId(id) || "index"}.png`;

/** The card for a page. */
export function docsCard(raw: string, title: string, description?: string) {
  const id = homeId(raw);
  const section = sectionOf(id);
  return {
    eyebrow: section ? `Docs · ${section}` : "Docs",
    title: id ? title : "Bonded docs",
    description,
    url: `docs.bondedhq.xyz${id ? `/${id}` : ""}`,
  };
}
