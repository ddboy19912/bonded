import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fetchAgent } from "@bondedhq/solana";
import {
  type Attestation,
  bondedRegistryAbi,
  EVM_CHAINS,
  type EvmChainKey,
  MODEL_FAMILY_CODE,
  type ModelFamily,
  parseEvmDeployment,
} from "@bondedhq/shared";
import { Connection } from "@solana/web3.js";
import { createPublicClient, defineChain, http } from "viem";

export type ScoreChain = EvmChainKey | "solanaDevnet";

export interface AgentLink {
  home: { chain: EvmChainKey; agentId: string };
  /** The agent's id on each other chain, once registered there. */
  links: Partial<Record<ScoreChain, string>>;
}

export const AGENT_LINKS_FILE = fileURLToPath(
  new URL("../../../config/agent-links.json", import.meta.url),
);
const DEPLOYMENTS = fileURLToPath(new URL("../../../contracts/evm/deployments/", import.meta.url));

export function readLinks(path = AGENT_LINKS_FILE): AgentLink[] {
  return JSON.parse(readFileSync(path, "utf8")) as AgentLink[];
}

const FAMILY_BY_CODE = Object.fromEntries(
  Object.entries(MODEL_FAMILY_CODE).map(([name, code]) => [code, name]),
) as Record<number, ModelFamily>;

function evm(chain: EvmChainKey) {
  const config = EVM_CHAINS[chain];
  const deployment = parseEvmDeployment(
    readFileSync(`${DEPLOYMENTS}${config.chainId}.json`, "utf8"),
    config.chainId,
  );
  const viemChain = defineChain({
    id: config.chainId,
    name: config.name,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [config.rpcUrl] } },
  });
  return {
    registry: deployment.registry,
    read: createPublicClient({ chain: viemChain, transport: http(config.rpcUrl) }),
  };
}

/** The agent's current score on an EVM chain, or null if it has none. */
export async function readEvmScore(
  chain: EvmChainKey,
  agentId: string,
): Promise<Attestation | null> {
  const { read, registry } = evm(chain);
  const s = await read.readContract({
    address: registry,
    abi: bondedRegistryAbi,
    functionName: "scoreOf",
    args: [BigInt(agentId)],
  });
  if (s.issuedAt === 0n) return null;
  return {
    agentId: s.agentId.toString(),
    score: s.score,
    securityScore: s.securityScore,
    expectedLossBps: s.expectedLossBps,
    reportHash: s.reportHash,
    mandateHash: s.mandateHash,
    codeHash: s.codeHash,
    teeMeasurement: s.teeMeasurement,
    modelFamily: FAMILY_BY_CODE[s.modelFamily] ?? "other",
    issuedAt: Number(s.issuedAt),
    expiresAt: Number(s.expiresAt),
  };
}

export async function readSolanaScore(rpcUrl: string, agentId: string) {
  const agent = await fetchAgent(new Connection(rpcUrl, "confirmed"), BigInt(agentId));
  return agent?.score ?? null;
}
