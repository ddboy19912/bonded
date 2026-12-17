import { type TypedDataDomain, verifyTypedData } from "viem";
import { bondedDomain, type Quote, quoteTypedData } from "./schemas/attestation.js";
import { isTeeMeasurement } from "./tee.js";

/**
 * How firmly a score is tied to the code that runs (bring your own agent):
 * - tee: the rated code proved, with a TEE quote at every episode, that it is what runs, and the
 *   attestation carries its measurement;
 * - declared: the operator says which code it is (`codeHash`), and nothing checks it.
 */
export type BindingLevel = "declared" | "tee";

/** The binding of an attestation: `tee` when it carries a TEE measurement. */
export function bindingOf(teeMeasurement: string): BindingLevel {
  return isTeeMeasurement(teeMeasurement) ? "tee" : "declared";
}

export interface SignedQuote {
  quote: Quote;
  signature: `0x${string}`;
  signer: `0x${string}`;
  chainId: number;
  /** The CoverManager the quote is signed for (the EIP-712 verifying contract). */
  coverManager: `0x${string}`;
}

/**
 * Checks a signed quote offline: the signer must be one of `trustedAttesters` (for example,
 * the registry's attesters) and the signature must be valid. The `signer` field travels with
 * the quote, so checking the signature alone would accept a quote anyone signed for themselves.
 */
export async function verifyQuote(
  signed: SignedQuote,
  trustedAttesters: readonly `0x${string}`[],
): Promise<boolean> {
  const trusted = trustedAttesters.some((a) => a.toLowerCase() === signed.signer.toLowerCase());
  if (!trusted) return false;
  return verifyTypedData({
    address: signed.signer,
    signature: signed.signature,
    ...quoteTypedData(quoteDomain(signed), signed.quote),
  });
}

function quoteDomain(o: { chainId: number; coverManager: `0x${string}` }): TypedDataDomain {
  return bondedDomain(o.chainId, o.coverManager);
}
