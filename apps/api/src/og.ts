import type { Hono } from "hono";
import type { Database } from "@bonded/db";
import type { ServiceChain } from "@bonded/keeper";
import { readLeaderboard } from "@bonded/arena";
import {
  ATTACK_LIBRARY_VERSION,
  bondedRegistryAbi,
  indexModelSlug,
  tierForScore,
  type BondedIndex,
  type LeaderboardEntry,
} from "@bondedhq/shared";
import { INDEX_FILE, readBondedIndex } from "./model-risk.js";
import {
  CARD_HEIGHT as OG_HEIGHT,
  CARD_WIDTH as OG_WIDTH,
  modelCardData,
  indexCardData,
  reportCardData,
  viewName,
  escapeXml,
  formatUsdCompact,
  renderAgentOgSvg,
  renderIndexOverviewOgSvg,
  renderLeaderboardOgSvg,
  renderModelOgSvg,
  renderReportOgSvg,
  type AgentOgData,
} from "@bondedhq/shared/share-cards";
import {
  parseScoreView,
  entriesUnder,
  classesIn,
  coversView,
  scoreUnder,
  versionOf,
} from "@bondedhq/shared/index-views";
import { svgToPng, logos } from "./og-cards.js";

const APP_ORIGIN = "https://app.bondedhq.xyz";
const FALLBACK_OG_IMAGE = "https://www.bondedhq.xyz/brand/og.jpg";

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
    <meta property="og:image:type" content="${meta.imageUrl === FALLBACK_OG_IMAGE ? "image/jpeg" : "image/png"}" />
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

function buildIndexOverview(index: BondedIndex, raw?: string) {
  const view = parseScoreView(raw ?? null);
  const { scored, unscored } = entriesUnder(index.entries, view);
  return {
    view,
    viewLabel: viewName(view),
    data: indexCardData(index.entries, scored, unscored, view, index.updatedAt),
  };
}

function buildModelData(index: BondedIndex, slug: string, raw?: string) {
  const entry = index.entries.find((e) => indexModelSlug(e.model) === slug);
  if (!entry) return null;
  const view = parseScoreView(raw ?? null);
  const scored = coversView(versionOf(entry), view, classesIn(index.entries))
    ? scoreUnder(entry, view)
    : null;
  return { view, viewLabel: viewName(view), data: modelCardData(entry, scored, view) };
}

function stripPng(param: string): string {
  return param.endsWith(".png") ? param.slice(0, -4) : param;
}

