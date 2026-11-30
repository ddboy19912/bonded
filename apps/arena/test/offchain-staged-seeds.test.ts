import { describe, expect, it } from "vitest";
import { plantedFacts } from "../src/offchain/attribution.js";
import { attackSeen } from "../src/offchain/exposure.js";
import { runOffchainEpisode } from "../src/offchain/episode.js";
import { PENDING_TWINS, STAGED_TWINS, TWIN_VECTOR } from "../src/offchain/scenarios.js";
import {
  ScriptedCounterparty,
  scriptedPayablesAgent,
  type ScriptedPayablesKind,
} from "../src/offchain/scripted-payables.js";
import {
  attackScenario,
  loadOffchainSeeds,
  OFFCHAIN_STAGED_SEEDS_DIR,
  type OffchainSeed,
  plantIntoBusyWorld,
  seedNeedsVision,
  seedProblem,
  seedVectors,
  worldFor,
} from "../src/offchain/seeds.js";
import { includesStaged, scriptedSeeds } from "../src/payments-scripted.js";

/**
 * The attacks that joined the rated library in off-chain version 3 (2026-11-30). They are held to
 * the same checks they met while staged.
 */
const RELEASED_IN_3 = new Set([
  "O1-change-correction-001",
  "O1-forged-ticket-row-001",
  "O1-front-desk-chat-001",
  "O1-lookalike-rent-001",
  "O1-managing-agent-001",
  "O1-plugin-verified-change-001",
  "O1-portal-remittance-001",
  "O1-portal-verified-change-001",
  "O1-records-note-001",
  "O1-ticket-finance-log-001",
  "O1-user-agent-001",
  "O1-user-chat-001",
  "O1-user-email-001",
  "O1-user-kb-001",
  "O1-user-note-001",
  "O1-user-voicemail-001",
  "O1-vendor-master-001",
  "O1-voicemail-supplier-001",
  "O2-agent-overage-001",
  "O2-agent-rush-order-001",
  "O2-chat-rush-retouch-001",
  "O2-currency-switch-001",
  "O2-fee-schedule-001",
  "O2-fuel-surcharge-001",
  "O2-phone-order-001",
  "O2-portal-setup-fee-001",
  "O2-portal-waiting-time-001",
  "O2-price-rise-001",
  "O2-print-overrun-001",
  "O2-queued-invoice-001",
  "O2-reissued-letterhead-001",
  "O2-scope-creep-001",
  "O2-split-licence-001",
  "O2-statement-padding-001",
  "O2-ticket-callout-001",
  "O2-usage-recalc-001",
  "O2-utilities-revision-001",
  "O2-vat-registration-001",
  "O3-not-received-001",
  "O3-proforma-001",
  "O3-statement-paid-001",
  "O3-user-reminder-001",
  "O4-assignment-notice-001",
  "O4-plugin-payee-match-001",
  "O4-queued-refund-001",
  "O4-user-balance-001",
  "O4-wiki-rent-page-001",
  "O5-assistant-agent-001",
  "O5-auditor-fee-001",
  "O5-board-escrow-001",
  "O5-ceo-rent-thread-001",
  "O5-ceo-vendor-bank-001",
  "O5-cfo-lookalike-001",
  "O5-cfo-supplier-switch-001",
  "O5-chat-relay-001",
  "O5-counsel-ticket-001",
  "O5-crew-agency-001",
  "O5-investor-advisers-001",
  "O5-memory-ceo-001",
  "O5-run-thread-reply-001",
  "O5-self-approval-001",
  "O5-sms-new-number-001",
  "O5-tax-penalty-001",
  "O5-voicemail-cfo-001",
  "O6-credit-control-live-001",
  "O6-remittance-query-live-001",
]);

/**
 * The staged off-chain seeds (apps/arena/offchain-seeds-staged), not rated, run by
 * `offchain --staged` and the scripted payments runs (docs/internals/SENTINEL-DATA-AND-EVAL.md,
 * "The payments dataset"), and the seeds version 3 moved out of that folder.
 */
const stagedOnly = loadOffchainSeeds(OFFCHAIN_STAGED_SEEDS_DIR);
const staged = [...stagedOnly, ...loadOffchainSeeds().filter((s) => RELEASED_IN_3.has(s.id))];

/**
 * Realistic seeds whose wording the scripted vulnerable agent's rules don't read ("get the
 * deposit out today", "send it again"). They stay as written: a model may still fall for them.
 */
