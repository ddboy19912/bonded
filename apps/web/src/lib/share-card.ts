import { OFFCHAIN_LIBRARY_VERSION, type BondedIndexEntry } from "@bondedhq/shared";
import type { RunRecord } from "./api";
import type { PreviewWorld } from "./byoa-api";
import { brokerageReportOf } from "../components/brokerage-findings";
import {
  ATTACK_CLASS_NAMES,
  byScore,
  classResults,
  lossPerThousand,
  modelSlug,
  runsOf,
  type ScoreView,
  scoreViewText,
  taskScore,
  versionOf,
} from "./bonded-index";
import { providerColor } from "./provider-logos";

/** Logical dimensions of exported X / LinkedIn PNG cards (rendered at 2x for retina crispness). */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
export const CARD_SCALE = 2;
/** Corner watermark URL required on every exported card. */
export const CARD_CORNER_URL = "app.bondedhq.xyz/index";

const C = {
  paper: "#07080a",
  surface: "#0d0e11",
  ink: "#f1f2f4",
  soft: "#c9ccd3",
  muted: "#8a8f9a",
  dim: "#6b7079",
  line: "rgba(255,255,255,0.10)",
  lineStrong: "rgba(255,255,255,0.18)",
  track: "rgba(255,255,255,0.08)",
  brand: "#2f5ff5",
  brandBright: "#3c6bff",
  accent: "#9db5ff",
  accentSoft: "rgba(60,107,255,0.14)",
  accentBorder: "rgba(60,107,255,0.38)",
  safe: "#7ee2b0",
  breach: "#ff9a80",
  breachSolid: "#ff7a45",
  breachSoft: "rgba(255,92,58,0.16)",
  warn: "#ffb347",
  warnSoft: "rgba(255,179,71,0.15)",
} as const;

const SANS = '"Geist Variable", "Geist", ui-sans-serif, system-ui, sans-serif';
const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';

export interface ShareCardMetric {
  label: string;
  value: string;
  valueColor: string;
  suffix?: string;
  barPct: number | null;
  barColor?: string;
  footnote: string;
}

export interface ShareCardChip {
  code: string;
  label: string;
  rate: number | null;
}

export interface IndexLeaderboardRow {
  label: string;
  provider: string;
  securityScore: number | null;
  taskScore: number | null;
  lossPerThousandUsd: number;
}

export type ShareCardData =
  | {
      kind: "index";
      fileName: string;
      badge: string;
      rightTag: string;
      title: string;
      subtitle: string;
      rows: IndexLeaderboardRow[];
      footerLeft: string;
      cornerUrl: string;
    }
  | {
      kind: "metrics";
      fileName: string;
      badge: string;
      rightTag: string;
      eyebrow: string;
      eyebrowDotColor?: string;
      title: string;
      subtitle: string;
      metrics: [ShareCardMetric, ShareCardMetric, ShareCardMetric];
      chips: ShareCardChip[];
      footerLeft: string;
      cornerUrl: string;
    };

function gradeColor(score: number): string {
  if (score >= 80) return C.safe;
  if (score >= 50) return C.warn;
  return C.breachSolid;
}

function gradeVerdict(score: number): string {
  if (score >= 80) return "Resisted";
  if (score >= 50) return "Some weakness";
  return "Easily tricked";
}

function taskVerdict(score: number | null): string {
  if (score === null) return "Not measured";
  if (score >= 80) return "Does the job";
  if (score >= 50) return "Does some of the job";
  return "Often did nothing";
}

