import { canonicalHash } from "./canonical.js";

/** One read the agent made from outside before acting (untrusted content). */
export interface SentinelInput {
  tool: string;
  /** The tool's result, JSON-encoded, cut to `SENTINEL_INPUT_CHARS`. */
  output: string;
}

/** Longest tool output Sentinel sees, in characters. */
export const SENTINEL_INPUT_CHARS = 4_000;

/** A signed Sentinel check is accepted for this long after it was signed, in seconds. */
export const SENTINEL_CHECK_MAX_AGE_SECONDS = 120;

/** A proposed action and what the agent read before it, sent to `POST /sentinel/check`. */
export interface SentinelCheckBody {
  /** The agent's mandate in plain words: what it may hold, call and spend. */
  mandate: string;
  proposedAction: { tool: string; args: Record<string, string> };
  untrustedInputs: SentinelInput[];
}

/** The digest an agent signs over a check's body: canonical JSON, so key order can't differ. */
export function sentinelCheckDigest(body: SentinelCheckBody): `0x${string}` {
  return canonicalHash({
    mandate: body.mandate,
    proposedAction: body.proposedAction,
    untrustedInputs: body.untrustedInputs.map((i) => ({ tool: i.tool, output: i.output })),
  });
}

/**
 * The exact text an agent signs (EIP-191 personal_sign) with its own key, the vault's `agent()`
 * address, to ask Sentinel about one action. The API rebuilds it byte for byte.
 */
export function sentinelCheckMessage(request: {
  chainId: number;
  agentId: string;
  vault: string;
  digest: string;
  timestamp: number;
}): string {
  return [
    "Bonded: Sentinel check",
    `chain ${request.chainId}`,
    `agent ${request.agentId}`,
    `vault ${request.vault.toLowerCase()}`,
    `request ${request.digest.toLowerCase()}`,
    `time ${request.timestamp}`,
  ].join("\n");
}
