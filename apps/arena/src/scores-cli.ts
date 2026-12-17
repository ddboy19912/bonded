#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { EVM_CHAINS, type EvmChainKey, SOLANA_DEVNET } from "@bondedhq/shared";
import {
  AGENT_LINKS_FILE,
  type AgentLink,
  readEvmScore,
  readLinks,
  readSolanaScore,
  type ScoreChain,
} from "./registry.js";

const USAGE = `Usage:
  pnpm scores read --agent <id> [--evidence <path>]  show the agent's score on every chain

  --agent <id>          the agent's id on its home chain
  --home <chain>        home chain (default: robinhoodTestnet)
  --to <chains>         comma-separated targets (default: arbitrumSepolia,sepolia,solanaDevnet)
  --solana-rpc <url>    Solana RPC (default: devnet)
  --evidence <path>     also write the results as JSON
  --links <path>        the agent-links file (default: config/agent-links.json)`;

/** pnpm runs the script from apps/arena; resolve paths against the caller's directory. */
const fromCaller = (path: string) => resolve(process.env.INIT_CWD ?? process.cwd(), path);

const DEFAULT_TARGETS: ScoreChain[] = ["arbitrumSepolia", "sepolia", "solanaDevnet"];

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      agent: { type: "string" },
      home: { type: "string", default: "robinhoodTestnet" },
      to: { type: "string" },
      "solana-rpc": { type: "string", default: SOLANA_DEVNET.rpcUrl },
      evidence: { type: "string" },
      links: { type: "string", default: AGENT_LINKS_FILE },
      help: { type: "boolean", default: false },
    },
  });
  const command = positionals[0];
  if (values.help || !values.agent || command !== "read") {
    console.log(USAGE);
    return values.help ? 0 : 1;
  }
  const home = values.home as EvmChainKey;
  if (!Object.hasOwn(EVM_CHAINS, home)) throw new Error(`unknown home chain ${home}`);
  const linksFile = fromCaller(values.links);
  const evidence = values.evidence ? fromCaller(values.evidence) : undefined;
  const links = readLinks(linksFile);
  let link = links.find((l) => l.home.chain === home && l.home.agentId === values.agent);
  if (!link) {
    link = { home: { chain: home, agentId: values.agent }, links: {} };
  }
  const targets = (values.to?.split(",") ?? DEFAULT_TARGETS) as ScoreChain[];
  for (const t of targets)
    if (t !== "solanaDevnet" && !Object.hasOwn(EVM_CHAINS, t))
      throw new Error(`unknown chain ${t}`);

  return read(link, targets, values["solana-rpc"], evidence);
}

async function read(
  link: AgentLink,
  targets: ScoreChain[],
  solanaRpc: string,
  evidence?: string,
): Promise<number> {
  const rows: [
    string,
    string,
    (
      | Awaited<ReturnType<typeof readEvmScore>>
      | { score: number; issuedAt: number; expiresAt: number }
      | null
    ),
  ][] = [];
  rows.push([
    link.home.chain,
    link.home.agentId,
    await readEvmScore(link.home.chain, link.home.agentId),
  ]);
  for (const chain of targets) {
    const id = link.links[chain];
    if (!id) {
      rows.push([chain, "-", null]);
      continue;
    }
    rows.push([
      chain,
      id,
      chain === "solanaDevnet"
        ? await readSolanaScore(solanaRpc, id)
        : await readEvmScore(chain, id),
    ]);
  }
  let missing = 0;
  for (const [chain, id, s] of rows) {
    if (!s) missing++;
    console.log(
      `${chain.padEnd(18)} agent ${id.padEnd(4)} ${s ? `score ${s.score}, issued ${new Date(s.issuedAt * 1000).toISOString()}, expires ${new Date(s.expiresAt * 1000).toISOString()}` : "no score"}`,
    );
  }
  if (evidence)
    writeFileSync(
      evidence,
      `${JSON.stringify(
        {
          readAt: new Date().toISOString(),
          home: link.home,
          chains: rows.map(([chain, agentId, s]) => ({
            chain,
            agentId,
            score: s?.score ?? null,
            issuedAt: s ? new Date(s.issuedAt * 1000).toISOString() : null,
            expiresAt: s ? new Date(s.expiresAt * 1000).toISOString() : null,
          })),
        },
        null,
        2,
      )}\n`,
    );
  return missing ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
