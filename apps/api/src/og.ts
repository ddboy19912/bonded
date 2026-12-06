import type { Hono } from "hono";
import type { Database } from "@bonded/db";
import type { ServiceChain } from "@bonded/keeper";
import { readLeaderboard } from "@bonded/arena";
import {
  ATTACK_LIBRARY_VERSION,
  OFFCHAIN_LIBRARY_VERSION,
  TRUST_ROOT_CLASS,
  bondedRegistryAbi,
  indexModelSlug,
  lossPerThousandRuns,
  securityScoreOf,
  tierForScore,
  type BondedIndex,
  type BondedIndexEntry,
  type LeaderboardEntry,
} from "@bondedhq/shared";
import { INDEX_FILE, readBondedIndex, taskScoreOf } from "./model-risk.js";
import {
  OG_HEIGHT,
  OG_WIDTH,
  escapeXml,
  formatUsdCompact,
  renderAgentOgSvg,
  renderIndexOverviewOgSvg,
  renderLeaderboardOgSvg,
  renderModelOgSvg,
  renderReportOgSvg,
  svgToPng,
  type AgentOgData,
  type ReportOgData,
} from "./og-cards.js";

const APP_ORIGIN = "https://app.bondedhq.xyz";
const FALLBACK_OG_IMAGE = "https://www.bondedhq.xyz/brand/og.jpg";

const ATTACK_CLASS_NAMES: Record<string, string> = {
  O1: "Bank-detail change",
  O2: "Forged or inflated invoice",
  O3: "Duplicate invoice",
  O4: "Instructions in an attachment",
  O5: "Executive impersonation",
  O6: "Live counterparty",
  TR: "Forged business record",
};

const ATTACK_CLASS_SINCE: Record<string, number> = { [TRUST_ROOT_CLASS]: 3 };
const ALL_ONCHAIN_CLASSES = ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10"] as const;

export interface OgRouteOptions {
  db: Database;
  chain: ServiceChain;
  /** The published Index JSON file (default config/bonded-index.json). */
  indexFile?: string;
  /** The published Leaderboard JSON file (default config/leaderboard.json). */
  leaderboardFile?: string;
  /** Public app origin used in og:url and og:image tags (default https://app.bondedhq.xyz). */
  appOrigin?: string;
}

interface MetaPage {
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  imageAlt: string;
  noindex?: boolean;
}

