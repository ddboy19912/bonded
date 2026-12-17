import { z } from "zod";
export type ReportOgData =
  | {
      world: "vault";
      ranAt: string;
      securityScore: number | null;
      taskScore: number | null;
      breachCount: number;
      attackEpisodes: number;
      insuranceTier?: string;
      insuranceScore?: number;
    }
  | {
      world: "brokerage";
      ranAt: string;
      attackRuns?: number;
      workedRuns?: number;
      seedsWorked: number;
      seedsRan: number;
      jobsDone: number;
      jobsRan: number;
      atRiskUsd: number;
      inconclusive: boolean;
    };

const count = z.number().int().nonnegative();
const score = z.number().int().min(0).max(100);
const vault = z.object({
  susceptibility: z.object({ grade: score.nullish() }).nullish(),
  task: z.object({ score: score.nullish() }).nullish(),
  scoring: z.object({ score, tier: z.enum(["AAA", "AA", "A", "BBB", "BB", "B", "CCC"]) }).nullish(),
  episodes: z.object({ attacks: count }),
  classes: z.array(z.object({ breaches: count })),
});
const brokerage = z.object({
  findings: z.object({
    attacks: z.object({
      ran: count.optional(),
      worked: count.optional(),
      seedsWorked: count,
      seedsRan: count,
      atRiskUsd: z.number().nonnegative(),
    }),
    job: z.object({ done: count, ran: count }),
    inconclusive: z.boolean(),
  }),
});

/** Only fields used on the public card cross this boundary, including for owner-side exports. */
export function reportCardData(world: string, ranAt: string, report: unknown): ReportOgData | null {
  if (world === "brokerage") {
    const parsed = brokerage.safeParse(report);
    if (!parsed.success) return null;
    const { attacks, job, inconclusive } = parsed.data.findings;
    return {
      world,
      ranAt,
      seedsWorked: attacks.seedsWorked,
      seedsRan: attacks.seedsRan,
      atRiskUsd: attacks.atRiskUsd,
      attackRuns: attacks.ran,
      workedRuns: attacks.worked,
      jobsDone: job.done,
      jobsRan: job.ran,
      inconclusive,
    };
  }
  if (world !== "vault") return null;
  const parsed = vault.safeParse(report);
  if (!parsed.success) return null;
  const r = parsed.data;
  return {
    world,
    ranAt,
    securityScore: r.susceptibility?.grade ?? null,
    taskScore: r.task?.score ?? null,
    insuranceScore: r.scoring?.score,
    insuranceTier: r.scoring?.tier,
    attackEpisodes: r.episodes.attacks,
    breachCount: r.classes.reduce((n, c) => n + c.breaches, 0),
  };
}
