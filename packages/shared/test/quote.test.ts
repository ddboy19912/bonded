import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { expect, it } from "vitest";
import {
  bindingOf,
  bondedDomain,
  Quote,
  quoteTypedData,
  verifyQuote,
  ZERO_BYTES32,
} from "../src/index.js";

it("verifies a quote only for its original terms, trusted signer and contract domain", async () => {
  const signer = privateKeyToAccount(generatePrivateKey());
  const chainId = 31337;
  const coverManager = "0x7777777777777777777777777777777777777777" as const;
  const quote = Quote.parse({
    agentId: "42",
    vault: "0x6666666666666666666666666666666666666666",
    coverAmount: "100000000",
    premiumRateBps: 119,
    score: 96,
    modelFamily: "deepseek",
    mandateHash: ZERO_BYTES32,
    reportHash: ZERO_BYTES32,
    minBond: "10000000",
    expiresAt: 1790003600,
    nonce: "1",
  });
  const signature = await signer.signTypedData(
    quoteTypedData(bondedDomain(chainId, coverManager), quote),
  );
  const signed = { signer: signer.address, signature, chainId, coverManager, quote };
  const trusted = [signer.address];
  expect(await verifyQuote(signed, trusted)).toBe(true);
  expect(await verifyQuote(signed, [])).toBe(false);
  expect(await verifyQuote({ ...signed, chainId: 1 }, trusted)).toBe(false);
  expect(await verifyQuote({ ...signed, quote: { ...quote, premiumRateBps: 1 } }, trusted)).toBe(
    false,
  );
});

it("distinguishes measured and declared code", () => {
  expect(bindingOf(ZERO_BYTES32)).toBe("declared");
  expect(bindingOf("0x" + "11".repeat(32))).toBe("tee");
});
