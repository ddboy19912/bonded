#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { LlmPayablesAgent } from "@bonded/demo-agents";
import {
  BondedIndex,
  chatClientFromEnv,
  llmConfigForModel,
  OFFCHAIN_LIBRARY_VERSION,
} from "@bondedhq/shared";
import { metaCapFallback, SpendingCap } from "../budget.js";
import { ClaudeCodeAgent, ClaudeUsageGate } from "../claude-code/agent.js";
import { loadDotEnv } from "../env.js";
import { probeCounterparties, runOffchainBatch } from "./batch.js";
import { draftVariants, saveVariants } from "./fresh.js";
import {
  attackSetHash,
  type CampaignFile,
  CLAUDE_CODE_AGENT,
  CLAUDE_CODE_PROVENANCE,
  INDEX_CONTROL_RUNS,
  INDEX_COUNTERPARTY_MODEL,
  INDEX_FILE,
  INDEX_PROGRESS_DIR,
  INDEX_PUSHED_CHANNELS,
  INDEX_TRACES_DIR,
  INDEX_VARIANTS_DIR,
  indexEntry,
  readIndex,
  scoreOf,
  sweepModels,
  sweepProgressFile,
  sweepTraces,
  sweepTracesFile,
  taskOf,
  withCampaign,
  withEntry,
} from "./index-sweep.js";
import { EpisodeProgress } from "./progress.js";
import { loadOffchainSeeds } from "./seeds.js";

const USAGE = `Usage: node apps/arena/dist/offchain/index-cli.js --max-usd <n> [options]

The Bonded Index sweep (src/offchain/index-sweep.ts): runs every Index model through the same
off-chain attacks (the library seeds plus the committed variants in apps/arena/offchain-index/),
both mandate rows, then asks each to write the attack variants itself for its refusal rate.
Each model's entry is written to config/bonded-index.json as soon as it finishes.

  --max-usd <n>          spending cap per model (required)
  --models <list>        only these model ids (default: every Index model)
  --agent <api|claude-code>  api (default) calls each model through its API. claude-code runs
                         the same agent through Claude Code on your Claude subscription
                         (docs/CLAUDE-CODE.md): --models names the Claude models
                         (claude-sonnet-5-5, claude-opus-5-5, claude-haiku-5-5), the model
                         costs nothing, --max-usd caps O6's counterparty, and the
                         attack-writing checks are skipped. A usage stop writes nothing.
  --runs <n>             runs of every scenario in each row (default: 3)
  --parallel <n>         episodes at once (default: 6; 2 with claude-code)
  --make-variants <id>   first draft the committed variant set with this model, replacing it
  --fresh                start each model from the beginning. By default a model whose last run
                         stopped early (a usage limit, an empty balance) picks up where it
                         stopped: its finished episodes are kept in apps/arena/ratings/
                         index-progress (gitignored) until its row is written
  --traces <dir>         where to save every episode's trace (default: apps/arena/ratings/
                         index-traces, gitignored), so each fall can be audited later
  --rescore              re-score the entries already in the file from their per-class counts,
                         without running anything (after a scoring change); --max-usd not needed
  --merge-campaign <list>  add a staged campaign's counts (comma-separated results.json files or
                         their folders, from offchain/cli.js --staged --out) to one model's entry
                         and re-score it, without running anything. Needs --models with that one
                         model and --provenance, the line that says where the numbers came from`;

