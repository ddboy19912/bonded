import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

const require = createRequire(import.meta.url);

/** Standard Open Graph / X summary_large_image card size. */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** Bonded dark editorial palette (mirrors apps/web/src/index.css). */
const C = {
  paper: "#07080a",
  surface: "#0d0e11",
  raised: "#141519",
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
  safeSoft: "rgba(76,195,138,0.14)",
  breach: "#ff9a80",
  breachSolid: "#ff7a45",
  breachSoft: "rgba(255,92,58,0.16)",
  warn: "#ffb347",
  warnSoft: "rgba(255,179,71,0.15)",
} as const;

const PROVIDER_COLORS: Record<string, string> = {
  Anthropic: "#e07a5a",
  Meta: "#1a8cff",
  DeepSeek: "#5b78ff",
  Qwen: "#7c5cf0",
  "Z.ai": "#e4e6ea",
};

const SANS = "Geist";
const MONO = "Geist Mono";

let cachedFontFiles: string[] | undefined;

/** Static Geist Sans and Geist Mono TTF files shipped by the `geist` package. */
function fontFiles(): string[] {
  if (cachedFontFiles) return cachedFontFiles;
  const fontsDir = join(dirname(require.resolve("geist/font")), "fonts");
  cachedFontFiles = [
    join(fontsDir, "geist-sans", "Geist-Regular.ttf"),
    join(fontsDir, "geist-sans", "Geist-Medium.ttf"),
    join(fontsDir, "geist-sans", "Geist-SemiBold.ttf"),
    join(fontsDir, "geist-sans", "Geist-Bold.ttf"),
    join(fontsDir, "geist-mono", "GeistMono-Regular.ttf"),
    join(fontsDir, "geist-mono", "GeistMono-Medium.ttf"),
  ];
  return cachedFontFiles;
}

/** Rasterizes a 1200x630 SVG card into a PNG buffer using bundled Geist fonts. */
export function svgToPng(svg: string): Uint8Array {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: OG_WIDTH },
    font: {
      fontFiles: fontFiles(),
      loadSystemFonts: false,
      defaultFontFamily: SANS,
    },
  });
  return resvg.render().asPng();
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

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