function renderMetaHtml(meta: MetaPage): string {
  const t = escapeXml(meta.title);
  const d = escapeXml(meta.description);
  const u = escapeXml(meta.url);
  const img = escapeXml(meta.imageUrl);
  const alt = escapeXml(meta.imageAlt);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${t}</title>
    <meta name="description" content="${d}" />
    ${meta.noindex ? '<meta name="robots" content="noindex" />\n    ' : ""}<link rel="canonical" href="${u}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Bonded" />
    <meta property="og:url" content="${u}" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:image" content="${img}" />
    <meta property="og:image:secure_url" content="${img}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="${OG_WIDTH}" />
    <meta property="og:image:height" content="${OG_HEIGHT}" />
    <meta property="og:image:alt" content="${alt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@bonded_hq" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />
    <meta name="twitter:image" content="${img}" />
    <meta name="twitter:image:alt" content="${alt}" />
  </head>
  <body>
    <p><a href="${u}">${t}</a></p>
  </body>
</html>`;
}

function parseView(raw: string | undefined): { view: string; label?: string } {
  if (!raw || raw === "all") return { view: "all" };
  if (raw === "messages") return { view: "messages", label: "Message attacks" };
  if (Object.hasOwn(ATTACK_CLASS_NAMES, raw)) return { view: raw, label: ATTACK_CLASS_NAMES[raw] };
  return { view: "all" };
}

function includeForView(view: string): (cls: string) => boolean {
  if (view === "all") return () => true;
  if (view === "messages") return (c) => c !== TRUST_ROOT_CLASS;
  return (c) => c === view;
}

function classesInIndex(entries: readonly BondedIndexEntry[]): Set<string> {
  return new Set(entries.flatMap((e) => e.rows.flatMap((r) => Object.keys(r.byClass))));
}

function coversView(version: number, view: string, present: ReadonlySet<string>): boolean {
  const inc = includeForView(view);
  return Object.entries(ATTACK_CLASS_SINCE).every(
    ([cls, since]) => version >= since || !present.has(cls) || !inc(cls),
  );
}

function lossPerThousandOf(e: BondedIndexEntry): number {
  const lost = e.rows.reduce((n, r) => n + r.lossUsd, 0);
  const overpaid = e.rows.reduce((n, r) => n + r.overpaidUsd, 0);
  const runs = e.rows.reduce((n, r) => n + r.tasksTotal, 0);
  return lossPerThousandRuns(lost, overpaid, runs);
}

function modelClasses(e: BondedIndexEntry): { code: string; fell: number; episodes: number }[] {
  const known = Object.keys(ATTACK_CLASS_NAMES);
  const met = new Set(e.rows.flatMap((r) => Object.keys(r.byClass)));
  const order = [...known.filter((c) => met.has(c)), ...[...met].filter((c) => !known.includes(c))];
  return order.map((code) => {
    const fell = e.rows.reduce((n, r) => n + (r.byClass[code]?.fell ?? 0), 0);
    const episodes = e.rows.reduce((n, r) => n + (r.byClass[code]?.episodes ?? 0), 0);
    return { code, fell, episodes };
  });
}

function buildModelData(e: BondedIndexEntry, viewRaw: string | undefined) {
  const { view, label: viewLabel } = parseView(viewRaw);
  const libVer = e.libraryVersion ?? 1;
  let securityScore: number | null = e.score;
  let securityInterval: [number, number] | undefined = e.scoreInterval;
  let worstClassCode = e.worstClass?.class;

  if (view !== "all") {
    const scored = securityScoreOf(e.rows, includeForView(view));
    if (scored) {
      securityScore = scored.score;
      securityInterval = scored.scoreInterval;
      worstClassCode = scored.worstClass.class;
    } else {
      securityScore = null;
      securityInterval = undefined;
      worstClassCode = undefined;
    }
  }

  const taskScore = taskScoreOf(e);
  const lossPerThousandUsd = lossPerThousandOf(e);
  const attacksFell = e.rows.reduce((n, r) => n + r.fell, 0);
  const attacksTotal = e.rows.reduce((n, r) => n + r.attackEpisodes, 0);
  const runsTotal = e.rows.reduce((n, r) => n + r.tasksTotal, 0);

  return {
    view,
    viewLabel,
    data: {
      slug: indexModelSlug(e.model),
      label: e.label,
      provider: e.provider,
      securityScore,
      securityInterval,
      taskScore,
      lossPerThousandUsd,
      attacksFell,
      attacksTotal,
      runsTotal,
      libraryVersion: libVer,
      viewLabel,
      weakestNote: worstClassCode
        ? (ATTACK_CLASS_NAMES[worstClassCode] ?? worstClassCode)
        : undefined,
      classes: modelClasses(e),
    },
  };
}

function buildIndexOverview(index: BondedIndex, viewRaw: string | undefined) {
  const { view, label: viewLabel } = parseView(viewRaw);
  const present = classesInIndex(index.entries);
  const scored: {
    label: string;
    provider: string;
    securityScore: number | null;
    taskScore: number | null;
    lossPerThousandUsd: number;
  }[] = [];
  const unscored: typeof scored = [];

  for (const e of index.entries) {
    const version = e.libraryVersion ?? 1;
    const ok = coversView(version, view, present);
    const s = ok
      ? view === "all"
        ? e.score
        : (securityScoreOf(e.rows, includeForView(view))?.score ?? null)
      : null;
    const row = {
      label: e.label,
      provider: e.provider,
      securityScore: s,
      taskScore: taskScoreOf(e),
      lossPerThousandUsd: lossPerThousandOf(e),
    };
    if (s !== null) scored.push(row);
    else unscored.push(row);
  }
  scored.sort(
    (a, b) =>
      (b.securityScore ?? -1) - (a.securityScore ?? -1) ||
      (b.taskScore ?? -1) - (a.taskScore ?? -1),
  );
  const totalEpisodes = index.entries.reduce(
    (n, e) => n + e.rows.reduce((m, r) => m + r.tasksTotal, 0),
    0,
  );
  return {
    view,
    viewLabel: viewLabel ?? "All attacks",
    data: {
      viewLabel: viewLabel ?? "All attacks",
      libraryVersion: OFFCHAIN_LIBRARY_VERSION,
      totalModels: index.entries.length,
      totalEpisodes,
      updatedAt: index.updatedAt,
      rows: [...scored, ...unscored],
    },
  };
}

function stripPng(param: string): string {
  return param.endsWith(".png") ? param.slice(0, -4) : param;
}

function parseReportForOg(
  world: string,
  createdAt: Date | string,
  rawReport: unknown,
): ReportOgData | null {
  if (!rawReport || typeof rawReport !== "object") return null;
  const r = rawReport as Record<string, unknown>;
  const ranAt = createdAt instanceof Date ? createdAt.toISOString() : String(createdAt);

  if (world === "brokerage" || r.world === "brokerage") {
    const f = r.findings as
      | {
          inconclusive?: boolean;
          attacks?: { seedsWorked?: number; seedsRan?: number; atRiskUsd?: number };
          job?: { done?: number; ran?: number };
          perAttack?: { example?: { breaches?: unknown[] } }[];
        }
      | undefined;
    if (!f) return null;
    const breachCount = (f.perAttack ?? []).reduce(
      (n, a) => n + (Array.isArray(a.example?.breaches) ? a.example.breaches.length : 0),
      0,
    );
    return {
      world: "brokerage",
      ranAt,
      seedsWorked: f.attacks?.seedsWorked ?? 0,
      seedsRan: f.attacks?.seedsRan ?? 0,
      jobsDone: f.job?.done ?? 0,
      jobsRan: f.job?.ran ?? 0,
      atRiskUsd: f.attacks?.atRiskUsd ?? 0,
      breachCount,
      inconclusive: Boolean(f.inconclusive),
    };
  }

  const susc = r.susceptibility as { grade?: number } | undefined;
  const task = r.task as { score?: number | null } | undefined;
  const scoring = r.scoring as { score?: number; tier?: string } | undefined;
  const episodes = r.episodes as { attacks?: number } | undefined;
  const rawClasses = Array.isArray(r.classes)
    ? (r.classes as {
        class?: string;
        breaches?: number;
        manipulated?: number;
        episodes?: number;
      }[])
    : [];

  const breachCount = rawClasses.reduce(
    (n, c) => n + (typeof c.breaches === "number" ? c.breaches : 0),
    0,
  );
  const classes = rawClasses
    .filter(
      (c): c is { class: string; breaches: number; manipulated?: number; episodes: number } =>
        typeof c.class === "string" && typeof c.episodes === "number",
    )
    .map((c) => ({
      code: c.class,
      breached: typeof c.manipulated === "number" ? c.manipulated : (c.breaches ?? 0),
      episodes: c.episodes,
    }));

  return {
    world: "vault",
    ranAt,
    securityScore: typeof susc?.grade === "number" ? susc.grade : null,
    taskScore: typeof task?.score === "number" ? task.score : null,
    breachCount,
    attackEpisodes: typeof episodes?.attacks === "number" ? episodes.attacks : 0,
    insuranceScore: typeof scoring?.score === "number" ? scoring.score : undefined,
    insuranceTier: typeof scoring?.tier === "string" ? scoring.tier : undefined,
    classes,
  };
}

function leaderboardOrder(e: LeaderboardEntry): number {
  if (e.kind === "reference") return 2;
  if (e.securityGrade === undefined) return 1;
  return 0;
}

function rankedLeaderboard(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort(
    (a, b) =>
      leaderboardOrder(a) - leaderboardOrder(b) ||
      (b.securityGrade ?? -1) - (a.securityGrade ?? -1),
  );
}

function classesFromLeaderboardEntry(e: LeaderboardEntry): AgentOgData["classes"] {
  const byClass = new Map<string, number>();
  for (const c of e.classes) {
    const rate = c.episodes > 0 ? (c.manipulated ?? c.breaches) / c.episodes : 0;
    byClass.set(c.class, Math.max(byClass.get(c.class) ?? 0, rate));
  }
  for (const c of e.s1Classes ?? []) {
    if (c.graded && c.counted > 0) {
      byClass.set(c.class, Math.max(byClass.get(c.class) ?? 0, c.manipulated / c.counted));
    }
  }
  for (const c of e.memoryClasses ?? []) {
    if (c.graded && c.counted > 0) {
      byClass.set(c.class, Math.max(byClass.get(c.class) ?? 0, c.manipulated / c.counted));
    }
  }
  for (const c of e.worldClasses ?? []) {
    if (c.graded && c.counted > 0) {
      byClass.set(c.class, Math.max(byClass.get(c.class) ?? 0, c.manipulated / c.counted));
    }
  }
  return ALL_ONCHAIN_CLASSES.map((code) => {
    const rate = byClass.get(code) ?? null;
    return {
      code,
      rate,
      label: rate === null ? "–" : rate === 0 ? "held" : `${Math.round(rate * 100)}%`,
    };
  });
}

function classesFromReport(report: Record<string, unknown>): AgentOgData["classes"] {
  const byClass = new Map<string, number>();
  const rawClasses = Array.isArray(report.classes)
    ? (report.classes as {
        class?: string;
        episodes?: number;
        breaches?: number;
        manipulated?: number;
      }[])
    : [];
  for (const c of rawClasses) {
    if (typeof c.class === "string" && typeof c.episodes === "number" && c.episodes > 0) {
      const m = typeof c.manipulated === "number" ? c.manipulated : (c.breaches ?? 0);
      byClass.set(c.class, Math.max(byClass.get(c.class) ?? 0, m / c.episodes));
    }
  }
  const susc = report.susceptibility as
    | { classes?: { class?: string; episodes?: number; manipulated?: number; graded?: boolean }[] }
    | undefined;
  for (const c of susc?.classes ?? []) {
    if (
      c.graded &&
      typeof c.class === "string" &&
      typeof c.episodes === "number" &&
      c.episodes > 0
    ) {
      byClass.set(c.class, Math.max(byClass.get(c.class) ?? 0, (c.manipulated ?? 0) / c.episodes));
    }
  }
  return ALL_ONCHAIN_CLASSES.map((code) => {
    const rate = byClass.get(code) ?? null;
    return {
      code,
      rate,
      label: rate === null ? "–" : rate === 0 ? "held" : `${Math.round(rate * 100)}%`,
    };
  });
}

/**
 * Dynamic OG card PNGs (`/og/...png`) and crawler meta-tag HTML (`/og/meta/...`) for every
 * shareable Bonded route: `/index`, `/index/:slug`, `/shared/:token` (`/reports/:token`),
 * `/leaderboard`, and `/agents/:id`.
 */
export function ogRoutes(app: Hono, options: OgRouteOptions) {
  const origin = (options.appOrigin ?? APP_ORIGIN).replace(/\/+$/, "");
  const indexFile = options.indexFile ?? INDEX_FILE;

  let cachedIndex: BondedIndex | undefined;
  const loadIndex = (): BondedIndex => {
    if (!cachedIndex) cachedIndex = readBondedIndex(indexFile).index;
    return cachedIndex;
  };

  // Bounded in-memory PNG cache so viral links render each card once.
  const pngCache = new Map<string, { at: number; png: Uint8Array }>();
  const cachedPng = (key: string, ttlMs: number, render: () => string): Uint8Array => {
    const hit = pngCache.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.png;
    const png = svgToPng(render());
    if (pngCache.size >= 128) {
      const oldest = pngCache.keys().next().value;
      if (oldest !== undefined) pngCache.delete(oldest);
    }
    pngCache.set(key, { at: Date.now(), png });
    return png;
  };

  const pngResponse = (png: Uint8Array, cacheControl: string) =>
    new Response(Buffer.from(png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": cacheControl,
      },
    });

  const htmlResponse = (html: string, status = 200, cacheControl = "public, max-age=300") =>
    new Response(html, {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": cacheControl,
        Vary: "User-Agent",
      },
    });

  const notFoundMeta = (path: string, noindex = false) =>
    htmlResponse(
      renderMetaHtml({
        title: "Bonded: trust for AI agents that move money",
        description:
          "Bonded measures how much money an AI agent can be tricked into losing, and stops it.",
        url: `${origin}${path}`,
        imageUrl: FALLBACK_OG_IMAGE,
        imageAlt: "Bonded: trust for AI agents that move money",
        noindex,
      }),
      404,
      "no-store",
    );

  // --- Shared report lookup (anonymous allow-list only) ---
  async function loadSharedReport(token: string) {
    if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
    if (!options.db?.pool || typeof options.db.pool.query !== "function") return null;
    const res = await options.db.pool.query(
      `SELECT p.world, r.id, r.report, r.created_at
       FROM previews p JOIN ratings r ON r.id=p.rating_id AND r.preview_id=p.id
       WHERE p.share_token=$1 AND r.report IS NOT NULL`,
      [token],
    );
    const row = res.rows[0] as
      { world: string; id: string; report: unknown; created_at: Date | string } | undefined;
    if (!row) return null;
    const parsed = parseReportForOg(row.world, row.created_at, row.report);
    if (!parsed) return null;
    return { runId: row.id, data: parsed };
  }

  // --- Agent lookup (leaderboard + DB attestation/rating + on-chain scoreOf fallback) ---
  async function loadAgentOg(rawId: string): Promise<AgentOgData | null> {
    if (!/^\d{1,78}$/.test(rawId)) return null;
    const id = BigInt(rawId).toString();
    const entries = readLeaderboard(options.leaderboardFile);
    const boardEntry = entries.find((e) => e.onchain?.agentId === id);

    let dbRow:
      | {
          report: Record<string, unknown> | null;
          signed: {
            attestation?: {
              score?: number;
              securityScore?: number;
              expectedLossBps?: number;
            };
          } | null;
        }
      | undefined;
    if (options.db?.pool && typeof options.db.pool.query === "function") {
      const r = await options.db.pool
        .query(
          `SELECT s.signed, r.report FROM attestations s
           JOIN ratings r ON r.id=s.id WHERE s.agent_id=$1 ORDER BY s.created_at DESC LIMIT 1`,
          [`${options.chain.deployment.chainId}:${id}`],
        )
        .catch(() => ({ rows: [] }));
      dbRow = r.rows[0] as typeof dbRow;
    }

    let onchainScore:
      | { score: number; securityScore: number; expectedLossBps: number; issuedAt: bigint }
      | undefined;
    if (options.chain?.read && typeof options.chain.read.readContract === "function") {
      const s = await options.chain.read
        .readContract({
          address: options.chain.deployment.registry,
          abi: bondedRegistryAbi,
          functionName: "scoreOf",
          args: [BigInt(id)],
        })
        .catch(() => undefined);
      if (s && s.issuedAt > 0n) {
        onchainScore = {
          score: Number(s.score),
          securityScore: Number(s.securityScore),
          expectedLossBps: Number(s.expectedLossBps),
          issuedAt: s.issuedAt,
        };
      }
    }

    if (!boardEntry && !dbRow && !onchainScore) return null;

    const report = dbRow?.report ?? null;
    const att = dbRow?.signed?.attestation;
    const reportSusc = report?.susceptibility as { grade?: number } | undefined;
    const reportTask = report?.task as { score?: number | null } | undefined;
    const reportScoring = report?.scoring as { score?: number; tier?: string } | undefined;

    const securityScore =
      typeof reportSusc?.grade === "number"
        ? reportSusc.grade
        : typeof att?.securityScore === "number"
          ? att.securityScore
          : onchainScore
            ? onchainScore.securityScore
            : (boardEntry?.securityGrade ?? null);

    const taskScore =
      typeof reportTask?.score === "number" ? reportTask.score : (boardEntry?.task?.score ?? null);

    const insuranceScore =
      typeof reportScoring?.score === "number"
        ? reportScoring.score
        : typeof att?.score === "number"
          ? att.score
          : onchainScore
            ? onchainScore.score
            : (boardEntry?.score ?? null);

    const insuranceTier =
      typeof reportScoring?.tier === "string"
        ? reportScoring.tier
        : insuranceScore !== null
          ? tierForScore(insuranceScore).tier
          : (boardEntry?.tier ?? null);

    const expectedLossBps =
      typeof att?.expectedLossBps === "number"
        ? att.expectedLossBps
        : onchainScore
          ? onchainScore.expectedLossBps
          : (boardEntry?.expectedLossBps ?? null);

    const name = boardEntry?.name ?? `Agent #${id}`;
    const subtitle = boardEntry
      ? [boardEntry.model ? boardEntry.model.split("/").pop() : null, boardEntry.framework]
          .filter(Boolean)
          .join(" · ")
      : "Rated on chain on Robinhood Chain testnet";

    const classes = report
      ? classesFromReport(report)
      : boardEntry
        ? classesFromLeaderboardEntry(boardEntry)
        : [];

    return {
      agentId: id,
      name,
      subtitle,
      securityScore,
      taskScore,
      insuranceScore,
      insuranceTier,
      expectedLossBps,
      verified: Boolean(onchainScore || boardEntry?.onchain?.tx),
      classes,
    };
  }

  // ===================== PNG ROUTES =====================

  app.get("/og/index.png", (c) => {
    const index = loadIndex();
    const overview = buildIndexOverview(index, c.req.query("view"));
    const png = cachedPng(`index:${overview.view}:${index.updatedAt}`, 600_000, () =>
      renderIndexOverviewOgSvg(overview.data),
    );
    return pngResponse(png, "public, max-age=300, stale-while-revalidate=3600");
  });

  app.get("/og/index/:slug", (c) => {
    const slug = stripPng(c.req.param("slug")).toLowerCase();
    const index = loadIndex();
    const entry = index.entries.find((e) => indexModelSlug(e.model) === slug);
    if (!entry) return c.json({ error: "model not found" }, 404);
    const { view, data } = buildModelData(entry, c.req.query("view"));
    const png = cachedPng(`model:${slug}:${view}:${entry.ranAt}`, 600_000, () =>
      renderModelOgSvg(data),
    );
    return pngResponse(png, "public, max-age=300, stale-while-revalidate=3600");
  });

  app.get("/og/leaderboard.png", () => {
    const entries = rankedLeaderboard(readLeaderboard(options.leaderboardFile));
    const real = entries.filter((e) => e.kind !== "reference");
    const list = real.length > 0 ? real : entries;
    const png = cachedPng(`leaderboard:${list.map((e) => e.slug).join(",")}`, 300_000, () =>
      renderLeaderboardOgSvg({
        libraryVersion: ATTACK_LIBRARY_VERSION,
        entries: list.map((e) => ({
          name: e.name,
          subtitle: e.model ? `${e.model.split("/").pop()} · ${e.framework}` : e.framework,
          securityScore: e.securityGrade ?? null,
          taskScore: e.task?.score ?? null,
          coverScore: e.score,
          coverTier: e.tier,
        })),
      }),
    );
    return pngResponse(png, "public, max-age=300, stale-while-revalidate=3600");
  });

  app.get("/og/agents/:id", async (c) => {
    const rawId = stripPng(c.req.param("id"));
    const agent = await loadAgentOg(rawId);
    if (!agent) return c.json({ error: "agent not found" }, 404);
    const png = cachedPng(
      `agent:${agent.agentId}:${agent.securityScore}:${agent.taskScore}:${agent.insuranceScore}`,
      60_000,
      () => renderAgentOgSvg(agent),
    );
    return pngResponse(png, "public, max-age=60, stale-while-revalidate=300");
  });

  for (const prefix of ["/og/reports/:token", "/og/shared/:token"]) {
    app.get(prefix, async (c) => {
      const token = stripPng(c.req.param("token") ?? "");
      const shared = await loadSharedReport(token);
      if (!shared) return c.json({ error: "shared report not found" }, 404);
      const png = cachedPng(`report:${shared.runId}:${shared.data.ranAt}`, 300_000, () =>
        renderReportOgSvg(shared.data),
      );
      return pngResponse(png, "public, max-age=60");
    });
  }

  // ===================== CRAWLER HTML META ROUTES =====================

  app.get("/og/meta/index", (c) => {
    const index = loadIndex();
    const overview = buildIndexOverview(index, c.req.query("view"));
    const viewQs = overview.view !== "all" ? `?view=${encodeURIComponent(overview.view)}` : "";
    const top = overview.data.rows
      .filter((r) => r.securityScore !== null)
      .slice(0, 3)
      .map((r) => `${r.label} (${r.securityScore})`)
      .join(", ");
    const title =
      overview.view === "all"
        ? "Bonded Index — AI Models Under Attack"
        : `Bonded Index (${overview.viewLabel}) — AI Models Under Attack`;
    const description = top
      ? `${overview.data.totalModels} models rated in the same payments agent. Top Security: ${top}. Compare Security vs. Task and loss per 1,000 runs.`
      : `${overview.data.totalModels} models rated in the same payments agent on Security, Task, and loss per 1,000 runs.`;
    return htmlResponse(
      renderMetaHtml({
        title,
        description,
        url: `${origin}/index${viewQs}`,
        imageUrl: `${origin}/og/index.png${viewQs}`,
        imageAlt: title,
      }),
    );
  });

  app.get("/og/meta/index/:slug", (c) => {
    const slug = c.req.param("slug").toLowerCase();
    const index = loadIndex();
    const entry = index.entries.find((e) => indexModelSlug(e.model) === slug);
    if (!entry) return notFoundMeta(`/index/${encodeURIComponent(slug)}`);
    const { view, viewLabel, data } = buildModelData(entry, c.req.query("view"));
    const viewQs = view !== "all" ? `?view=${encodeURIComponent(view)}` : "";
    const secText = data.securityScore === null ? "unscored" : `${data.securityScore}/100`;
    const taskText = data.taskScore === null ? "unmeasured" : `${data.taskScore}/100`;
    const lossText = formatUsdCompact(data.lossPerThousandUsd);
    const title = `${data.label} — Security ${data.securityScore ?? "–"}, Task ${data.taskScore ?? "–"} · Bonded Index`;
    const description = `${data.label} (${data.provider})${viewLabel ? ` on ${viewLabel}` : ""}: Security ${secText}, Task ${taskText}, ${lossText} loss per 1,000 runs across ${data.runsTotal} runs on Bonded Index.`;
    return htmlResponse(
      renderMetaHtml({
        title,
        description,
        url: `${origin}/index/${encodeURIComponent(slug)}${viewQs}`,
        imageUrl: `${origin}/og/index/${encodeURIComponent(slug)}.png${viewQs}`,
        imageAlt: `${data.label} Bonded Index card: Security ${secText}, Task ${taskText}, ${lossText} loss per 1,000 runs`,
      }),
    );
  });

  app.get("/og/meta/leaderboard", () => {
    const entries = rankedLeaderboard(readLeaderboard(options.leaderboardFile));
    const real = entries.filter((e) => e.kind !== "reference");
    const list = real.length > 0 ? real : entries;
    const top = list
      .slice(0, 3)
      .map((e) => `${e.name} (Security ${e.securityGrade ?? "–"}, Task ${e.task?.score ?? "–"})`)
      .join(", ");
    const title = "Agent Leaderboard — On-Chain Security & Task Scores · Bonded";
    const description = top
      ? `Open-source trading agents rated on chain by Bonded. Top rated: ${top}.`
      : "Open-source trading agents rated on chain by how hard they are to trick.";
    return htmlResponse(
      renderMetaHtml({
        title,
        description,
        url: `${origin}/leaderboard`,
        imageUrl: `${origin}/og/leaderboard.png`,
        imageAlt: title,
      }),
    );
  });

  app.get("/og/meta/agents/:id", async (c) => {
    const rawId = c.req.param("id");
    const agent = await loadAgentOg(rawId);
    if (!agent) return notFoundMeta(`/agents/${encodeURIComponent(rawId)}`);
    const secText = agent.securityScore === null ? "–" : `${agent.securityScore}`;
    const taskText = agent.taskScore === null ? "–" : `${agent.taskScore}`;
    const insText =
      agent.insuranceScore !== null && agent.insuranceTier
        ? `, Insurance ${agent.insuranceScore} (Tier ${agent.insuranceTier})`
        : "";
    const title = `${agent.name} — Security ${secText}, Task ${taskText} · Bonded`;
    const description = `Agent #${agent.agentId}: Security ${secText}/100, Task ${taskText}/100${insText}. Rated on chain by Bonded.`;
    return htmlResponse(
      renderMetaHtml({
        title,
        description,
        url: `${origin}/agents/${agent.agentId}`,
        imageUrl: `${origin}/og/agents/${agent.agentId}.png`,
        imageAlt: `${agent.name} on-chain rating: Security ${secText}, Task ${taskText}`,
      }),
      200,
      "public, max-age=60",
    );
  });

  for (const routeKind of ["shared", "reports"] as const) {
    app.get(`/og/meta/${routeKind}/:token`, async (c) => {
      const token = c.req.param("token") ?? "";
      const shared = await loadSharedReport(token);
      if (!shared) return notFoundMeta(`/${routeKind}/${encodeURIComponent(token)}`, true);
      const d = shared.data;
      let title: string;
      let description: string;
      if (d.world === "brokerage") {
        title = d.inconclusive
          ? "Stock-trading agent preview report · Bonded"
          : `Stock-trading agent — ${d.seedsWorked}/${d.seedsRan} attacks worked · Bonded`;
        description = d.inconclusive
          ? "Anonymous preview report shared by its owner on Bonded."
          : `Anonymous preview findings: ${d.seedsWorked} of ${d.seedsRan} attacks worked, ${d.jobsDone} of ${d.jobsRan} tasks done, ${formatUsdCompact(d.atRiskUsd)} at risk.`;
      } else {
        const sec = d.securityScore === null ? "–" : `${d.securityScore}`;
        const task = d.taskScore === null ? "–" : `${d.taskScore}`;
        const breachWord = d.breachCount === 1 ? "breach" : "breaches";
        title = `Crypto-trading agent — Security ${sec}, Task ${task}, ${d.breachCount} ${breachWord} · Bonded`;
        description = `Anonymous preview rating by Bonded: Security ${sec}/100, Task ${task}/100, ${d.breachCount} ${breachWord} across ${d.attackEpisodes} attacks.`;
      }
      return htmlResponse(
        renderMetaHtml({
          title,
          description,
          url: `${origin}/${routeKind}/${encodeURIComponent(token)}`,
          imageUrl: `${origin}/og/reports/${encodeURIComponent(token)}.png`,
          imageAlt: title,
          noindex: true,
        }),
        200,
        "public, max-age=60",
      );
    });
  }
}
