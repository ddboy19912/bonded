import assert from "node:assert/strict";
import { test } from "node:test";
import { llmsFullTxt, llmsTxt, markdownUrl } from "../src/lib/llms.ts";
import { docsCard, homeId, ogImagePath, sectionOf } from "../src/lib/og.ts";

test("each docs page's card names its section and address", () => {
  assert.deepEqual(docsCard("guides/payment-gate", "Payment gate", "Check payments."), {
    eyebrow: "Docs · Guides",
    title: "Payment gate",
    description: "Check payments.",
    url: "docs.bondedhq.xyz/guides/payment-gate",
  });
  assert.equal(sectionOf("security/disclosures/x"), "Security");
  assert.equal(sectionOf("new-folder/page"), "New folder");
});

test("the home page has one card whichever id it comes with", () => {
  for (const id of ["", "index"]) {
    assert.equal(homeId(id), "");
    assert.equal(ogImagePath(id), "/og/index.png");
    assert.equal(docsCard(id, "Bonded documentation").eyebrow, "Docs");
    assert.equal(docsCard(id, "Bonded documentation").title, "Bonded docs");
  }
  assert.equal(ogImagePath("guides/tee"), "/og/guides/tee.png");
});

test("both assistant files cover the same pages, including the docs home", () => {
  const pages = ["index", "overview/introduction", "security/disclosures/offchain"].map((id) => ({
    id,
    data: { title: id },
  }));
  const links = llmsTxt(pages);
  const full = llmsFullTxt(pages, (page) => page.data.title);
  for (const page of pages) {
    assert.ok(links.includes(`(${markdownUrl(page.id)})`));
    assert.ok(full.includes(`<!-- ${markdownUrl(page.id)} -->`));
  }
});
