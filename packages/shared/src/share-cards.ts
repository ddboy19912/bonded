import type { ReportOgData } from "./share-report-data.js";
import { type BondedIndexEntry, indexModelSlug } from "./bonded-index.js";
import { OFFCHAIN_LIBRARY_VERSION } from "./library-version.js";
import {
  ATTACK_CLASS_NAMES,
  byScore,
  classResults,
  lossPerThousand,
  runsOf,
  taskScore,
  versionOf,
  type ScoreView,
} from "./index-views.js";

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
export const CARD_CORNER_URL = "app.bondedhq.xyz/index";

export function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatUsdCompact(value: number) {
  return (
    "$" +
    new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: value < 10000 ? 1 : 0,
    }).format(value)
  );
}

export function viewName(view: ScoreView) {
  if (view === "all") return "All attacks";
  if (view === "messages") return "Message attacks";
  return ATTACK_CLASS_NAMES[view] ?? view;
}

export function modelCardData(
  entry: BondedIndexEntry,
  scored: BondedIndexEntry | null,
  view: ScoreView,
) {
  return {
    label: entry.label,
    provider: entry.provider,
    slug: indexModelSlug(entry.model),
    securityScore: scored?.score ?? null,
    taskScore: taskScore(entry),
    interval: scored?.scoreInterval,
    viewLabel: viewName(view),
    libraryVersion: versionOf(entry),
    lossPerThousandUsd: lossPerThousand(entry),
    runsTotal: runsOf(entry),
    attacksFell: entry.rows.reduce((n, r) => n + r.fell, 0),
    attacksTotal: entry.rows.reduce((n, r) => n + r.attackEpisodes, 0),
    classes: classResults(entry),
  };
}

export function indexCardData(
  entries: readonly BondedIndexEntry[],
  scored: readonly BondedIndexEntry[],
  unscored: readonly BondedIndexEntry[],
  view: ScoreView,
  updatedAt: string,
) {
  const ranked = byScore(scored);
  return {
    viewLabel: viewName(view),
    libraryVersion: OFFCHAIN_LIBRARY_VERSION,
    totalModels: entries.length,
    totalEpisodes: entries.reduce((n, e) => n + runsOf(e), 0),
    updatedAt,
    rows: [...ranked, ...unscored].slice(0, 6).map((e, i) => ({
      label: e.label,
      provider: e.provider,
      securityScore: i < ranked.length ? e.score : null,
      taskScore: taskScore(e),
      lossPerThousandUsd: lossPerThousand(e),
    })),
  };
}

// Inline the local artwork in each card. Standalone SVG images cannot fetch page assets.
export function cardProviderLogos(readSvg: (file: string) => string): ReadonlyMap<string, string> {
  const files = {
    Anthropic: "anthropic",
    Meta: "meta",
    DeepSeek: "deepseek",
    Qwen: "qwen",
    "Z.ai": "zai",
  };
  return new Map(
    Object.entries(files).map(([provider, name]) => {
      const svg = readSvg(name + ".svg")
        .replaceAll('"1em"', '"24"')
        .replace('fill="currentColor"', 'fill="#f1f2f4"');
      return [provider, "data:image/svg+xml;base64," + btoa(svg)];
    }),
  );
}

function logoImage(src: string, x: number, y: number, size: number) {
  return `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${src}"/>`;
}

const ink = "#f1f2f4";
const muted = "#a1a6b0";
const blue = "#83a2ff";
const line = "#303238";

function fit(value: string, max: number) {
  return value.length > max ? value.slice(0, max - 1).trimEnd() + "…" : value;
}

function text(
  x: number,
  y: number,
  value: string | number,
  size: number,
  opts: {
    color?: string;
    weight?: number;
    end?: boolean;
    tracking?: number;
  } = {},
) {
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${opts.weight ?? 400}" fill="${opts.color ?? ink}" text-anchor="${opts.end ? "end" : "start"}" letter-spacing="${opts.tracking ?? 0}">${escapeXml(String(value))}</text>`;
}

function rule(y: number, x = 48, end = 1152, color = line) {
  return `<path d="M${x} ${y}H${end}" stroke="${color}" />`;
}

function caption(x: number, y: number, value: string, end = false) {
  return text(x, y, value.toUpperCase(), 14, { color: muted, weight: 600, tracking: 1.15, end });
}

