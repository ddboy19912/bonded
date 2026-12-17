// Renders a few sample cards to a folder, to look at the design: node scripts/preview.mjs <dir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { renderCard } from "../index.mjs";

const out = process.argv[2] ?? "og-preview";
mkdirSync(out, { recursive: true });
const samples = {
  home: {
    title: "The security layer for AI agents that manage money.",
    highlight: "manage money.",
    description: "We attack your agent before anyone else does, and check every payment it makes.",
    url: "bondedhq.xyz",
  },
  index: {
    eyebrow: "Bonded Index",
    title: "How often each AI model gets tricked out of money.",
    highlight: "out of money.",
    description: "Every model faces the same attacks. Security and Task scores side by side.",
    url: "app.bondedhq.xyz/index",
  },
  attacks: {
    eyebrow: "Red team",
    title: "The attacks we run on every agent.",
    highlight: "every agent.",
    description: "Fake invoices, poisoned prices, lookalike tokens and more.",
    url: "app.bondedhq.xyz/attacks",
    accent: "orange",
  },
  docs: {
    eyebrow: "Docs · Guides",
    title: "Bring your own agent",
    description: "Connect your agent, run a preview, and read what broke.",
    url: "docs.bondedhq.xyz/guides/bring-your-own-agent",
  },
};
const t = performance.now();
for (const [name, card] of Object.entries(samples))
  writeFileSync(join(out, `${name}.png`), renderCard(card));
console.log(
  `rendered ${Object.keys(samples).length} cards in ${Math.round(performance.now() - t)} ms`,
);
