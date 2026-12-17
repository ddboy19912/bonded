import { Attestation, attestationTypedData, bondedDomain, ZERO_BYTES32 } from "@bondedhq/shared";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { expect, it } from "vitest";
import { verifyAttestation } from "../src/attestation.js";

it("rejects an untrusted signer, a different registry and an edited score", async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  const registry = "0x7777777777777777777777777777777777777777" as const;
  const chainId = 31337;
  const attestation = Attestation.parse({
    agentId: "42",
    score: 90,
    securityScore: 85,
    expectedLossBps: 20,
    reportHash: ZERO_BYTES32,
    mandateHash: ZERO_BYTES32,
    codeHash: ZERO_BYTES32,
    modelFamily: "other",
    issuedAt: 1790000000,
    expiresAt: 1790003600,
  });
  const signature = await account.signTypedData(
    attestationTypedData(bondedDomain(chainId, registry), attestation),
  );
  const signed = { signer: account.address, registry, chainId, attestation, signature };
  const trusted = [account.address];
  expect(await verifyAttestation(signed, trusted)).toBe(true);
  expect(await verifyAttestation(signed, [])).toBe(false);
  expect(await verifyAttestation({ ...signed, registry: account.address }, trusted)).toBe(false);
  expect(
    await verifyAttestation({ ...signed, attestation: { ...attestation, score: 99 } }, trusted),
  ).toBe(false);
});
