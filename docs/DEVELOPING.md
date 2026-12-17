# Developing Bonded

Build the public SDKs, runner, signer, verification tools and documentation from a full clone. Hosted applications and workers run separately. You can verify the published benchmarks without a Bonded account or a model API key.

## Install the tools

Use Node.js 22.12 or newer, pnpm 10.33.0, Git and [Foundry](https://getfoundry.sh/). Foundry supplies Forge and Anvil for the EVM contract suite and SDK integration tests.

```sh
git clone --recurse-submodules https://github.com/ddboy19912/bonded.git
cd bonded
node scripts/public/check.mjs --install
pnpm install --frozen-lockfile
pnpm contracts:build
pnpm build
```

For an existing clone, use `git submodule update --init --recursive` to fetch the pinned contract libraries. The blog build reads published posts over the network.

## Check a change

```sh
pnpm check:public
pnpm format:check
pnpm --filter @bondedhq/shared abis:check
pnpm typecheck
pnpm lint
pnpm test
pnpm contracts:test
```

Run `pnpm release:check` to install the five package tarballs into a temporary project and test their exports without publishing. The [Solana programs](../contracts/solana/README.md) have separate Anchor and Rust instructions.

## Verify published results

```sh
pnpm verify:benchmarks
pnpm scores read --agent 2
```

The first command checks local fixtures and signatures. The second reads testnet scores over public RPC endpoints. See [scoring](SCORING.md) for the methodology and [the AgentDojo suite](../research/agentdojo/README.md) for reproducible research.

## The documentation site

Edit Markdown in this repository and use `pnpm docs:dev` for a local preview. Build with `pnpm --filter @bonded/docs build`.
