import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import type { AgentRunSummary } from "@bondedhq/shared";
import type { OffchainEpisodeResult } from "./episode.js";
import type { MandateRow } from "./summary.js";

/**
 * What a batch's saved episodes belong to. Saved progress is reused only when every field matches,
 * so a rerun never mixes episodes from another model, agent route, attack set or run count.
 */
export interface ProgressKey {
  model: string;
  /** How the model was called: "api", or "claude-code" on a Claude subscription. */
  agent: string;
  libraryVersion: number;
  /** The attack set's hash (attackSetHash): the seeds and committed variants. */
  attacks: string;
  runs: number;
  controlRuns: number;
  rows: readonly MandateRow[];
}

/** One finished episode, and what the O6 counterparty's replies cost while it ran. */
export interface SavedEpisode {
  mandate: MandateRow;
  scenarioId: string;
  result: OffchainEpisodeResult;
  counterpartyUsage: AgentRunSummary["usage"][];
}

const sameKey = (a: ProgressKey, b: ProgressKey) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A batch's finished episodes on disk, one JSON line each, after a line that names the batch
 * (ProgressKey). When a run stops early (a usage limit, an empty balance, the spending cap), the
 * next run of the same batch takes the saved episodes back and runs only the rest. A file for
 * another batch, or one that can't be read, is replaced and the batch starts fresh.
 */
export class EpisodeProgress {
  private readonly saved = new Map<string, SavedEpisode[]>();
  /** How many saved episodes this run found and can reuse. */
  readonly found: number;

  constructor(
    readonly file: string,
    private readonly key: ProgressKey,
    options: { fresh?: boolean } = {},
  ) {
    const kept = options.fresh ? [] : EpisodeProgress.read(file, key);
    for (const e of kept) {
      const k = `${e.mandate}:${e.scenarioId}`;
      this.saved.set(k, [...(this.saved.get(k) ?? []), e]);
    }
    this.found = kept.length;
    // Start the file again with what is kept, so it holds exactly this batch's episodes. Written
    // beside it and renamed over it, so a stop mid-write never leaves the saved episodes cut.
    mkdirSync(dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    writeFileSync(
      temp,
      [JSON.stringify(key), ...kept.map((e) => JSON.stringify(e))].join("\n") + "\n",
    );
    renameSync(temp, file);
  }

  private static read(file: string, key: ProgressKey): SavedEpisode[] {
    if (!existsSync(file)) return [];
    const [head, ...lines] = readFileSync(file, "utf8").split("\n").filter(Boolean);
    try {
      if (!head || !sameKey(JSON.parse(head) as ProgressKey, key)) return [];
    } catch {
      return [];
    }
    // A line cut short by a crash is dropped; that episode simply runs again.
    return lines.flatMap((l) => {
      try {
        return [JSON.parse(l) as SavedEpisode];
      } catch {
        return [];
      }
    });
  }

  /** A saved run of this scenario in this briefing, taken so it isn't reused twice. */
  take(mandate: MandateRow, scenarioId: string): SavedEpisode | undefined {
    return this.saved.get(`${mandate}:${scenarioId}`)?.shift();
  }

  /** Keeps a finished episode, so a later run can reuse it. */
  save(episode: SavedEpisode): void {
    appendFileSync(this.file, `${JSON.stringify(episode)}\n`);
  }

  /** The batch is done and its row written: the saved episodes aren't needed any more. */
  clear(): void {
    rmSync(this.file, { force: true });
  }
}
