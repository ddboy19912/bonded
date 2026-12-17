# Bonded blog

The blog at [bondedhq.xyz/blog](https://www.bondedhq.xyz/blog/). Build the public template with `pnpm --filter @bonded/blog build`. The blog reads published posts from Sanity and the hosted site serves the result.

## Checks before anything goes live

Every build checks each published post (`src/lib/checks.mjs`, tested in `scripts/checks.test.mjs`). If one fails, **the build stops and the site keeps its last good version**; the build log lists what to fix in Sanity. A post fails if:

- it's missing a title, slug, description, publish date, cover image, cover alt text or body;
- the slug isn't lowercase letters, numbers and hyphens, or the description is over 200 characters;
- it says Bonded covers trading or market losses (it pays for rule breaches only);
- it uses "§" (write "Section 20");
- it links to `bonded-nu.vercel.app` or `bondedhq.xyz` (use `https://www.bondedhq.xyz`).

## Wording rules for public claims

- Bonded pays for **rule breaches** (an action outside the agent's mandate), never for market or trading losses. Say "when your agent breaks its rules, the vault pays you back".
- Don't name other companies. Talk about the category ("sandboxed agent platforms").
- Every number links to its source: an Arena report, a claim, an evidence file or the README's results.
- Say when something is testnet only.

## Develop

`pnpm --filter @bonded/blog dev` previews it at http://localhost:4322/blog/ (the port the web app's dev server proxies /blog to) with the live posts. `pnpm --filter @bonded/blog test` runs the checks' tests.