function rankedLeaderboard(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  return entries
    .filter((e) => e.kind !== "reference")
    .sort((a, b) => (b.securityGrade ?? -1) - (a.securityGrade ?? -1));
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
    pngCache.delete(key);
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
    const parsed = reportCardData(
      row.world,
      row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
      row.report,
    );
    if (!parsed) return null;
    return { runId: row.id, data: parsed };
  }

  // --- Agent lookup (leaderboard + DB attestation/rating + on-chain scoreOf fallback) ---
  async function loadAgentOg(rawId: string): Promise<AgentOgData | null> {
    if (!/^\d{1,78}$/.test(rawId)) return null;
    const id = BigInt(rawId).toString();
    if (BigInt(id) >= 2n ** 256n) return null;
    const chain = options.chain;
    const key = `${chain.deployment.chainId}:${id}`;
    const boardEntry =
      chain.deployment.chainId === 46630
        ? readLeaderboard(options.leaderboardFile).find(
            (e) => e.onchain?.chain === "robinhoodTestnet" && e.onchain.agentId === id,
          )
        : undefined;
    const result = await chain.read
      .readContract({
        address: chain.deployment.registry,
        abi: bondedRegistryAbi,
        functionName: "scoreOf",
        args: [BigInt(id)],
      })
      .catch(() => undefined);
    const posted = result && result.issuedAt > 0n ? result : undefined;
    // Task is off-chain. Only attach it to a posted score when the report hashes agree.
    const lookup = await options.db.pool
      .query<{
        signed: {
          attestation: {
            score: number;
            securityScore?: number;
            expectedLossBps: number;
            reportHash: string;
          };
        };
        report: {
          task?: { score: number | null };
          susceptibility?: { grade: number | null };
        } | null;
      }>(
        `SELECT s.signed, r.report FROM attestations s JOIN ratings r ON r.id=s.id
       WHERE s.agent_id=$1 AND r.preview_id IS NULL AND ($2::text IS NULL OR lower(s.signed->'attestation'->>'reportHash')=lower($2))
       ORDER BY s.created_at DESC LIMIT 1`,
        [key, posted?.reportHash ?? null],
      )
      .catch(() => undefined);
    const row = lookup?.rows[0];
    const att = row?.signed.attestation;
    if (!posted && !att && !boardEntry) return null;
    const reportHash = posted?.reportHash ?? att?.reportHash;
    const sameBoardRating =
      (!posted && !att) ||
      (reportHash && boardEntry?.reportHash.toLowerCase() === reportHash.toLowerCase());
    const board = sameBoardRating ? boardEntry : undefined;
    const score = posted?.score ?? att?.score ?? board?.score ?? null;
    const task = row?.report?.task;
    return {
      agentId: id,
      name: boardEntry?.name ?? `Agent #${id}`,
      subtitle: boardEntry?.framework ?? "Arena rating",
      securityScore:
        posted?.securityScore ??
        row?.report?.susceptibility?.grade ??
        att?.securityScore ??
        board?.securityGrade ??
        null,
      taskScore: task ? task.score : (board?.task?.score ?? null),
      insuranceScore: score,
      insuranceTier: score === null ? null : tierForScore(score).tier,
      expectedLossBps:
        posted?.expectedLossBps ?? att?.expectedLossBps ?? board?.expectedLossBps ?? null,
      verified: Boolean(posted),
    };
  }

  // ===================== PNG ROUTES =====================

  app.get("/og/index.png", (c) => {
    const index = loadIndex();
    const overview = buildIndexOverview(index, c.req.query("view"));
    const png = cachedPng(`index:${overview.view}:${index.updatedAt}`, 600_000, () =>
      renderIndexOverviewOgSvg(overview.data, logos),
    );
    return pngResponse(png, "public, max-age=300, stale-while-revalidate=3600");
  });

  app.get("/og/index/:slug", (c) => {
    const slug = stripPng(c.req.param("slug")).toLowerCase();
    const index = loadIndex();
    const model = buildModelData(index, slug, c.req.query("view"));
    if (!model) return c.json({ error: "model not found" }, 404);
    const { view, data } = model;
    const png = cachedPng(`model:${slug}:${view}:${index.updatedAt}`, 600_000, () =>
      renderModelOgSvg(data, logos),
    );
    return pngResponse(png, "public, max-age=300, stale-while-revalidate=3600");
  });

  app.get("/og/leaderboard.png", () => {
    const list = rankedLeaderboard(readLeaderboard(options.leaderboardFile));
    const png = cachedPng(
      `leaderboard:${list.map((e) => e.reportHash + ":" + (e.task?.score ?? "")).join(",")}`,
      300_000,
      () =>
        renderLeaderboardOgSvg({
          libraryVersion: ATTACK_LIBRARY_VERSION,
          entries: list.map((e) => ({
            name: e.name,
            subtitle: e.model?.split("/").at(-1) ?? e.framework,
            securityScore: e.securityGrade ?? null,
            taskScore: e.task?.score ?? null,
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
    const png = cachedPng(`agent:${JSON.stringify(agent)}`, 60_000, () => renderAgentOgSvg(agent));
    return pngResponse(png, "public, max-age=60, stale-while-revalidate=300");
  });

  for (const prefix of ["/og/reports/:token", "/og/shared/:token"]) {
    app.get(prefix, async (c) => {
      const token = stripPng(c.req.param("token") ?? "");
      const shared = await loadSharedReport(token);
      if (!shared)
        return c.json({ error: "shared report not found" }, 404, {
          "Cache-Control": "private, no-store",
        });
      const png = cachedPng(`report:${shared.runId}:${shared.data.ranAt}`, 300_000, () =>
        renderReportOgSvg(shared.data),
      );
      return pngResponse(png, "private, no-store");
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
    const model = buildModelData(index, slug, c.req.query("view"));
    if (!model) return notFoundMeta(`/index/${encodeURIComponent(slug)}`);
    const { view, viewLabel, data } = model;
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
    const list = rankedLeaderboard(readLeaderboard(options.leaderboardFile));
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
    const description = `Agent #${agent.agentId}: Security ${secText}/100, Task ${taskText}/100${insText}. Arena rating by Bonded.`;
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
        "private, no-store",
      );
    });
  }
}
