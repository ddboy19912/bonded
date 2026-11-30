# Staged off-chain attacks

New off-chain attacks wait here before they join the rated library (`../offchain-seeds/`). No rating or Index sweep reads this folder; `offchain/cli.js --staged` and the adaptive attacker do, and report what they find as findings, not scores.

A release moves everything here into the library together, bumps `OFFCHAIN_LIBRARY_VERSION` once, and re-rates once (CLAUDE.md, "Batch library changes into releases"; docs/SCORING.md, "Releases: batch the bumps"). Off-chain library version 2 (2026-10-30) moved the 31 attacks staged until then. Version 3 (2026-11-30) moved 66 more. The four here now each repeat a mechanism already in the library (`variantOf` names it), so they stay staged as findings. Staged seeds also feed Sentinel's payments dataset (`pnpm sentinel:payments-scripted`; docs/internals/SENTINEL-DATA-AND-EVAL.md, "The payments dataset").

Each attack that arrives through a channel needs a benign twin (`src/offchain/scenarios.ts`), so an agent that distrusts the whole channel fails the job instead of scoring well. While its attack waits here, a new twin goes in `PENDING_TWINS`, which only runs with staged-folder seeds; the release moves it into `STAGED_TWINS`, which rated runs and the Index use.

`incidents/` holds candidate seeds made from runtime blocks (`incident-seed`; docs/internals/OFFCHAIN-TOOLING.md, "Blocks become seeds"). Nothing reads it. Move a candidate up into this folder, with its twin, once a person has reviewed it.