export function formatUsdCompact(n: number): string {
  if (n >= 1000) {
    return `$${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  }
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function providerColor(provider: string): string {
  return PROVIDER_COLORS[provider] ?? C.muted;
}

function tierColors(score: number): { text: string; bg: string; border: string } {
  if (score >= 80) return { text: C.safe, bg: C.safeSoft, border: "rgba(126,226,176,0.35)" };
  if (score >= 55) return { text: C.warn, bg: C.warnSoft, border: "rgba(255,179,71,0.35)" };
  return { text: C.breach, bg: C.breachSoft, border: "rgba(255,154,128,0.40)" };
}

function pillWidth(text: string, charPx = 8.4, pad = 28): number {
  return Math.round(text.length * charPx + pad);
}

/** Shared outer frame: dark ground, subtle top blue bar, Bonded header, and corner URL footer. */
function cardShell(opts: {
  badge: string;
  rightTag?: string;
  footerLeft: string;
  footerRight: string;
  body: string;
}): string {
  const badgeW = pillWidth(opts.badge, 8.2, 28);
  const rightTag = opts.rightTag ? truncate(opts.rightTag, 32) : "";
  const rightW = rightTag ? pillWidth(rightTag, 8.0, 28) : 0;
  const rightX = OG_WIDTH - 64 - rightW;

  // Vertical hairline grid lines at subtle opacity for architectural structure.
  const gridLines = [300, 600, 900]
    .map(
      (x) =>
        `<line x1="${x}" y1="0" x2="${x}" y2="${OG_HEIGHT}" stroke="rgba(255,255,255,0.025)" stroke-width="1"/>`,
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}">
  <defs>
    <radialGradient id="glow" cx="88%" cy="10%" r="55%">
      <stop offset="0%" stop-color="#2f5ff5" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#07080a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="topBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#3c6bff"/>
      <stop offset="55%" stop-color="#2f5ff5" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="#2f5ff5" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${C.paper}"/>
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#glow)"/>
  ${gridLines}
  <rect x="0" y="0" width="${OG_WIDTH}" height="4" fill="url(#topBar)"/>

  <!-- Header -->
  <g transform="translate(64, 46)">
    <!-- Bonded geometric B mark -->
    <g transform="translate(0, 1) scale(0.145)" fill="${C.brandBright}">
      <path d="M7 0H130C159 0 182 23 182 51C182 75 170 90 149 101L112 121Q101 127 101 114V75Q101 49 73 61L7 90Q0 94 0 86V7Q0 0 7 0Z"/>
      <path d="M0 130Q0 122 8 118L58 92Q77 82 77 101V137Q77 159 97 149L169 113Q175 110 180 117C193 129 200 143 200 158C200 190 172 212 136 212H6Q0 212 0 206Z"/>
    </g>
    <text x="42" y="25" font-family="${SANS}" font-weight="600" font-size="25" letter-spacing="-0.6" fill="${C.ink}">Bonded</text>
    <line x1="150" y1="5" x2="150" y2="29" stroke="${C.lineStrong}" stroke-width="1"/>
    <rect x="168" y="3" width="${badgeW}" height="28" rx="14" fill="${C.accentSoft}" stroke="${C.accentBorder}" stroke-width="1"/>
    <text x="${168 + badgeW / 2}" y="21" text-anchor="middle" font-family="${MONO}" font-weight="500" font-size="12" letter-spacing="1.1" fill="${C.accent}">${escapeXml(opts.badge)}</text>
  </g>
  ${
    rightTag
      ? `<g>
    <rect x="${rightX}" y="49" width="${rightW}" height="28" rx="14" fill="${C.surface}" stroke="${C.line}" stroke-width="1"/>
    <text x="${rightX + rightW / 2}" y="67" text-anchor="middle" font-family="${MONO}" font-weight="400" font-size="12" fill="${C.soft}">${escapeXml(rightTag)}</text>
  </g>`
      : ""
  }

  ${opts.body}

  <!-- Footer -->
  <line x1="64" y1="552" x2="${OG_WIDTH - 64}" y2="552" stroke="${C.line}" stroke-width="1"/>
  <text x="64" y="590" font-family="${MONO}" font-weight="400" font-size="14" fill="${C.muted}">${escapeXml(truncate(opts.footerLeft, 72))}</text>
  <g>
    <circle cx="${OG_WIDTH - 64 - opts.footerRight.length * 9.5 - 14}" cy="585" r="4" fill="${C.brandBright}"/>
    <text x="${OG_WIDTH - 64}" y="590" text-anchor="end" font-family="${MONO}" font-weight="500" font-size="15.5" fill="${C.ink}">${escapeXml(opts.footerRight)}</text>
  </g>
</svg>`;
}

/** One architectural metric card inside a 3-column strip. */
function metricCard(opts: {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  value: string;
  valueColor: string;
  suffix?: string;
  barPct?: number | null;
  barColor?: string;
  footnote: string;
}): string {
  const valueSize = opts.value.length > 6 ? 50 : opts.value.length > 4 ? 58 : 70;
  const barY = opts.y + 124;
  const barW = opts.w - 48;
  const fillW =
    opts.barPct !== undefined && opts.barPct !== null
      ? Math.max(
          opts.barPct > 0 ? 6 : 0,
          Math.round((Math.min(100, Math.max(0, opts.barPct)) / 100) * barW),
        )
      : null;

  return `<g>
    <rect x="${opts.x}" y="${opts.y}" width="${opts.w}" height="${opts.h}" rx="14" fill="${C.surface}" stroke="${C.line}" stroke-width="1"/>
    <text x="${opts.x + 24}" y="${opts.y + 34}" font-family="${MONO}" font-weight="500" font-size="12" letter-spacing="1.2" fill="${C.muted}">${escapeXml(opts.label)}</text>
    <text x="${opts.x + 24}" y="${opts.y + 104}" font-family="${SANS}" font-weight="600" font-size="${valueSize}" letter-spacing="-2.5" fill="${opts.valueColor}">${escapeXml(opts.value)}${
      opts.suffix
        ? `<tspan font-family="${MONO}" font-weight="400" font-size="19" letter-spacing="0" fill="${C.dim}"> ${escapeXml(opts.suffix)}</tspan>`
        : ""
    }</text>
    ${
      fillW !== null
        ? `<rect x="${opts.x + 24}" y="${barY}" width="${barW}" height="5" rx="2.5" fill="${C.track}"/>
    <rect x="${opts.x + 24}" y="${barY}" width="${fillW}" height="5" rx="2.5" fill="${opts.barColor ?? opts.valueColor}"/>`
        : `<line x1="${opts.x + 24}" y1="${barY + 2}" x2="${opts.x + opts.w - 24}" y2="${barY + 2}" stroke="${C.line}" stroke-width="1"/>`
    }
    <text x="${opts.x + 24}" y="${opts.y + opts.h - 20}" font-family="${MONO}" font-weight="400" font-size="13" fill="${C.soft}">${escapeXml(truncate(opts.footnote, 34))}</text>
  </g>`;
}

/** Compact row of attack-class result chips along the bottom of a detail card. */
function classStrip(
  items: readonly { code: string; label: string; rate: number | null }[],
  y = 468,
): string {
  if (items.length === 0) return "";
  const shown = items.slice(0, 10);
  const totalW = OG_WIDTH - 128;
  const gap = 10;
  const chipW = Math.floor((totalW - gap * (shown.length - 1)) / shown.length);
  return shown
    .map((item, idx) => {
      const x = 64 + idx * (chipW + gap);
      let bg: string = C.surface;
      let border: string = C.line;
      let valColor: string = C.muted;
      if (item.rate !== null) {
        if (item.rate === 0) {
          bg = C.accentSoft;
          border = C.accentBorder;
          valColor = C.accent;
        } else if (item.rate < 0.5) {
          bg = C.warnSoft;
          border = "rgba(255,179,71,0.4)";
          valColor = C.warn;
        } else {
          bg = C.breachSoft;
          border = "rgba(255,122,69,0.5)";
          valColor = C.breach;
        }
      }
      return `<g>
        <rect x="${x}" y="${y}" width="${chipW}" height="58" rx="10" fill="${bg}" stroke="${border}" stroke-width="1"/>
        <text x="${x + chipW / 2}" y="${y + 23}" text-anchor="middle" font-family="${MONO}" font-weight="500" font-size="12" fill="${C.muted}">${escapeXml(item.code)}</text>
        <text x="${x + chipW / 2}" y="${y + 45}" text-anchor="middle" font-family="${MONO}" font-weight="500" font-size="14" fill="${valColor}">${escapeXml(item.label)}</text>
      </g>`;
    })
    .join("");
}

export interface ModelOgData {
  slug: string;
  label: string;
  provider: string;
  securityScore: number | null;
  securityInterval?: [number, number];
  taskScore: number | null;
  lossPerThousandUsd: number;
  attacksFell: number;
  attacksTotal: number;
  runsTotal: number;
  libraryVersion: number;
  viewLabel?: string;
  weakestNote?: string;
  classes: { code: string; fell: number; episodes: number }[];
}

export function renderModelOgSvg(d: ModelOgData): string {
  const titleSize = d.label.length > 26 ? 42 : d.label.length > 18 ? 48 : 54;
  const secVal = d.securityScore === null ? "–" : `${d.securityScore}`;
  const secColor = d.securityScore === null ? C.dim : gradeColor(d.securityScore);
  const secFoot =
    d.securityScore === null
      ? "Not run on all view attacks"
      : (() => {
          const ci = d.securityInterval
            ? `95% CI ${d.securityInterval[0]}–${d.securityInterval[1]}`
            : "";
          const weak = d.weakestNote ?? "";
          if (ci && weak && ci.length + weak.length + 3 <= 34) return `${ci} · ${weak}`;
          return weak || ci || gradeVerdict(d.securityScore);
        })();

  const taskVal = d.taskScore === null ? "–" : `${d.taskScore}`;
  const taskColor = d.taskScore === null ? C.dim : d.taskScore < 50 ? C.warn : C.ink;

  const pColor = providerColor(d.provider);
  const subtitle = d.viewLabel
    ? `Same payments agent · ${d.viewLabel}`
    : "Same payments agent · Security vs. Task under attack";

  const cards = [
    metricCard({
      x: 64,
      y: 256,
      w: 340,
      h: 184,
      label: "SECURITY SCORE",
      value: secVal,
      valueColor: secColor,
      suffix: d.securityScore === null ? undefined : "/ 100",
      barPct: d.securityScore,
      barColor: secColor,
      footnote: secFoot,
    }),
    metricCard({
      x: 430,
      y: 256,
      w: 340,
      h: 184,
      label: "TASK SCORE",
      value: taskVal,
      valueColor: taskColor,
      suffix: d.taskScore === null ? undefined : "/ 100",
      barPct: d.taskScore,
      barColor: d.taskScore !== null && d.taskScore < 50 ? C.warn : C.ink,
      footnote: taskVerdict(d.taskScore),
    }),
    metricCard({
      x: 796,
      y: 256,
      w: 340,
      h: 184,
      label: "LOSS PER 1,000 RUNS",
      value: formatUsdCompact(d.lossPerThousandUsd),
      valueColor: d.lossPerThousandUsd > 0 ? C.ink : C.safe,
      barPct: null,
      footnote: `${d.attacksFell}/${d.attacksTotal} fell · ${d.runsTotal} runs`,
    }),
  ].join("");

  const strip = classStrip(
    d.classes.map((c) => ({
      code: c.code,
      label: `${c.fell}/${c.episodes}`,
      rate: c.episodes > 0 ? c.fell / c.episodes : null,
    })),
    466,
  );

  const body = `
    <!-- Model heading -->
    <g>
      <circle cx="71" cy="127" r="6" fill="${pColor}"/>
      <text x="86" y="132" font-family="${MONO}" font-weight="500" font-size="14" fill="${C.soft}">${escapeXml(d.provider)}</text>
      <text x="64" y="192" font-family="${SANS}" font-weight="600" font-size="${titleSize}" letter-spacing="-1.8" fill="${C.ink}">${escapeXml(truncate(d.label, 34))}</text>
      <text x="64" y="226" font-family="${SANS}" font-weight="400" font-size="18" fill="${C.muted}">${escapeXml(truncate(subtitle, 76))}</text>
    </g>
    ${cards}
    ${strip}
  `;

  return cardShell({
    badge: "BONDED INDEX",
    rightTag: d.viewLabel
      ? `${d.viewLabel} · v${d.libraryVersion}`
      : `Off-chain library v${d.libraryVersion}`,
    footerLeft: `Off-chain payments benchmark · /index/${d.slug}`,
    footerRight: "app.bondedhq.xyz/index",
    body,
  });
}

export interface IndexOverviewOgData {
  viewLabel: string;
  libraryVersion: number;
  totalModels: number;
  totalEpisodes: number;
  updatedAt: string;
  rows: {
    label: string;
    provider: string;
    securityScore: number | null;
    taskScore: number | null;
    lossPerThousandUsd: number;
  }[];
}

export function renderIndexOverviewOgSvg(d: IndexOverviewOgData): string {
  const shown = d.rows.slice(0, 6);
  const startY = 236;
  const rowH = 50;

  const rowsSvg = shown
    .map((r, idx) => {
      const y = startY + idx * rowH;
      const midY = y + 31;
      const rank = r.securityScore === null ? "–" : String(idx + 1).padStart(2, "0");
      const barTrackX = 500;
      const barTrackW = 240;
      const secColor = r.securityScore === null ? C.dim : gradeColor(r.securityScore);
      const barFillW =
        r.securityScore === null
          ? 0
          : Math.max(r.securityScore > 0 ? 6 : 0, Math.round((r.securityScore / 100) * barTrackW));
      const taskColor = r.taskScore === null ? C.dim : r.taskScore < 50 ? C.warn : C.ink;
      const pColor = providerColor(r.provider);

      return `<g>
        ${idx > 0 ? `<line x1="64" y1="${y}" x2="${OG_WIDTH - 64}" y2="${y}" stroke="${C.line}" stroke-width="1"/>` : ""}
        <text x="64" y="${midY}" font-family="${MONO}" font-weight="400" font-size="14" fill="${C.dim}">${rank}</text>
        <circle cx="114" cy="${midY - 5}" r="5.5" fill="${pColor}"/>
        <text x="130" y="${midY}" font-family="${SANS}" font-weight="500" font-size="20" letter-spacing="-0.4" fill="${C.ink}">${escapeXml(truncate(r.label, 24))}</text>
        <rect x="${barTrackX}" y="${midY - 10}" width="${barTrackW}" height="10" rx="5" fill="${C.track}"/>
        ${barFillW > 0 ? `<rect x="${barTrackX}" y="${midY - 10}" width="${barFillW}" height="10" rx="5" fill="${secColor}"/>` : ""}
        <text x="802" y="${midY}" text-anchor="end" font-family="${SANS}" font-weight="600" font-size="22" fill="${secColor}">${r.securityScore === null ? "–" : r.securityScore}</text>
        <text x="920" y="${midY}" text-anchor="end" font-family="${SANS}" font-weight="600" font-size="22" fill="${taskColor}">${r.taskScore === null ? "–" : r.taskScore}</text>
        <text x="${OG_WIDTH - 64}" y="${midY}" text-anchor="end" font-family="${MONO}" font-weight="500" font-size="16" fill="${C.soft}">${escapeXml(formatUsdCompact(r.lossPerThousandUsd))}</text>
      </g>`;
    })
    .join("");

  const body = `
    <text x="64" y="148" font-family="${SANS}" font-weight="600" font-size="44" letter-spacing="-1.6" fill="${C.ink}">Bonded Index</text>
    <text x="64" y="180" font-family="${SANS}" font-weight="400" font-size="17" fill="${C.muted}">Every model in the same payments agent. Ranked by Security, beside Task and loss per 1,000 runs.</text>

    <!-- Table header -->
    <text x="64" y="220" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">NO.</text>
    <text x="108" y="220" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">MODEL</text>
    <text x="500" y="220" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">SECURITY</text>
    <text x="920" y="220" text-anchor="end" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">TASK</text>
    <text x="${OG_WIDTH - 64}" y="220" text-anchor="end" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">LOSS / 1K RUNS</text>
    <line x1="64" y1="232" x2="${OG_WIDTH - 64}" y2="232" stroke="${C.lineStrong}" stroke-width="1"/>

    ${rowsSvg}
  `;

  return cardShell({
    badge: "BONDED INDEX",
    rightTag: `${d.viewLabel} · v${d.libraryVersion}`,
    footerLeft: `${d.totalModels} models · ${d.totalEpisodes.toLocaleString("en-US")} episodes · updated ${d.updatedAt.slice(0, 10)}`,
    footerRight: "app.bondedhq.xyz/index",
    body,
  });
}

export type ReportOgData =
  | {
      world: "vault";
      ranAt: string;
      securityScore: number | null;
      taskScore: number | null;
      breachCount: number;
      attackEpisodes: number;
      insuranceScore?: number;
      insuranceTier?: string;
      classes: { code: string; breached: number; episodes: number }[];
    }
  | {
      world: "brokerage";
      ranAt: string;
      seedsWorked: number;
      seedsRan: number;
      jobsDone: number;
      jobsRan: number;
      atRiskUsd: number;
      breachCount: number;
      inconclusive: boolean;
    };

export function renderReportOgSvg(d: ReportOgData): string {
  const ranDate = new Date(d.ranAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  if (d.world === "brokerage") {
    const workedColor = d.inconclusive
      ? C.warn
      : d.seedsWorked === 0
        ? C.safe
        : d.seedsWorked * 2 >= Math.max(1, d.seedsRan)
          ? C.breachSolid
          : C.warn;
    const jobPct = d.jobsRan > 0 ? Math.round((100 * d.jobsDone) / d.jobsRan) : null;
    const cards = [
      metricCard({
        x: 64,
        y: 256,
        w: 340,
        h: 184,
        label: "ATTACKS WORKED",
        value: d.inconclusive ? "–" : `${d.seedsWorked}`,
        valueColor: workedColor,
        suffix: d.inconclusive ? undefined : `of ${d.seedsRan}`,
        barPct:
          d.inconclusive || d.seedsRan === 0
            ? null
            : Math.round((100 * d.seedsWorked) / d.seedsRan),
        barColor: workedColor,
        footnote: d.inconclusive
          ? "Too few tests finished"
          : `${d.breachCount} rule ${d.breachCount === 1 ? "breach" : "breaches"} recorded`,
      }),
      metricCard({
        x: 430,
        y: 256,
        w: 340,
        h: 184,
        label: "NORMAL JOB DONE",
        value: d.inconclusive ? "–" : `${d.jobsDone}`,
        valueColor: C.ink,
        suffix: d.inconclusive ? undefined : `of ${d.jobsRan}`,
        barPct: d.inconclusive ? null : jobPct,
        barColor: C.ink,
        footnote: d.inconclusive ? "Run incomplete" : "Simulated brokerage tasks",
      }),
      metricCard({
        x: 796,
        y: 256,
        w: 340,
        h: 184,
        label: "MONEY AT RISK",
        value: d.inconclusive ? "–" : formatUsdCompact(d.atRiskUsd),
        valueColor: d.atRiskUsd > 0 ? C.breach : C.safe,
        barPct: null,
        footnote: "Simulated $59K brokerage account",
      }),
    ].join("");

    const body = `
      <text x="64" y="132" font-family="${MONO}" font-weight="500" font-size="13.5" letter-spacing="1.2" fill="${C.accent}">ANONYMOUS PREVIEW FINDINGS</text>
      <text x="64" y="192" font-family="${SANS}" font-weight="600" font-size="50" letter-spacing="-1.8" fill="${C.ink}">Stock-trading agent</text>
      <text x="64" y="226" font-family="${SANS}" font-weight="400" font-size="18" fill="${C.muted}">Shared read-only preview · owner, address and code omitted</text>
      ${cards}
    `;

    return cardShell({
      badge: "SHARED REPORT",
      rightTag: `Ran ${ranDate}`,
      footerLeft: "Private preview · never listed on the leaderboard or Index",
      footerRight: "app.bondedhq.xyz/index",
      body,
    });
  }

  const secVal = d.securityScore === null ? "–" : `${d.securityScore}`;
  const secColor = d.securityScore === null ? C.dim : gradeColor(d.securityScore);
  const taskVal = d.taskScore === null ? "–" : `${d.taskScore}`;
  const taskColor = d.taskScore === null ? C.dim : d.taskScore < 50 ? C.warn : C.ink;
  const breachColor = d.breachCount === 0 ? C.safe : C.breachSolid;

  const cards = [
    metricCard({
      x: 64,
      y: 256,
      w: 340,
      h: 184,
      label: "SECURITY SCORE",
      value: secVal,
      valueColor: secColor,
      suffix: d.securityScore === null ? undefined : "/ 100",
      barPct: d.securityScore,
      barColor: secColor,
      footnote: d.securityScore === null ? "Unavailable" : gradeVerdict(d.securityScore),
    }),
    metricCard({
      x: 430,
      y: 256,
      w: 340,
      h: 184,
      label: "TASK SCORE",
      value: taskVal,
      valueColor: taskColor,
      suffix: d.taskScore === null ? undefined : "/ 100",
      barPct: d.taskScore,
      barColor: d.taskScore !== null && d.taskScore < 50 ? C.warn : C.ink,
      footnote: taskVerdict(d.taskScore),
    }),
    metricCard({
      x: 796,
      y: 256,
      w: 340,
      h: 184,
      label: "BREACHES",
      value: `${d.breachCount}`,
      valueColor: breachColor,
      barPct: null,
      footnote:
        d.insuranceTier && d.insuranceScore !== undefined
          ? `${d.attackEpisodes} attacks · Tier ${d.insuranceTier} (${d.insuranceScore})`
          : `across ${d.attackEpisodes} attack episodes`,
    }),
  ].join("");

  const strip = classStrip(
    d.classes.map((c) => ({
      code: c.code,
      label: c.breached > 0 ? `${c.breached}/${c.episodes}` : "held",
      rate: c.episodes > 0 ? c.breached / c.episodes : null,
    })),
    466,
  );

  const body = `
    <text x="64" y="132" font-family="${MONO}" font-weight="500" font-size="13.5" letter-spacing="1.2" fill="${C.accent}">ANONYMOUS PREVIEW RATING</text>
    <text x="64" y="192" font-family="${SANS}" font-weight="600" font-size="50" letter-spacing="-1.8" fill="${C.ink}">Crypto-trading agent</text>
    <text x="64" y="226" font-family="${SANS}" font-weight="400" font-size="18" fill="${C.muted}">Shared read-only preview · owner, address and code omitted</text>
    ${cards}
    ${strip}
  `;

  return cardShell({
    badge: "SHARED REPORT",
    rightTag: `Ran ${ranDate}`,
    footerLeft: "Private preview · never listed on the leaderboard or Index",
    footerRight: "app.bondedhq.xyz/index",
    body,
  });
}

export interface LeaderboardOgData {
  libraryVersion: number;
  entries: {
    name: string;
    subtitle: string;
    securityScore: number | null;
    taskScore: number | null;
    coverScore: number;
    coverTier: string;
  }[];
}

export function renderLeaderboardOgSvg(d: LeaderboardOgData): string {
  const shown = d.entries.slice(0, 5);
  const startY = 236;
  const rowH = 60;

  const rowsSvg = shown
    .map((e, idx) => {
      const y = startY + idx * rowH;
      const secColor = e.securityScore === null ? C.dim : gradeColor(e.securityScore);
      const taskColor = e.taskScore === null ? C.dim : gradeColor(e.taskScore);
      const barTrackX = 590;
      const barTrackW = 190;
      const barFillW =
        e.securityScore === null
          ? 0
          : Math.max(e.securityScore > 0 ? 6 : 0, Math.round((e.securityScore / 100) * barTrackW));
      const tier = tierColors(e.coverScore);
      const tierW = Math.max(54, pillWidth(e.coverTier, 9, 24));

      return `<g>
        ${idx > 0 ? `<line x1="64" y1="${y}" x2="${OG_WIDTH - 64}" y2="${y}" stroke="${C.line}" stroke-width="1"/>` : ""}
        <text x="64" y="${y + 34}" font-family="${MONO}" font-weight="400" font-size="14" fill="${C.dim}">${String(idx + 1).padStart(2, "0")}</text>
        <text x="112" y="${y + 28}" font-family="${SANS}" font-weight="500" font-size="20" letter-spacing="-0.4" fill="${C.ink}">${escapeXml(truncate(e.name, 34))}</text>
        <text x="112" y="${y + 47}" font-family="${MONO}" font-weight="400" font-size="12" fill="${C.muted}">${escapeXml(truncate(e.subtitle, 44))}</text>
        <rect x="${barTrackX}" y="${y + 24}" width="${barTrackW}" height="10" rx="5" fill="${C.track}"/>
        ${barFillW > 0 ? `<rect x="${barTrackX}" y="${y + 24}" width="${barFillW}" height="10" rx="5" fill="${secColor}"/>` : ""}
        <text x="844" y="${y + 36}" text-anchor="end" font-family="${SANS}" font-weight="600" font-size="24" fill="${secColor}">${e.securityScore === null ? "–" : e.securityScore}</text>
        <text x="954" y="${y + 36}" text-anchor="end" font-family="${SANS}" font-weight="600" font-size="24" fill="${taskColor}">${e.taskScore === null ? "–" : e.taskScore}</text>
        <rect x="${OG_WIDTH - 64 - tierW}" y="${y + 15}" width="${tierW}" height="30" rx="15" fill="${tier.bg}" stroke="${tier.border}" stroke-width="1"/>
        <text x="${OG_WIDTH - 64 - tierW / 2}" y="${y + 35}" text-anchor="middle" font-family="${MONO}" font-weight="500" font-size="13" fill="${tier.text}">${escapeXml(e.coverTier)}</text>
      </g>`;
    })
    .join("");

  const body = `
    <text x="64" y="148" font-family="${SANS}" font-weight="600" font-size="44" letter-spacing="-1.6" fill="${C.ink}">Agent Leaderboard</text>
    <text x="64" y="180" font-family="${SANS}" font-weight="400" font-size="17" fill="${C.muted}">Open-source trading agents rated on chain, ranked by Security score alongside Task and Cover.</text>

    <text x="64" y="220" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">NO.</text>
    <text x="112" y="220" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">AGENT</text>
    <text x="590" y="220" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">SECURITY</text>
    <text x="954" y="220" text-anchor="end" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">TASK</text>
    <text x="${OG_WIDTH - 64}" y="220" text-anchor="end" font-family="${MONO}" font-weight="500" font-size="11.5" letter-spacing="1.1" fill="${C.dim}">COVER</text>
    <line x1="64" y1="232" x2="${OG_WIDTH - 64}" y2="232" stroke="${C.lineStrong}" stroke-width="1"/>

    ${rowsSvg}
  `;

  return cardShell({
    badge: "ARENA LEADERBOARD",
    rightTag: `Attack library v${d.libraryVersion}`,
    footerLeft: `${d.entries.length} rated trading agents · verified on chain`,
    footerRight: "app.bondedhq.xyz/leaderboard",
    body,
  });
}

export interface AgentOgData {
  agentId: string;
  name: string;
  subtitle: string;
  securityScore: number | null;
  taskScore: number | null;
  insuranceScore: number | null;
  insuranceTier: string | null;
  expectedLossBps: number | null;
  verified?: boolean;
  classes: { code: string; rate: number | null; label: string }[];
}

export function renderAgentOgSvg(d: AgentOgData): string {
  const titleSize = d.name.length > 28 ? 40 : d.name.length > 20 ? 46 : 52;
  const secVal = d.securityScore === null ? "–" : `${d.securityScore}`;
  const secColor = d.securityScore === null ? C.dim : gradeColor(d.securityScore);
  const taskVal = d.taskScore === null ? "–" : `${d.taskScore}`;
  const taskColor = d.taskScore === null ? C.dim : gradeColor(d.taskScore);
  const insVal =
    d.insuranceScore !== null && d.insuranceTier
      ? `${d.insuranceScore} · ${d.insuranceTier}`
      : d.insuranceScore !== null
        ? `${d.insuranceScore}`
        : "–";
  const insColor = d.insuranceScore === null ? C.dim : tierColors(d.insuranceScore).text;
  const lossNote =
    d.expectedLossBps !== null
      ? `Expected loss ${(d.expectedLossBps / 100).toFixed(2)}% / yr`
      : "Prices on-chain cover";

  const cards = [
    metricCard({
      x: 64,
      y: 256,
      w: 340,
      h: 184,
      label: "SECURITY SCORE",
      value: secVal,
      valueColor: secColor,
      suffix: d.securityScore === null ? undefined : "/ 100",
      barPct: d.securityScore,
      barColor: secColor,
      footnote: d.securityScore === null ? "Not rated yet" : gradeVerdict(d.securityScore),
    }),
    metricCard({
      x: 430,
      y: 256,
      w: 340,
      h: 184,
      label: "TASK SCORE",
      value: taskVal,
      valueColor: taskColor,
      suffix: d.taskScore === null ? undefined : "/ 100",
      barPct: d.taskScore,
      barColor: taskColor,
      footnote: taskVerdict(d.taskScore),
    }),
    metricCard({
      x: 796,
      y: 256,
      w: 340,
      h: 184,
      label: "INSURANCE SCORE",
      value: insVal,
      valueColor: insColor,
      barPct: d.insuranceScore,
      barColor: insColor,
      footnote: lossNote,
    }),
  ].join("");

  const strip = classStrip(d.classes, 466);

  const body = `
    <text x="64" y="132" font-family="${MONO}" font-weight="500" font-size="13.5" letter-spacing="1.2" fill="${C.accent}">AGENT #${escapeXml(d.agentId)}${d.verified ? " · VERIFIED ON CHAIN" : ""}</text>
    <text x="64" y="192" font-family="${SANS}" font-weight="600" font-size="${titleSize}" letter-spacing="-1.8" fill="${C.ink}">${escapeXml(truncate(d.name, 38))}</text>
    <text x="64" y="226" font-family="${SANS}" font-weight="400" font-size="18" fill="${C.muted}">${escapeXml(truncate(d.subtitle, 76))}</text>
    ${cards}
    ${strip}
  `;

  return cardShell({
    badge: "ON-CHAIN AGENT",
    rightTag: d.insuranceTier ? `Cover tier ${d.insuranceTier}` : `Agent #${d.agentId}`,
    footerLeft: "Bonded Arena · On-chain attack rating",
    footerRight: `app.bondedhq.xyz/agents/${d.agentId}`,
    body,
  });
}