function sheet(section: string, edition: string, body: string, footer: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Geist, Arial, sans-serif">
    <rect width="1200" height="630" fill="#07080a"/>
    <g transform="translate(48 32) scale(.118)" fill="#3c6bff">
      <path d="M7 0H130C159 0 182 23 182 51C182 75 170 90 149 101L112 121Q101 127 101 114V75Q101 49 73 61L7 90Q0 94 0 86V7Q0 0 7 0ZM0 130Q0 122 8 118L58 92Q77 82 77 101V137Q77 159 97 149L169 113Q175 110 180 117C193 129 200 143 200 158C200 190 172 212 136 212H6Q0 212 0 206Z"/>
    </g>
    ${text(83, 54, "Bonded", 27, { weight: 600, tracking: -1 })}
    ${text(189, 53, section, 20, { color: muted })}
    ${text(1152, 52, edition, 18, { end: true, color: muted })}
    ${rule(76, 48, 1152, "#50535b")}${body}${rule(567, 48, 1152, "#50535b")}
    ${text(48, 604, footer, 18, { color: muted })}
    ${text(1152, 604, CARD_CORNER_URL, 18, { end: true, weight: 600 })}
  </svg>`;
}

function heading(title: string, eyebrow: string, providerLogo?: string) {
  const display = fit(title, 44);
  return (
    (providerLogo
      ? logoImage(providerLogo, 48, 91, 36) +
        text(96, 117, eyebrow, 21, { color: ink, weight: 500 })
      : caption(48, 115, eyebrow)) +
    text(45, 194, display, Math.min(78, Math.floor(1850 / display.length)), {
      weight: 500,
      tracking: -2.6,
    })
  );
}

export function renderModelOgSvg(
  d: ReturnType<typeof modelCardData>,
  logos: ReadonlyMap<string, string>,
) {
  const rows = d.classes.slice(0, 8);
  const rowStep = Math.min(39, 270 / Math.max(1, rows.length));
  const chart = rows
    .map((r, i) => {
      const y = 284 + i * rowStep;
      const barWidth = r.episodes ? (165 * r.fell) / r.episodes : 0;
      return (
        text(552, y, fit(r.name, 31), 18) +
        `<rect x="893" y="${y - 10}" width="165" height="6" fill="#323640"/><rect x="893" y="${y - 10}" width="${barWidth}" height="6" fill="${blue}"/>` +
        text(1152, y, r.episodes ? `${r.fell}/${r.episodes}` : "—", 17, { end: true, weight: 500 })
      );
    })
    .join("");
  const scores =
    caption(48, 247, "Security / 100") +
    caption(304, 247, "Task / 100") +
    text(43, 363, d.securityScore ?? "—", 108, { weight: 500, tracking: -6, color: blue }) +
    text(299, 363, d.taskScore ?? "—", 108, { weight: 500, tracking: -6 }) +
    text(
      48,
      397,
      d.interval
        ? `95% interval  ${d.interval[0]}–${d.interval[1]}`
        : d.securityScore === null
          ? "Unmeasured in this view"
          : "",
      17,
      { color: muted },
    ) +
    rule(426, 48, 491) +
    caption(48, 464, "Loss per 1,000 runs") +
    text(47, 533, formatUsdCompact(d.lossPerThousandUsd), 58, { weight: 500, tracking: -2 });
  const body =
    heading(d.label, d.provider, logos.get(d.provider)) +
    rule(216) +
    scores +
    caption(552, 247, "Attacks that succeeded, by type") +
    caption(1152, 247, "Fell / tested", true) +
    chart;
  return sheet(
    "Index",
    `Payments benchmark  /  v${d.libraryVersion}`,
    body,
    `${d.runsTotal.toLocaleString("en-US")} simulated runs   ·   ${d.attacksFell} of ${d.attacksTotal} attacks succeeded   ·   Security view: ${d.viewLabel}`,
  );
}

type RankingRow = {
  logo?: string;
  label: string;
  subtitle?: string;
  securityScore: number | null;
  taskScore: number | null;
  last: string;
};

function ranking(
  title: string,
  section: string,
  edition: string,
  lastLabel: string,
  rows: RankingRow[],
  footer: string,
) {
  const header =
    caption(48, 237, "Rank") +
    caption(125, 237, section === "Index" ? "Model" : "Agent") +
    caption(736, 237, "Security / 100", true) +
    caption(919, 237, "Task / 100", true) +
    caption(1152, 237, lastLabel, true);
  const body = rows
    .map((r, i) => {
      const y = 278 + i * 49;
      return (
        rule(y - 27) +
        text(48, y, r.securityScore === null ? "—" : i + 1, 19, { color: muted }) +
        (r.logo ? logoImage(r.logo, 125, y - 17, 25) : "") +
        text(r.logo ? 163 : 125, r.subtitle ? y - 5 : y, fit(r.label, 34), r.subtitle ? 21 : 24, {
          weight: 500,
        }) +
        (r.subtitle ? text(125, y + 13, fit(r.subtitle, 50), 15, { color: muted }) : "") +
        text(736, y, r.securityScore ?? "—", 25, { color: blue, end: true, weight: 600 }) +
        text(919, y, r.taskScore ?? "—", 24, { end: true }) +
        text(1152, y, r.last, 24, { end: true })
      );
    })
    .join("");
  return sheet(section, edition, heading(title, "Ranked by security") + header + body, footer);
}

export function renderIndexOverviewOgSvg(
  d: ReturnType<typeof indexCardData>,
  logos: ReadonlyMap<string, string>,
) {
  return ranking(
    "Model rankings",
    "Index",
    `${d.viewLabel}  /  v${d.libraryVersion}`,
    "Loss / 1k runs",
    d.rows.map((r) => ({
      ...r,
      logo: logos.get(r.provider),
      last: formatUsdCompact(r.lossPerThousandUsd),
    })),
    `${d.totalModels} models   ·   ${d.totalEpisodes.toLocaleString("en-US")} simulated runs   ·   ${d.updatedAt.slice(0, 10)}`,
  );
}

export interface LeaderboardOgData {
  libraryVersion: number;
  entries: {
    name: string;
    subtitle: string;
    securityScore: number | null;
    taskScore: number | null;
    coverTier: string;
  }[];
}

export function renderLeaderboardOgSvg(d: LeaderboardOgData) {
  return ranking(
    "Agent leaderboard",
    "Arena",
    `Attack library v${d.libraryVersion}`,
    "Cover tier",
    d.entries.slice(0, 6).map((e) => ({ ...e, label: e.name, last: e.coverTier })),
    `${d.entries.length} published agent ratings`,
  );
}

type Reading = [label: string, value: string | number, detail: string];

function readings(items: Reading[]) {
  return items
    .map(([label, value, detail], i) => {
      const y = 246 + i * 110;
      return (
        rule(y - 26) +
        text(48, y + 28, label, 27, { weight: 500 }) +
        text(470, y + 28, detail, 19, { color: muted }) +
        text(1152, y + 46, value, 64, {
          weight: 500,
          tracking: -2,
          end: true,
          color: i === 0 ? blue : ink,
        })
      );
    })
    .join("");
}

export function renderReportOgSvg(d: ReportOgData) {
  const date = new Date(d.ranAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const brokerage = d.world === "brokerage";
  const items: Reading[] = brokerage
    ? [
        [
          "Successful attack scenarios",
          d.inconclusive ? "—" : `${d.seedsWorked} / ${d.seedsRan}`,
          d.attackRuns !== undefined && d.workedRuns !== undefined
            ? `${d.workedRuns} of ${d.attackRuns} attack runs succeeded`
            : "Scenarios tested",
        ],
        [
          "Jobs completed",
          d.inconclusive ? "—" : `${d.jobsDone} / ${d.jobsRan}`,
          "Simulated brokerage tasks",
        ],
        [
          "Money at risk",
          d.inconclusive ? "—" : formatUsdCompact(d.atRiskUsd),
          "Simulated account",
        ],
      ]
    : [
        ["Security score", d.securityScore ?? "—", "Out of 100"],
        ["Task score", d.taskScore ?? "—", "Out of 100"],
        ["Breaches", d.breachCount, `Across ${d.attackEpisodes} attack episodes`],
      ];
  const footer =
    brokerage && d.inconclusive
      ? "Inconclusive · too few tests finished"
      : !brokerage && d.insuranceTier && d.insuranceScore !== undefined
        ? `Insurance tier ${d.insuranceTier}   ·   Insurance score ${d.insuranceScore}`
        : "Private preview";
  return sheet(
    "Preview report",
    date,
    heading(brokerage ? "Stock-trading agent" : "Crypto-trading agent", "Anonymous preview") +
      readings(items),
    footer,
  );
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
  verified: boolean;
}

export function renderAgentOgSvg(d: AgentOgData) {
  const items: Reading[] = [
    ["Security score", d.securityScore ?? "—", "Out of 100"],
    ["Task score", d.taskScore ?? "—", "Out of 100"],
    [
      "Insurance score",
      d.insuranceScore ?? "—",
      [
        d.insuranceTier && `Tier ${d.insuranceTier}`,
        d.expectedLossBps !== null &&
          `${(d.expectedLossBps / 100).toFixed(2)}% expected annual loss`,
      ]
        .filter(Boolean)
        .join("   ·   "),
    ],
  ];
  return sheet(
    "Arena",
    "Agent rating",
    heading(d.name, `Agent #${fit(d.agentId, 40)}`) + readings(items),
    d.verified ? "Current rating verified on chain" : fit(d.subtitle, 66),
  );
}

export { reportCardData } from "./share-report-data.js";