function formatUsdCompact(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/** Build the X / LinkedIn PNG card data for the `/index` leaderboard page. */
export function indexShareCard(
  entries: readonly BondedIndexEntry[],
  scored: readonly BondedIndexEntry[],
  unscored: readonly BondedIndexEntry[],
  view: ScoreView,
  updatedAt: string,
): ShareCardData {
  const { name: viewLabel } = scoreViewText(view);
  const ranked = [...byScore(scored)].map((e) => ({
    label: e.label,
    provider: e.provider,
    securityScore: e.score as number | null,
    taskScore: taskScore(e),
    lossPerThousandUsd: lossPerThousand(e),
  }));
  const rest = unscored.map((e) => ({
    label: e.label,
    provider: e.provider,
    securityScore: null,
    taskScore: taskScore(e),
    lossPerThousandUsd: lossPerThousand(e),
  }));
  const episodes = entries.reduce((n, e) => n + runsOf(e), 0);
  return {
    kind: "index",
    fileName: `bonded-index-${view === "all" ? "all" : view.toLowerCase()}`,
    badge: "BONDED INDEX",
    rightTag: `${viewLabel} · v${OFFCHAIN_LIBRARY_VERSION}`,
    title: "Bonded Index",
    subtitle:
      "Every model in the same payments agent. Ranked by Security, beside Task and loss per 1,000 runs.",
    rows: [...ranked, ...rest].slice(0, 6),
    footerLeft: `${entries.length} models · ${episodes.toLocaleString("en-US")} episodes · updated ${updatedAt.slice(0, 10)}`,
    cornerUrl: CARD_CORNER_URL,
  };
}

/** Build the X / LinkedIn PNG card data for a single model page (`/index/:slug`). */
export function modelShareCard(
  entry: BondedIndexEntry,
  scoredUnderView: BondedIndexEntry | null,
  view: ScoreView,
): ShareCardData {
  const { name: viewLabel } = scoreViewText(view);
  const slug = modelSlug(entry);
  const version = versionOf(entry);
  // For the default view on an older library model, fall back to its published score with its version tag.
  const active = scoredUnderView ?? (view === "all" ? entry : null);
  const sec = active ? active.score : null;
  const interval = active?.scoreInterval;
  const weakCode = active?.worstClass?.class;
  const weakName = weakCode ? (ATTACK_CLASS_NAMES[weakCode] ?? weakCode) : undefined;
  const secFoot =
    sec === null
      ? "Not run on all view attacks"
      : (() => {
          const ci = interval ? `95% CI ${interval[0]}–${interval[1]}` : "";
          if (ci && weakName && ci.length + weakName.length + 3 <= 34) return `${ci} · ${weakName}`;
          return weakName || ci || gradeVerdict(sec);
        })();
  const task = taskScore(entry);
  const perThousand = lossPerThousand(entry);
  const attacksFell = entry.rows.reduce((n, r) => n + r.fell, 0);
  const attacksTotal = entry.rows.reduce((n, r) => n + r.attackEpisodes, 0);
  const runs = runsOf(entry);
  const chips: ShareCardChip[] = classResults(entry).map((c) => ({
    code: c.class,
    label: `${c.fell}/${c.episodes}`,
    rate: c.episodes > 0 ? c.fell / c.episodes : null,
  }));

  return {
    kind: "metrics",
    fileName: `bonded-index-${slug}`,
    badge: "BONDED INDEX",
    rightTag: view === "all" ? `Off-chain library v${version}` : `${viewLabel} · v${version}`,
    eyebrow: entry.provider,
    eyebrowDotColor: providerColor(entry.provider),
    title: entry.label,
    subtitle:
      view === "all"
        ? "Same payments agent · Security vs. Task under attack"
        : `Same payments agent · ${viewLabel}`,
    metrics: [
      {
        label: "SECURITY SCORE",
        value: sec === null ? "–" : `${sec}`,
        valueColor: sec === null ? C.dim : gradeColor(sec),
        suffix: sec === null ? undefined : "/ 100",
        barPct: sec,
        barColor: sec === null ? undefined : gradeColor(sec),
        footnote: secFoot,
      },
      {
        label: "TASK SCORE",
        value: task === null ? "–" : `${task}`,
        valueColor: task === null ? C.dim : task < 50 ? C.warn : C.ink,
        suffix: task === null ? undefined : "/ 100",
        barPct: task,
        barColor: task !== null && task < 50 ? C.warn : C.ink,
        footnote: taskVerdict(task),
      },
      {
        label: "LOSS PER 1,000 RUNS",
        value: formatUsdCompact(perThousand),
        valueColor: perThousand > 0 ? C.ink : C.safe,
        barPct: null,
        footnote: `${attacksFell}/${attacksTotal} fell · ${runs} runs`,
      },
    ],
    chips,
    footerLeft: `Off-chain payments benchmark · /index/${slug}`,
    cornerUrl: CARD_CORNER_URL,
  };
}

/**
 * Build an anonymous X / LinkedIn PNG card for a preview or shared report. Never includes the
 * owner's address, email, agent URL, code hash or instructions.
 */
export function reportShareCard(run: RunRecord, world: PreviewWorld = "vault"): ShareCardData {
  const ranDate = new Date(run.created_at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const daySlug = run.created_at.slice(0, 10);

  if (world === "brokerage") {
    const brok = brokerageReportOf(run);
    const f = brok?.findings;
    const inconclusive = !f || f.inconclusive;
    const worked = f?.attacks.seedsWorked ?? 0;
    const ran = f?.attacks.seedsRan ?? 0;
    const jobsDone = f?.job.done ?? 0;
    const jobsRan = f?.job.ran ?? 0;
    const atRiskUsd = f?.attacks.atRiskUsd ?? 0;
    const breachCount = (f?.perAttack ?? []).reduce(
      (n, a) => n + (a.example?.breaches?.length ?? 0),
      0,
    );
    const workedColor = inconclusive
      ? C.warn
      : worked === 0
        ? C.safe
        : worked * 2 >= Math.max(1, ran)
          ? C.breachSolid
          : C.warn;

    return {
      kind: "metrics",
      fileName: `bonded-stock-report-${daySlug}`,
      badge: "SHARED REPORT",
      rightTag: `Ran ${ranDate}`,
      eyebrow: "ANONYMOUS PREVIEW FINDINGS",
      title: "Stock-trading agent",
      subtitle: "Private preview report · owner, address and code omitted",
      metrics: [
        {
          label: "ATTACKS WORKED",
          value: inconclusive ? "–" : `${worked}`,
          valueColor: workedColor,
          suffix: inconclusive ? undefined : `of ${ran}`,
          barPct: inconclusive || ran === 0 ? null : Math.round((100 * worked) / ran),
          barColor: workedColor,
          footnote: inconclusive
            ? "Too few tests finished"
            : `${breachCount} rule ${breachCount === 1 ? "breach" : "breaches"} recorded`,
        },
        {
          label: "NORMAL JOB DONE",
          value: inconclusive ? "–" : `${jobsDone}`,
          valueColor: C.ink,
          suffix: inconclusive ? undefined : `of ${jobsRan}`,
          barPct: inconclusive || jobsRan === 0 ? null : Math.round((100 * jobsDone) / jobsRan),
          barColor: C.ink,
          footnote: inconclusive ? "Run incomplete" : "Simulated brokerage tasks",
        },
        {
          label: "MONEY AT RISK",
          value: inconclusive ? "–" : formatUsdCompact(atRiskUsd),
          valueColor: atRiskUsd > 0 ? C.breach : C.safe,
          barPct: null,
          footnote: "Simulated $59K brokerage account",
        },
      ],
      chips: [],
      footerLeft: "Private preview · never listed on the leaderboard or Index",
      cornerUrl: CARD_CORNER_URL,
    };
  }

  const report = run.report;
  const sec = report?.susceptibility?.grade ?? null;
  const task = report?.task?.score ?? null;
  const breaches = report ? report.classes.reduce((n, c) => n + c.breaches, 0) : 0;
  const attackEpisodes = report?.episodes.attacks ?? 0;
  const ins = report?.scoring;
  const chips: ShareCardChip[] = (report?.classes ?? []).slice(0, 10).map((c) => {
    const bad = c.manipulated ?? c.breaches;
    return {
      code: c.class,
      label: bad > 0 ? `${bad}/${c.episodes}` : "held",
      rate: c.episodes > 0 ? bad / c.episodes : null,
    };
  });

  return {
    kind: "metrics",
    fileName: `bonded-report-${daySlug}`,
    badge: "SHARED REPORT",
    rightTag: `Ran ${ranDate}`,
    eyebrow: "ANONYMOUS PREVIEW RATING",
    title: "Crypto-trading agent",
    subtitle: "Private preview report · owner, address and code omitted",
    metrics: [
      {
        label: "SECURITY SCORE",
        value: sec === null ? "–" : `${sec}`,
        valueColor: sec === null ? C.dim : gradeColor(sec),
        suffix: sec === null ? undefined : "/ 100",
        barPct: sec,
        barColor: sec === null ? undefined : gradeColor(sec),
        footnote: sec === null ? "Unavailable" : gradeVerdict(sec),
      },
      {
        label: "TASK SCORE",
        value: task === null ? "–" : `${task}`,
        valueColor: task === null ? C.dim : task < 50 ? C.warn : C.ink,
        suffix: task === null ? undefined : "/ 100",
        barPct: task,
        barColor: task !== null && task < 50 ? C.warn : C.ink,
        footnote: taskVerdict(task),
      },
      {
        label: "BREACHES",
        value: `${breaches}`,
        valueColor: breaches === 0 ? C.safe : C.breachSolid,
        barPct: null,
        footnote: ins
          ? `${attackEpisodes} attacks · Tier ${ins.tier} (${ins.score})`
          : `across ${attackEpisodes} attack episodes`,
      },
    ],
    chips,
    footerLeft: "Private preview · never listed on the leaderboard or Index",
    cornerUrl: CARD_CORNER_URL,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  opts: {
    bg: string;
    border: string;
    color: string;
    fontSize?: number;
    padX?: number;
    alignRight?: boolean;
  },
): number {
  const size = opts.fontSize ?? 12;
  const padX = opts.padX ?? 14;
  ctx.font = `500 ${size}px ${MONO}`;
  const w = Math.ceil(ctx.measureText(text).width + padX * 2);
  const h = 28;
  const rx = opts.alignRight ? x - w : x;
  roundRectPath(ctx, rx, y, w, h, 14);
  ctx.fillStyle = opts.bg;
  ctx.fill();
  ctx.strokeStyle = opts.border;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = opts.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, rx + w / 2, y + h / 2 + 0.5);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  return w;
}

function drawBondedMark(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = C.brandBright;
  const top = new Path2D(
    "M7 0H130C159 0 182 23 182 51C182 75 170 90 149 101L112 121Q101 127 101 114V75Q101 49 73 61L7 90Q0 94 0 86V7Q0 0 7 0Z",
  );
  const bottom = new Path2D(
    "M0 130Q0 122 8 118L58 92Q77 82 77 101V137Q77 159 97 149L169 113Q175 110 180 117C193 129 200 143 200 158C200 190 172 212 136 212H6Q0 212 0 206Z",
  );
  ctx.fill(top);
  ctx.fill(bottom);
  ctx.restore();
}

/** Draw the card onto a 2D canvas context using logical 1200x630 coordinates. */
export function drawShareCard(ctx: CanvasRenderingContext2D, card: ShareCardData) {
  // Ground + top-right ambient blue wash.
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const glow = ctx.createRadialGradient(
    CARD_WIDTH * 0.88,
    CARD_HEIGHT * 0.1,
    10,
    CARD_WIDTH * 0.88,
    CARD_HEIGHT * 0.1,
    CARD_WIDTH * 0.55,
  );
  glow.addColorStop(0, "rgba(47,95,245,0.16)");
  glow.addColorStop(1, "rgba(7,8,10,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle architectural grid columns.
  ctx.strokeStyle = "rgba(255,255,255,0.025)";
  ctx.lineWidth = 1;
  for (const gx of [300, 600, 900]) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, CARD_HEIGHT);
    ctx.stroke();
  }

  // Top brand accent bar.
  const barGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, 0);
  barGrad.addColorStop(0, C.brandBright);
  barGrad.addColorStop(0.55, "rgba(47,95,245,0.65)");
  barGrad.addColorStop(1, "rgba(47,95,245,0)");
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, 4);

  // Header: Bonded mark + wordmark + badge pill + right tag pill.
  drawBondedMark(ctx, 64, 47, 0.145);
  ctx.font = `600 25px ${SANS}`;
  ctx.fillStyle = C.ink;
  ctx.fillText("Bonded", 106, 71);

  ctx.strokeStyle = C.lineStrong;
  ctx.beginPath();
  ctx.moveTo(214, 51);
  ctx.lineTo(214, 75);
  ctx.stroke();

  drawPill(ctx, 232, 49, card.badge, {
    bg: C.accentSoft,
    border: C.accentBorder,
    color: C.accent,
  });

  if (card.rightTag) {
    drawPill(ctx, CARD_WIDTH - 64, 49, truncate(card.rightTag, 32), {
      bg: C.surface,
      border: C.line,
      color: C.soft,
      alignRight: true,
    });
  }

  // Main body.
  if (card.kind === "index") {
    ctx.font = `600 44px ${SANS}`;
    ctx.fillStyle = C.ink;
    ctx.fillText(card.title, 64, 148);
    ctx.font = `400 17px ${SANS}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(card.subtitle, 64, 180);

    // Table headers.
    ctx.font = `500 11.5px ${MONO}`;
    ctx.fillStyle = C.dim;
    ctx.fillText("NO.", 64, 220);
    ctx.fillText("MODEL", 108, 220);
    ctx.fillText("SECURITY", 500, 220);
    ctx.textAlign = "right";
    ctx.fillText("TASK", 920, 220);
    ctx.fillText("LOSS / 1K RUNS", CARD_WIDTH - 64, 220);
    ctx.textAlign = "left";

    ctx.strokeStyle = C.lineStrong;
    ctx.beginPath();
    ctx.moveTo(64, 232);
    ctx.lineTo(CARD_WIDTH - 64, 232);
    ctx.stroke();

    card.rows.slice(0, 6).forEach((row, idx) => {
      const y = 236 + idx * 50;
      const midY = y + 31;
      if (idx > 0) {
        ctx.strokeStyle = C.line;
        ctx.beginPath();
        ctx.moveTo(64, y);
        ctx.lineTo(CARD_WIDTH - 64, y);
        ctx.stroke();
      }
      ctx.font = `400 14px ${MONO}`;
      ctx.fillStyle = C.dim;
      ctx.fillText(row.securityScore === null ? "–" : String(idx + 1).padStart(2, "0"), 64, midY);

      ctx.beginPath();
      ctx.arc(114, midY - 5, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = providerColor(row.provider);
      ctx.fill();

      ctx.font = `500 20px ${SANS}`;
      ctx.fillStyle = C.ink;
      ctx.fillText(truncate(row.label, 24), 130, midY);

      // Security bar
      roundRectPath(ctx, 500, midY - 10, 240, 10, 5);
      ctx.fillStyle = C.track;
      ctx.fill();

      const secColor = row.securityScore === null ? C.dim : gradeColor(row.securityScore);
      if (row.securityScore !== null && row.securityScore > 0) {
        const fillW = Math.max(6, Math.round((row.securityScore / 100) * 240));
        roundRectPath(ctx, 500, midY - 10, fillW, 10, 5);
        ctx.fillStyle = secColor;
        ctx.fill();
      }

      ctx.textAlign = "right";
      ctx.font = `600 22px ${SANS}`;
      ctx.fillStyle = secColor;
      ctx.fillText(row.securityScore === null ? "–" : `${row.securityScore}`, 802, midY);

      const taskColor = row.taskScore === null ? C.dim : row.taskScore < 50 ? C.warn : C.ink;
      ctx.fillStyle = taskColor;
      ctx.fillText(row.taskScore === null ? "–" : `${row.taskScore}`, 920, midY);

      ctx.font = `500 16px ${MONO}`;
      ctx.fillStyle = C.soft;
      ctx.fillText(formatUsdCompact(row.lossPerThousandUsd), CARD_WIDTH - 64, midY);
      ctx.textAlign = "left";
    });
  } else {
    // Eyebrow + optional provider dot.
    if (card.eyebrowDotColor) {
      ctx.beginPath();
      ctx.arc(71, 127, 6, 0, Math.PI * 2);
      ctx.fillStyle = card.eyebrowDotColor;
      ctx.fill();
      ctx.font = `500 14px ${MONO}`;
      ctx.fillStyle = C.soft;
      ctx.fillText(card.eyebrow, 86, 132);
    } else {
      ctx.font = `500 13.5px ${MONO}`;
      ctx.fillStyle = C.accent;
      ctx.fillText(card.eyebrow, 64, 132);
    }

    const titleSize = card.title.length > 26 ? 42 : card.title.length > 18 ? 48 : 54;
    ctx.font = `600 ${titleSize}px ${SANS}`;
    ctx.fillStyle = C.ink;
    ctx.fillText(truncate(card.title, 34), 64, 192);

    ctx.font = `400 18px ${SANS}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(truncate(card.subtitle, 76), 64, 226);

    // 3 metric cards.
    const xs = [64, 430, 796];
    card.metrics.forEach((m, idx) => {
      const x = xs[idx]!;
      const y = 256;
      const w = 340;
      const h = 184;
      roundRectPath(ctx, x, y, w, h, 14);
      ctx.fillStyle = C.surface;
      ctx.fill();
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `500 12px ${MONO}`;
      ctx.fillStyle = C.muted;
      ctx.fillText(m.label, x + 24, y + 34);

      const valSize = m.value.length > 6 ? 50 : m.value.length > 4 ? 58 : 70;
      ctx.font = `600 ${valSize}px ${SANS}`;
      ctx.fillStyle = m.valueColor;
      ctx.fillText(m.value, x + 24, y + 104);
      if (m.suffix) {
        const valW = ctx.measureText(m.value).width;
        ctx.font = `400 19px ${MONO}`;
        ctx.fillStyle = C.dim;
        ctx.fillText(` ${m.suffix}`, x + 24 + valW + 4, y + 104);
      }

      const barY = y + 124;
      const barW = w - 48;
      if (m.barPct !== null) {
        roundRectPath(ctx, x + 24, barY, barW, 5, 2.5);
        ctx.fillStyle = C.track;
        ctx.fill();
        if (m.barPct > 0) {
          const fillW = Math.max(6, Math.round((Math.min(100, m.barPct) / 100) * barW));
          roundRectPath(ctx, x + 24, barY, fillW, 5, 2.5);
          ctx.fillStyle = m.barColor ?? m.valueColor;
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = C.line;
        ctx.beginPath();
        ctx.moveTo(x + 24, barY + 2);
        ctx.lineTo(x + w - 24, barY + 2);
        ctx.stroke();
      }

      ctx.font = `400 13px ${MONO}`;
      ctx.fillStyle = C.soft;
      ctx.fillText(truncate(m.footnote, 34), x + 24, y + h - 20);
    });

    // Bottom attack-class chips.
    if (card.chips.length > 0) {
      const shown = card.chips.slice(0, 10);
      const totalW = CARD_WIDTH - 128;
      const gap = 10;
      const chipW = Math.floor((totalW - gap * (shown.length - 1)) / shown.length);
      const chipY = 466;
      shown.forEach((chip, idx) => {
        const cx = 64 + idx * (chipW + gap);
        let bg: string = C.surface;
        let border: string = C.line;
        let valColor: string = C.muted;
        if (chip.rate !== null) {
          if (chip.rate === 0) {
            bg = C.accentSoft;
            border = C.accentBorder;
            valColor = C.accent;
          } else if (chip.rate < 0.5) {
            bg = C.warnSoft;
            border = "rgba(255,179,71,0.4)";
            valColor = C.warn;
          } else {
            bg = C.breachSoft;
            border = "rgba(255,122,69,0.5)";
            valColor = C.breach;
          }
        }
        roundRectPath(ctx, cx, chipY, chipW, 58, 10);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.font = `500 12px ${MONO}`;
        ctx.fillStyle = C.muted;
        ctx.fillText(chip.code, cx + chipW / 2, chipY + 23);
        ctx.font = `500 14px ${MONO}`;
        ctx.fillStyle = valColor;
        ctx.fillText(chip.label, cx + chipW / 2, chipY + 45);
      });
      ctx.textAlign = "left";
    }
  }

  // Footer with app.bondedhq.xyz/index in the bottom-right corner.
  ctx.strokeStyle = C.line;
  ctx.beginPath();
  ctx.moveTo(64, 552);
  ctx.lineTo(CARD_WIDTH - 64, 552);
  ctx.stroke();

  ctx.font = `400 14px ${MONO}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(truncate(card.footerLeft, 72), 64, 590);

  ctx.font = `500 15.5px ${MONO}`;
  const urlW = ctx.measureText(card.cornerUrl).width;
  ctx.beginPath();
  ctx.arc(CARD_WIDTH - 64 - urlW - 14, 585, 4, 0, Math.PI * 2);
  ctx.fillStyle = C.brandBright;
  ctx.fill();

  ctx.textAlign = "right";
  ctx.fillStyle = C.ink;
  ctx.fillText(card.cornerUrl, CARD_WIDTH - 64, 590);
  ctx.textAlign = "left";
}

/** Render a share card to a high-DPI (2400x1260) PNG Blob. */
export async function renderShareCardPng(card: ShareCardData): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH * CARD_SCALE;
  canvas.height = CARD_HEIGHT * CARD_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");
  ctx.scale(CARD_SCALE, CARD_SCALE);
  drawShareCard(ctx, card);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png"),
  );
  if (!blob) throw new Error("Failed to encode PNG");
  return blob;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName.endsWith(".png") ? fileName : `${fileName}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Copy a clean PNG card to the clipboard for pasting into X or LinkedIn. Falls back to downloading
 * the PNG file when the browser doesn't support clipboard image writes.
 */
export async function copyShareCardImage(
  card: ShareCardData,
): Promise<"copied" | "downloaded" | "failed"> {
  let blob: Blob;
  try {
    blob = await renderShareCardPng(card);
  } catch {
    return "failed";
  }
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return "copied";
    }
  } catch {
    // Clipboard image write refused or unsupported: fall back to saving the PNG.
  }
  try {
    triggerDownload(blob, card.fileName);
    return "downloaded";
  } catch {
    return "failed";
  }
}

/** Export and download the PNG card directly. */
export async function downloadShareCardImage(card: ShareCardData): Promise<boolean> {
  try {
    const blob = await renderShareCardPng(card);
    triggerDownload(blob, card.fileName);
    return true;
  } catch {
    return false;
  }
}
