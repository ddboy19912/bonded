# Verify published ratings

This folder retains the published scenario paths so benchmark fingerprints and historical citations remain stable. Its workspace name is `@bonded/verification`. It contains read-only registry clients, scoring functions and test fixtures. The hosted evaluator runs separately.

From the root after installing dependencies, run `pnpm verify:benchmarks` to check the library versions and scoring examples. The tests verify the content of the published YAML against recorded fingerprints. They cannot reproduce a hosted model run or evaluate unpublished cases.

Run `pnpm scores read --agent 2` to query the configured testnet registries. This requires network access and no signing key. [Agent links](../../config/agent-links.json) map IDs across chains. A missing score produces a nonzero exit status.

- [Check an attestation](src/attestation.ts) against an independently trusted signer list. Also check the expected chain, registry, agent, report hash and expiry for your use case.
- [Inspect vault breaches](src/judge.ts) and [compute observed losses](src/dollars-at-risk.ts).
- [Compute Task scores](src/task-score.ts) and [inspect the scoring rules](../../docs/SCORING.md).
- [Check benchmark versions](test/library-version.test.ts) and [inspect published results](../../config).