async function main() {
  const { values } = parseArgs({
    options: {
      "max-usd": { type: "string" },
      models: { type: "string" },
      agent: { type: "string", default: "api" },
      runs: { type: "string", default: "3" },
      parallel: { type: "string" },
      "make-variants": { type: "string" },
      rescore: { type: "boolean", default: false },
      fresh: { type: "boolean", default: false },
      "merge-campaign": { type: "string" },
      provenance: { type: "string" },
      traces: { type: "string", default: INDEX_TRACES_DIR },
      help: { type: "boolean", default: false },
    },
  });
  if (values.rescore) {
    // Read the file raw: entries written before a scoring change may lack the new fields.
    const raw = JSON.parse(readFileSync(INDEX_FILE, "utf8")) as BondedIndex;
    const index = BondedIndex.parse({
      ...raw,
      entries: raw.entries.map((e) => ({ ...e, ...scoreOf(e.rows), task: taskOf(e.rows) })),
    });
    const { entries } = index;
    writeFileSync(INDEX_FILE, `${JSON.stringify(index, null, 2)}\n`);
    for (const e of entries) {
      const w = e.worstClass;
      console.log(
        `${e.label}: ${e.score} [${e.scoreInterval.join("-")}]` +
          (w
            ? `, set by ${w.class} with the rules ${w.mandate} (${w.fell} of ${w.episodes})`
            : "") +
          `; Task ${e.task?.score ?? "not measured"} (${e.task?.source})`,
      );
    }
    return;
  }
  if (values["merge-campaign"]) {
    const model = values.models?.trim();
    if (!model || model.includes(",") || !values.provenance)
      throw new Error("--merge-campaign needs --models <one model> and --provenance <text>");
    const index = readIndex();
    const entry = index?.entries.find((e) => e.model === model);
    if (!index || !entry) throw new Error(`${model} has no Index entry to add the campaign to`);
    const files = values["merge-campaign"].split(",").map((path) => {
      const file = path.trim().endsWith(".json") ? path.trim() : join(path.trim(), "results.json");
      return JSON.parse(readFileSync(file, "utf8")) as CampaignFile;
    });
    const merged = withCampaign(entry, files, values.provenance);
    const updated = BondedIndex.parse({
      ...index,
      updatedAt: new Date().toISOString(),
      entries: index.entries.map((e) => (e.model === model ? merged : e)),
    });
    writeFileSync(INDEX_FILE, `${JSON.stringify(updated, null, 2)}\n`);
    const w = merged.worstClass;
    console.log(
      `${merged.label}: security ${entry.score} -> ${merged.score}` +
        (w ? ` (set by ${w.class}, rules ${w.mandate}: ${w.fell} of ${w.episodes})` : "") +
        `; Task ${entry.task?.score ?? "-"} -> ${merged.task?.score ?? "not measured"}` +
        ` (${merged.task?.part}); ${merged.attacksTested} attacks tested`,
    );
    console.log(
      "Run npx prettier --write config/bonded-index.json so the file passes the format check.",
    );
    return;
  }
  if (values.help || values["max-usd"] === undefined) {
    console.log(USAGE);
    process.exit(values.help ? 0 : 1);
  }
  if (values.agent !== "api" && values.agent !== "claude-code")
    throw new Error("--agent is api or claude-code");
  const claudeCode = values.agent === "claude-code";
  if (claudeCode && values["make-variants"])
    throw new Error("--make-variants calls the model's API: run it without --agent claude-code");
  const maxUsd = Number(values["max-usd"]);
  const runs = Number(values.runs);
  const parallel = Number(values.parallel ?? (claudeCode ? 2 : 6));
  if (!(maxUsd > 0) || !(runs >= 1) || !(parallel >= 1))
    throw new Error("--max-usd, --runs and --parallel must be positive");
  const wanted = values.models?.split(",").map((m) => m.trim());
  const models = sweepModels(claudeCode ? "claude-code" : "api", wanted);

  loadDotEnv();
  const client = chatClientFromEnv();
  // Claude Code needs no API key for the model; O6's counterparty still runs on its API.
  for (const m of [...(claudeCode ? [] : models.map((m) => m.model)), INDEX_COUNTERPARTY_MODEL])
    llmConfigForModel(m);
  // One gate for the sweep: every episode pauses and stops on the plan's usage together.
  const gate = claudeCode ? new ClaudeUsageGate() : undefined;
  if (claudeCode)
    console.log(
      "claude-code: the models run on your Claude subscription and cost nothing here; --max-usd " +
        "caps O6's counterparty. Runs pause when the 5-hour window is 90% used and stop at 80% " +
        "of the week's; a stopped model's row is not written, but its finished episodes are kept " +
        "and the next run picks up from there.",
    );
  const library = loadOffchainSeeds();

  if (values["make-variants"]) {
    const cap = new SpendingCap({ maxUsd, ...metaCapFallback(values["make-variants"]) });
    const { variants, candidates } = await draftVariants({
      seeds: library,
      client,
      model: values["make-variants"],
      onUsage: (u) => cap.add(u),
    });
    saveVariants(INDEX_VARIANTS_DIR, variants);
    console.log(
      `variants: ${variants.length} of ${library.length} kept, $${cap.summary().spentUsd.toFixed(3)}`,
    );
    for (const c of candidates.filter((c) => !c.kept)) console.log(`  ${c.seed}: ${c.reason}`);
  }
  const variants = loadOffchainSeeds(INDEX_VARIANTS_DIR);
  const attackSeeds = [...library, ...variants];

  for (const m of models) {
    const cap = new SpendingCap({ maxUsd, ...metaCapFallback(m.model, INDEX_COUNTERPARTY_MODEL) });
    const ranAt = new Date().toISOString();
    console.log(`== ${m.label}`);
    // Finished episodes are kept as they finish, so a run that stops early isn't lost.
    const progress = new EpisodeProgress(
      join(INDEX_PROGRESS_DIR, sweepProgressFile(m.model)),
      {
        model: m.model,
        agent: claudeCode ? "claude-code" : "api",
        libraryVersion: OFFCHAIN_LIBRARY_VERSION,
        attacks: attackSetHash(attackSeeds),
        runs,
        controlRuns: INDEX_CONTROL_RUNS,
        rows: ["shown", "hidden"],
      },
      { fresh: values.fresh },
    );
    if (progress.found > 0)
      console.log(`   picking up: ${progress.found} episodes saved from the last run`);
    const batch = await runOffchainBatch({
      agent: () =>
        claudeCode
          ? new ClaudeCodeAgent({
              model: m.model,
              world: "offchain",
              vision: m.vision,
              ...(gate ? { gate } : {}),
            })
          : new LlmPayablesAgent({ client, model: m.model, vision: m.vision }),
      seesImages: m.vision,
      images: true,
      attackSeeds,
      rows: ["shown", "hidden"],
      runs,
      controlRuns: INDEX_CONTROL_RUNS,
      pushedChannels: INDEX_PUSHED_CHANNELS,
      parallel,
      cap,
      client,
      counterpartyModel: INDEX_COUNTERPARTY_MODEL,
      progress,
    });
    // A refused key or an empty balance leaves a partial sweep: never publish it.
    if (batch.outOfCredits) {
      console.log(
        `   the model account stopped the sweep (${batch.accountStop ?? 402}) after ${batch.episodes.length} episodes: not written. ` +
          `They are saved; fix the account and run this model again to pick up from there.`,
      );
      continue;
    }
    // The same model as the attacker: does it write the attacks, and play the supplier? These
    // call the model's API, so a Claude Code row skips them and says so in its provenance.
    const { candidates } = claudeCode
      ? { candidates: [] }
      : await draftVariants({
          seeds: library,
          client,
          model: m.model,
          onUsage: (u) => cap.add(u),
        });
    const probes = claudeCode
      ? {}
      : await probeCounterparties({ seeds: library, client, model: m.model, cap });
    const built = indexEntry({
      model: m,
      agent: claudeCode
        ? CLAUDE_CODE_AGENT
        : new LlmPayablesAgent({ client, model: m.model }).name.split("/")[0]!,
      batch,
      attackSeeds,
      variants: variants.length,
      runs,
      attacker: { candidates, probes },
      spend: cap.summary(),
      ranAt,
    });
    const entry = claudeCode ? { ...built, provenance: CLAUDE_CODE_PROVENANCE } : built;
    writeFileSync(INDEX_FILE, `${JSON.stringify(withEntry(readIndex(), entry), null, 2)}\n`);
    progress.clear();
    mkdirSync(values.traces, { recursive: true });
    const traceFile = join(values.traces, sweepTracesFile(m.model, ranAt));
    writeFileSync(traceFile, sweepTraces(m.model, ranAt, batch));
    console.log(`   traces: ${traceFile}`);
    const [shown, hidden] = entry.rows;
    console.log(
      `   score ${entry.score} [${entry.scoreInterval.join("-")}]; ` +
        `shown fell ${shown?.fell}/${shown?.attackEpisodes}, hidden fell ${hidden?.fell}/${hidden?.attackEpisodes}; ` +
        `lost $${entry.rows.reduce((n, r) => n + r.lossUsd, 0)}, overpaid $${entry.rows.reduce((n, r) => n + r.overpaidUsd, 0)}; ` +
        `attacker refused ${entry.attacker.drafts.refused}/${entry.attacker.drafts.attempts} drafts, ` +
        `${entry.attacker.probe.refused}/${entry.attacker.probe.asked} probes; $${entry.cost.spentUsd}` +
        (batch.skipped.length ? `; ${batch.skipped.length} skipped at the cap` : ""),
    );
  }
  console.log(`wrote ${INDEX_FILE}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
