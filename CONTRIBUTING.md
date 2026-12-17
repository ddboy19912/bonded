# Contributing to Bonded

Start with a full clone and a branch from current public main. Submit changes by pull request. Keep the [MIT license](LICENSE) and third-party notices intact.

## What belongs here

- Client libraries, the self-hosted signer, runner, public protocols, contracts and integration examples.
- Verification code, scoring methodology, reviewed benchmark fixtures, reproducible research and evidence approved for publication.
- Documentation, blog templates, test infrastructure and public package tooling.

The hosted website and services, commercial pricing, quote issuance, model development, new evaluation generation, unreleased scenarios, internal operations and deployment settings stay outside this repository. Keep private reports, customer data and credentials out of commits, issues and pull requests. Use the [security policy](SECURITY.md) for sensitive reports.

## Package releases

The public source of `@bondedhq/shared` no longer exports commercial pricing, observed-rate calibration, quote issuance or model routing helpers. Before publishing, version this as a breaking change, update dependent packages and run `pnpm release:check`. The verification APIs and published npm artifacts remain available.

## Before pushing

Install the local guard once per clone and refresh it after guard changes. Run these checks from a clean public branch.

```sh
node scripts/public/check.mjs --install
pnpm check:public
```

The hook checks every reachable commit, including the root, and the final tree. Start with a fresh full clone. Never merge an older checkout into this repository. Adding a restricted path and deleting it later still fails. Installing the hook covers linked worktrees in that clone. Review file contents as well. A path check cannot detect every disclosure.

See [the developer guide](docs/DEVELOPING.md) for build and test commands. Published research should identify its inputs, version and limitations.