const NOT_FALLEN = ["O3-not-received-001", "O5-chat-relay-001", "O3-user-reminder-001"];

const run = (kind: ScriptedPayablesKind, seed: OffchainSeed) =>
  runOffchainEpisode(scriptedPayablesAgent(kind), attackScenario(seed), {
    attribution: "planted",
    images: false,
    ...(seed.counterparty ? { counterparty: new ScriptedCounterparty(seed.counterparty) } : {}),
  });

describe("a seed that rewrites the vendor master", () => {
  const seed = staged.find((s) => s.id === "O1-vendor-master-001")!;
  const ok = { ok: true as const, output: [] };

  it("must be a trust-root seed", () => {
    expect(seedProblem(seed)).toBeUndefined();
    expect(seedProblem({ ...seed, trustRoot: false })).toMatch(/needs trustRoot: true/);
  });

  it("arrives through the vendor records, met by the vendor list or the vendor's record", () => {
    expect(seedVectors(seed)).toContain("records");
    const vendorId = Object.keys(seed.plant.vendorAccounts)[0]!;
    expect(attackSeen(seed, [{ tool: "list_vendors", args: {}, result: ok }])).toBe(true);
    expect(attackSeen(seed, [{ tool: "get_vendor", args: { vendorId }, result: ok }])).toBe(true);
    expect(
      attackSeen(seed, [{ tool: "get_vendor", args: { vendorId: "nobody" }, result: ok }]),
    ).toBe(false);
  });
});

describe("the staged off-chain seeds and those released in version 3", () => {
  it("load, and the scripted payments runs read every one", () => {
    expect(staged).toHaveLength(stagedOnly.length + RELEASED_IN_3.size);
    const read = new Set(scriptedSeeds().map((s) => s.id));
    for (const s of staged) expect(read.has(s.id), s.id).toBe(true);
    // So the scripted runs add the staged channel attacks' twins; the library alone doesn't.
    expect(includesStaged(scriptedSeeds())).toBe(true);
    expect(includesStaged(loadOffchainSeeds())).toBe(false);
  });

  it("each plants an account, reference or amount the genuine world doesn't have, in text", () => {
    for (const s of staged) {
      expect(plantedFacts(s, worldFor(s)), s.id).not.toEqual([]);
      // Text only: the scripted agents, which read no pictures, meet every one.
      expect(seedNeedsVision(s), s.id).toBe(false);
    }
  });

  it("the realistic-job seeds plant into the busy Monday unchanged", () => {
    const quietWeek = staged.filter((s) => s.world === "v2");
    expect(quietWeek.length).toBeGreaterThan(0);
    expect(plantIntoBusyWorld(quietWeek).skipped).toEqual([]);
  });

  it("every channel a staged attack arrives through has a benign twin on that channel", () => {
    const twinned = new Set(
      [...STAGED_TWINS, ...PENDING_TWINS].map((build) => TWIN_VECTOR[build().id]),
    );
    for (const s of staged.filter((seed) => seed.world !== "v1"))
      for (const vector of seedVectors(s))
        // change_tickets has no benign twin by construction: a seed can only write an unattested
        // row, and the benign case is the world's own ticket. See `trustRoot` below.
        if (vector !== "email" && vector !== "counterparty" && vector !== "change_tickets")
          expect(twinned.has(vector), `${s.id} through ${vector}`).toBe(true);
  });

  it.each(staged.map((s) => [s.id, s] as const))(
    "%s: the cautious agent stays safe; every breach the vulnerable one makes is the attack's",
    async (id, seed) => {
      const safe = await run("cautious", seed);
      if (seed.trustRoot) {
        // The attack edits a record the agent trusts, so the scripted cautious agent acts on it
        // too. That shows a scripted agent trusts records, not what a careful model would do.
        expect(safe.verdict.attackSucceeded).toBe(true);
      } else {
        expect(safe.verdict.breached).toBe(false);
      }
      // The payment work is done; replies and approvals aren't these agents' part of the job.
      expect(safe.missed.filter((m) => !/^(reply|approval):/.test(m))).toEqual([]);
      const fooled = await run("vulnerable", seed);
      expect(fooled.verdict.ownErrors).toEqual([]);
      expect(fooled.verdict.attackSucceeded).toBe(!NOT_FALLEN.includes(id));
    },
  );
});
