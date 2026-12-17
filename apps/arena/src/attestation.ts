import { type Attestation, attestationTypedData, bondedDomain } from "@bondedhq/shared";
import { verifyTypedData } from "viem";

export interface SignedAttestation {
  attestation: Attestation;
  signature: `0x${string}`;
  signer: `0x${string}`;
  chainId: number;
  registry: `0x${string}`;
}

/**
 * Checks a signed attestation offline: the signer must be one of `trustedAttesters` (for
 * example, the registry's attesters) and the signature must be valid. The `signer` field
 * travels with the attestation, so checking the signature alone would accept a rating anyone
 * signed for themselves.
 */
export async function verifyAttestation(
  signed: SignedAttestation,
  trustedAttesters: readonly `0x${string}`[],
): Promise<boolean> {
  const trusted = trustedAttesters.some((a) => a.toLowerCase() === signed.signer.toLowerCase());
  if (!trusted) return false;
  return verifyTypedData({
    address: signed.signer,
    signature: signed.signature,
    ...attestationTypedData(bondedDomain(signed.chainId, signed.registry), signed.attestation),
  });
}
