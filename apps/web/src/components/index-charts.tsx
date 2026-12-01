import type { BondedIndexEntry } from "@bondedhq/shared";
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceArea,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { modelPath } from "../lib/bonded-index";
import { PROVIDER_LOGOS, providerColor } from "../lib/provider-logos";
import { DataTable, VIZ } from "./charts";
import { buttonClass } from "./ui";

/** Each provider's mark, shown under its models' bars and as their points on a scatter. */
const LOGOS = PROVIDER_LOGOS;

const INK = "#f1f2f4";
const SOFT = "#c9ccd3";
const MUTED = "#8a8f9a";
const MONO = "JetBrains Mono Variable, JetBrains Mono, ui-monospace, monospace";
const AXIS = { fill: MUTED, fontSize: 11, fontFamily: MONO };
/** The page's ground, for the thin gaps between stacked parts. */
const GROUND = "#07080a";

export function ProviderLogo({ provider, size = 18 }: { provider: string; size?: number }) {
  const src = LOGOS[provider];
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-[5px] bg-white"
      style={{ width: size, height: size }}
      title={provider}
    >
      {src ? (
        <img src={src} alt="" width={size - 6} height={size - 6} />
      ) : (
        <span className="text-[9px] font-bold text-black">{provider.slice(0, 1)}</span>
      )}
    </span>
  );
}

/**
 * The width of a chart's box, measured before the first paint and kept current. The box hides
 * overflow, so the chart inside can't widen the box it's measured from. Where nothing can measure
 * (tests), a fixed width.
 */
function useWidth(fallback = 720) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.clientWidth > 0) setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** A subtitle with its leading "Higher is better" or "Lower is better" in bold, so it reads first. */
function Direction({ text }: { text: string }) {
  const m = /^((?:Higher|Lower) is better)(.*)$/s.exec(text);
  if (!m) return text;
  return (
    <>
      <b className="font-medium text-ink">{m[1]}</b>
      {m[2]}
    </>
  );
}

/**
 * A chart in the open: its title in large tight type, one line of subtitle, optional tabs as a row
 * of underlined words, and a table view of its data. No box around it: the page's section gives it
 * a hairline and a label.
 */
export function ChartCard({
  title,
  subtitle,
  tabs,
  tab,
  onTab,
  table,
  children,
  aside,
  intro,
  control,
}: {
  title: string;
  subtitle?: ReactNode;
  tabs?: readonly { id: string; label: string }[];
  tab?: string;
  onTab?: (id: string) => void;
  table?: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
  /** Shown under the title, above the tabs, in the chart and table views alike. */
  intro?: ReactNode;
  /** A control in the header, beside the table switch: e.g. which attacks the chart counts. */
  control?: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h2 id={id} className="h-section-lg">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
              {typeof subtitle === "string" ? <Direction text={subtitle} /> : subtitle}
            </p>
          )}
        </div>
        {(control || table) && (
          <div className="flex flex-wrap items-center gap-3">
            {control}
            {table && (
              <button
                type="button"
                aria-pressed={showTable}
                onClick={() => setShowTable((v) => !v)}
                className={buttonClass("secondary", "sm")}
              >
                {showTable ? "Chart" : "Table"}
              </button>
            )}
          </div>
        )}
      </div>
      {intro && <div className="mt-8">{intro}</div>}
      {tabs && (
        <div
          role="tablist"
          aria-label={title}
          className="mt-8 flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none]"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => onTab?.(t.id)}
              className={`-mb-px shrink-0 border-b-2 pb-3 text-[14px] whitespace-nowrap transition-colors ${
                t.id === tab
                  ? "border-brand-bright text-ink"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {aside && !showTable && <div className="mt-5">{aside}</div>}
      <div className="mt-6">
        {showTable && table ? <div className="overflow-x-auto">{table}</div> : children}
      </div>
    </section>
  );
}

export function Legend({ items }: { items: readonly { color: string; label: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[12px] text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-full" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function TipCard({ children }: { children: ReactNode }) {
  return <div className="tip max-w-72">{children}</div>;
}

/** Round axis ticks from 0 past `max`, at most about `count` steps (1, 2, 2.5 or 5 × 10ⁿ). */
export function niceTicks(max: number, count = 4): number[] {
  const raw = Math.max(max, Number.EPSILON) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const top = Math.ceil(max / step) * step || step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => +(i * step).toFixed(10));
}

/** One bar per model, or a stack of several values per model. */
export interface ModelBar {
  /** Only who it is: the invoice and stock-trading rows both draw bars. */
  entry: Pick<BondedIndexEntry, "model" | "label" | "provider">;
  /** Shown above the bar. */
  label: string;
  values: Record<string, number>;
  tip: ReactNode;
}

/**
 * Vertical bars, one per model in the order given, each named by its provider's logo and its
 * label under the axis (Artificial Analysis's layout). `series` names the stacked values and
 * their colors; a single series takes each model's provider colour.
 */
export function ModelBars({
  bars,
  series,
  domain,
  ticks,
  format,
  height = 300,
  grouped = false,
}: {
  bars: readonly ModelBar[];
  series: readonly { key: string; label: string; color?: string }[];
  domain: [number, number];
  ticks?: number[];
  format: (v: number) => string;
  height?: number;
  /** Side by side, each labelled with its own value, instead of stacked under one label. */
  grouped?: boolean;
}) {
  const { ref, width } = useWidth();
  const narrow = width < 520;
  const data = bars.map((b) => ({
    model: b.entry.model,
    ...b.values,
    label: b.label,
  }));
  const byModel = new Map(bars.map((b) => [b.entry.model, b]));
  // Size the axes from their own labels, so no tick or name is cut off at any width.
  const { yWidth, xHeight, left, right } = barLayout(
    bars.map((b) => b.entry.label),
    (ticks ?? domain).map(format),
    width,
    narrow,
  );
  const single = series.length === 1;
  const last = series[series.length - 1]!.key;
  // For each bar, the index of its top series with a value (the last one when all are zero).
  const topSeries = bars.map((b) => {
    let top = series.length - 1;
    while (top > 0 && !(b.values[series[top]!.key]! > 0)) top--;
    return top;
  });
  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <BarChart
        width={width}
        height={height + xHeight}
        data={data}
        margin={{ top: 22, right, bottom: 0, left }}
        barCategoryGap={narrow ? "18%" : "26%"}
        accessibilityLayer
      >
        <CartesianGrid vertical={false} stroke={VIZ.grid} />
        <YAxis
          domain={domain}
          ticks={ticks}
          tickFormatter={format}
          tick={AXIS}
          axisLine={false}
          tickLine={false}
          width={yWidth}
        />
        <XAxis
          dataKey="model"
          interval={0}
          height={xHeight}
          axisLine={{ stroke: "rgb(255 255 255 / 0.16)" }}
          tickLine={false}
          tick={(props: {
            x?: number | string;
            y?: number | string;
            payload?: { value?: unknown };
          }) => {
            const bar = byModel.get(String(props.payload?.value));
            if (!bar) return <g />;
            return <ModelTick x={Number(props.x)} y={Number(props.y)} bar={bar} narrow={narrow} />;
          }}
        />
        <Tooltip
          cursor={{ fill: "rgb(255 255 255 / 0.04)" }}
          content={({ active, payload }) => {
            const model = payload?.[0]?.payload?.model as string | undefined;
            const bar = model ? byModel.get(model) : undefined;
            return active && bar ? <TipCard>{bar.tip}</TipCard> : null;
          }}
        />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId={grouped ? undefined : "a"}
            // A zero still gets a hairline on the axis, so its label ("$0", "0%") shows.
            minPointSize={(value: number | null | undefined) => (value === 0 ? 1 : 0)}
            maxBarSize={narrow ? (grouped ? 12 : 22) : grouped ? 18 : 34}
            radius={grouped || s.key === last ? [2, 2, 0, 0] : 0}
            // A stack's lower segment rounds only when it's the top one with a value.
            shape={
              grouped || single
                ? undefined
                : (props: {
                    x?: number;
                    y?: number;
                    width?: number;
                    height?: number;
                    fill?: string;
                    index?: number;
                  }) => {
                    const top = props.index !== undefined && topSeries[props.index] === i;
                    const { x = 0, y = 0, width: w = 0, height: h = 0 } = props;
                    if (h <= 0) return <g />;
                    const r = top ? Math.min(2, w / 2, h) : 0;
                    return (
                      <path
                        d={`M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`}
                        fill={props.fill}
                        stroke={GROUND}
                        strokeWidth={1.5}
                      />
                    );
                  }
            }
            isAnimationActive={false}
            // A thin gap between stacked parts, in the card's color.
            stroke={series.length > 1 && !grouped ? GROUND : undefined}
            strokeWidth={series.length > 1 && !grouped ? 1.5 : 0}
          >
            {single &&
              data.map((d) => (
                // One measure: each bar in its provider's colour, with the logo and name under it.
                <Cell
                  key={d.model}
                  fill={s.color ?? providerColor(byModel.get(d.model)!.entry.provider)}
                />
              ))}
            {!single && data.map((d) => <Cell key={d.model} fill={s.color} />)}
            {grouped && (
              <LabelList
                dataKey={s.key}
                position="top"
                offset={4}
                fill={INK}
                fontSize={narrow ? 9 : 10}
                fontFamily={MONO}
                formatter={(v: unknown) => format(Number(v))}
              />
            )}
            {!grouped && (
              <LabelList
                dataKey="label"
                content={(props: {
                  x?: number | string;
                  y?: number | string;
                  width?: number | string;
                  index?: number;
                  value?: unknown;
                }) =>
                  // The total sits on the top segment that has a value, so a stack whose last
                  // part is zero still shows it.
                  props.index !== undefined && topSeries[props.index] === i ? (
                    <text
                      x={Number(props.x) + Number(props.width) / 2}
                      y={Number(props.y) - 6}
                      textAnchor="middle"
                      fill={INK}
                      fontSize={narrow ? 10 : 11}
                      fontFamily={MONO}
                    >
                      {String(props.value ?? "")}
                    </text>
                  ) : null
                }
              />
            )}
          </Bar>
        ))}
      </BarChart>
    </div>
  );
}

/** A model's name in at most two lines, split where the lines come out most even. */
function splitName(name: string): string[] {
  const words = name.split(" ");
  if (name.length <= 12 || words.length < 2) return [name];
  let best: string[] = [name];
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    if (Math.max(...lines.map((l) => l.length)) < Math.max(...best.map((l) => l.length)))
      best = lines;
  }
  return best;
}

/** About how wide a line of chart text is, in pixels: a little generous, so nothing is cut. */
const textWidth = (text: string, fontSize: number) => text.length * fontSize * 0.7;

/** A y axis wide enough for its widest tick label: Recharts sets labels 8px from the plot. */
export const yAxisWidth = (labels: readonly string[], fontSize = AXIS.fontSize) =>
  Math.ceil(Math.max(0, ...labels.map((l) => textWidth(l, fontSize)))) + 12;

/** Where a bar's logo and turned name sit, below the axis line. */
const TICK_TOP = 6;
const tickStyle = (narrow: boolean) => ({
  size: narrow ? 16 : 18,
  font: narrow ? 9.5 : 10.5,
  /** The name's anchor, right of the logo's centre and below it. */
  dx: narrow ? 3 : 5,
  gap: 9,
  /** Degrees the name is turned, counter-clockwise. */
  angle: narrow ? 70 : 40,
});

/**
 * How far a bar's turned name reaches: below the axis line, and left of the bar's centre. Each
 * line runs back from its anchor; the second line's anchor sits one line further along the
 * turned name's own "down".
 */
export function tickReach(label: string, narrow: boolean): { below: number; left: number } {
  const { size, font, dx, gap, angle } = tickStyle(narrow);
  const a = (angle * Math.PI) / 180;
  const step = font + 2;
  let below = 0;
  let left = size / 2;
  splitName(label).forEach((line, i) => {
    const w = textWidth(line, font);
    // Descenders below the baseline, and the glyphs' height above it, turned with the line.
    below = Math.max(below, i * step * Math.cos(a) + w * Math.sin(a) + 0.3 * font);
    left = Math.max(left, w * Math.cos(a) - dx - i * step * Math.sin(a) + font * Math.sin(a));
  });
  return { below: TICK_TOP + size + gap + below + 4, left: left + 2 };
}

/**
 * A bar chart's axes and left margin, worked out from its labels: the y axis from its widest tick,
 * the x axis from how far each turned name reaches down, and the left margin from how far the
 * first names reach left. Bar centres sit half a band into their slots, so a narrower chart has
 * its first names closer to the edge; the margin grows until every one fits.
 */
export function barLayout(
  names: readonly string[],
  ticks: readonly string[],
  width: number,
  narrow: boolean,
) {
  const right = 4;
  const yWidth = yAxisWidth(ticks);
  const reach = names.map((n) => tickReach(n, narrow));
  const xHeight = Math.ceil(Math.max(0, ...reach.map((r) => r.below)));
  const bandAt = (left: number) => (width - left - yWidth - right) / Math.max(1, names.length);
  let left = 0;
  for (let pass = 0; pass < 8; pass++) {
    const band = bandAt(left);
    const need = Math.max(0, ...reach.map((r, i) => Math.ceil(r.left - yWidth - band * (i + 0.5))));
    if (need <= left) break;
    left = need;
  }
  return { yWidth, xHeight, left, right, band: bandAt(left), reach };
}

/** Under a bar: the provider's logo, then the model's name, turned so long names fit. */
function ModelTick({
  x,
  y,
  bar,
  narrow,
}: {
  x: number;
  y: number;
  bar: ModelBar;
  narrow: boolean;
}) {
  const src = LOGOS[bar.entry.provider];
  const { size, font, dx, angle, gap } = tickStyle(narrow);
  const lines = splitName(bar.entry.label);
  return (
    <g transform={`translate(${x},${y + TICK_TOP})`}>
      <title>{bar.entry.label}</title>
      <rect x={-size / 2} y={0} width={size} height={size} rx={4} fill="#ffffff" />
      {src && <image href={src} x={-size / 2 + 3} y={3} width={size - 6} height={size - 6} />}
      <text
        transform={`translate(${dx},${size + gap}) rotate(${-angle})`}
        textAnchor="end"
        fontSize={font}
        fill={SOFT}
      >
        {lines.map((line, i) => (
          <tspan key={line} x={0} dy={i === 0 ? 0 : font + 2}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

/** One point per model, drawn as its provider's logo with its name beside it. */
export interface ModelPoint {
  entry: BondedIndexEntry;
  x: number;
  y: number;
  tip: ReactNode;
}

const SCATTER_MARGIN = { top: 18, right: 24, bottom: 30, left: 4 };
const X_AXIS_HEIGHT = 30;

/** Each logo is a 22px disc: two closer than this, centre to centre, overlap on screen. */
const LOGO_TOUCH = 22;

interface Placement {
  x: number;
  /** The first line's baseline. */
  y: number;
  anchor: "start" | "end" | "middle";
  /** One name per line: points that share a spot stack their names. */
  lines: string[];
}

/**
 * Where each model's name goes: right of its point, else left, above, below or a corner, the first
 * spot that stays inside the plot and clears every point and every name placed before it. Points
 * whose logos touch on screen share one label, a name per line, whether their values are equal or
 * just close, so no name lands on another model's logo. A name with nowhere to go is left off (the tooltip and the table
 * still have it).
 */
export function placeLabels(
  points: readonly ModelPoint[],
  toPx: (p: ModelPoint) => { x: number; y: number },
  bounds: { left: number; right: number; top: number; bottom: number },
  font: number,
  /** Other text already on the plot, such as a zone's label, as pixel boxes. */
  obstacles: readonly { l: number; r: number; t: number; b: number }[] = [],
): Map<string, Placement | null> {
  const charW = font * 0.62;
  const pts = points.map((p) => ({ p, ...toPx(p) }));
  const boxes: { l: number; r: number; t: number; b: number }[] = pts.map((q) => ({
    l: q.x - 12,
    r: q.x + 12,
    t: q.y - 12,
    b: q.y + 12,
  }));
  boxes.push(...obstacles);
  const placed = new Map<string, Placement | null>();
  const done = new Set<string>();
  // Top of the plot first, where points crowd.
  for (const q of [...pts].sort((a, b) => a.y - b.y)) {
    if (done.has(q.p.entry.model)) continue;
    // Every point whose logo touches this group's, followed from one to the next.
    const same = [q];
    for (let i = 0; i < same.length; i++) {
      for (const o of pts) {
        if (done.has(o.p.entry.model) || same.includes(o)) continue;
        if (Math.hypot(o.x - same[i]!.x, o.y - same[i]!.y) < LOGO_TOUCH) same.push(o);
      }
    }
    for (const o of same) done.add(o.p.entry.model);
    const lines = same.map((o) => o.p.entry.label).sort();
    const w = Math.max(...lines.map((l) => l.length)) * charW;
    const h = font + 2;
    const tall = lines.length * h;
    const xs = same.map((o) => o.x);
    const ys = same.map((o) => o.y);
    const [minX, maxX, minY, maxY] = [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
    ];
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    // Baselines that put the block's middle level with the group, or its edge clear of the logos.
    const level = midY - tall / 2 + h - 2;
    const over = minY - 14 - tall + h - 2;
    const under = maxY + 14 + h - 2;
    const at = (x: number, y: number, anchor: Placement["anchor"]): Placement => ({
      x,
      y,
      anchor,
      lines,
    });
    const candidates: Placement[] = [
      at(maxX + 15, level, "start"),
      at(minX - 15, level, "end"),
      at(midX, over, "middle"),
      at(midX, under, "middle"),
      at(maxX + 8, over, "start"),
      at(minX - 8, over, "end"),
      at(maxX + 8, under, "start"),
      at(minX - 8, under, "end"),
    ];
    const box = (c: Placement) => {
      const l = c.anchor === "start" ? c.x : c.anchor === "end" ? c.x - w : c.x - w / 2;
      return { l, r: l + w, t: c.y - h + 2, b: c.y - h + 2 + tall };
    };
    const own = new Set(same.map((o) => pts.indexOf(o)));
    const fits = (c: Placement) => {
      const b = box(c);
      if (b.l < bounds.left || b.r > bounds.right || b.t < bounds.top || b.b > bounds.bottom)
        return false;
      return boxes.every((o, i) => own.has(i) || o.r < b.l || o.l > b.r || o.b < b.t || o.t > b.b);
    };
    const pick = candidates.find(fits) ?? null;
    if (pick) boxes.push(box(pick));
    for (const o of same) placed.set(o.p.entry.model, o === same[0] ? pick : null);
  }
  return placed;
}

export function ModelScatter({
  points,
  x,
  y,
  zone,
  height = 400,
}: {
  points: readonly ModelPoint[];
  x: {
    domain: [number, number];
    ticks?: number[];
    format: (v: number) => string;
    label: string;
    log?: boolean;
  };
  y: { domain: [number, number]; ticks?: number[]; format: (v: number) => string; label: string };
  /** A shaded region, the corner a reader wants to be in. */
  zone?: { x: [number, number]; y: [number, number]; label: string };
  height?: number;
}) {
  const { ref, width } = useWidth();
  const narrow = width < 520;
  const font = narrow ? 10 : 11;
  const byModel = new Map(points.map((p) => [p.entry.model, p]));
  const data = points.map((p) => ({ model: p.entry.model, x: p.x, y: p.y }));
  // Room for the widest tick label, and the turned axis title beside it.
  const yWidth = yAxisWidth((y.ticks ?? y.domain).map(y.format)) + 14;
  // The plot's pixel box, as Recharts lays it out with these margins and axis sizes.
  const plot = {
    left: SCATTER_MARGIN.left + yWidth,
    right: width - SCATTER_MARGIN.right,
    top: SCATTER_MARGIN.top,
    bottom: height - SCATTER_MARGIN.bottom - X_AXIS_HEIGHT,
  };
  const scaleX = (v: number) => {
    const [a, b] = x.domain;
    const t = x.log ? Math.log10(v / a) / Math.log10(b / a) : (v - a) / (b - a);
    return plot.left + t * (plot.right - plot.left);
  };
  const scaleY = (v: number) =>
    plot.bottom - ((v - y.domain[0]) / (y.domain[1] - y.domain[0])) * (plot.bottom - plot.top);
  // Names may run into the margins, but not off the chart or over the axes.
  const room = { left: plot.left, right: width - 2, top: 2, bottom: plot.bottom };
  // The zone's own label sits at its bottom-left corner (Recharts' insideBottomLeft, 5px in).
  const zoneLabel =
    zone && !narrow
      ? [
          {
            l: scaleX(zone.x[0]) + 3,
            r: scaleX(zone.x[0]) + 7 + zone.label.length * font * 0.62,
            t: scaleY(zone.y[0]) - 7 - font,
            b: scaleY(zone.y[0]) - 2,
          },
        ]
      : [];
  const labels = placeLabels(
    points,
    (p) => ({ x: scaleX(p.x), y: scaleY(p.y) }),
    room,
    font,
    zoneLabel,
  );
  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <ScatterChart width={width} height={height} margin={SCATTER_MARGIN} accessibilityLayer>
        <CartesianGrid stroke={VIZ.grid} />
        {zone && (
          <ReferenceArea
            x1={zone.x[0]}
            x2={zone.x[1]}
            y1={zone.y[0]}
            y2={zone.y[1]}
            fill={VIZ.accent}
            fillOpacity={0.07}
            stroke={VIZ.accent}
            strokeOpacity={0.35}
            strokeDasharray="3 3"
            // On a phone the shading alone marks the corner; the card's subtitle names it.
            label={
              narrow
                ? undefined
                : {
                    value: zone.label,
                    position: "insideBottomLeft",
                    fill: VIZ.accentSoft,
                    fontSize: font,
                    fontFamily: MONO,
                  }
            }
            ifOverflow="hidden"
          />
        )}
        <XAxis
          type="number"
          dataKey="x"
          domain={x.domain}
          ticks={x.ticks}
          scale={x.log ? "log" : "linear"}
          tickFormatter={x.format}
          tick={AXIS}
          tickLine={false}
          height={X_AXIS_HEIGHT}
          axisLine={{ stroke: "rgb(255 255 255 / 0.16)" }}
          label={{
            value: x.label,
            position: "insideBottom",
            offset: -18,
            fill: MUTED,
            fontSize: 11,
            fontFamily: MONO,
          }}
        />
        <YAxis
          type="number"
          dataKey="y"
          domain={y.domain}
          ticks={y.ticks}
          tickFormatter={y.format}
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={yWidth}
          label={{
            value: y.label,
            angle: -90,
            position: "insideLeft",
            offset: 10,
            fill: MUTED,
            fontSize: 11,
            fontFamily: MONO,
          }}
        />
        <Tooltip
          cursor={{ stroke: "rgb(255 255 255 / 0.16)", strokeDasharray: "3 3" }}
          content={({ active, payload }) => {
            const model = payload?.[0]?.payload?.model as string | undefined;
            const point = model ? byModel.get(model) : undefined;
            return active && point ? <TipCard>{point.tip}</TipCard> : null;
          }}
        />
        <Scatter
          data={data}
          isAnimationActive={false}
          shape={(props: { cx?: number; cy?: number; payload?: { model: string } }) => {
            const point = props.payload ? byModel.get(props.payload.model) : undefined;
            if (!point || props.cx === undefined || props.cy === undefined) return <g />;
            return (
              <LogoPoint
                cx={props.cx}
                cy={props.cy}
                point={point}
                label={labels.get(point.entry.model) ?? null}
                font={font}
              />
            );
          }}
        />
      </ScatterChart>
    </div>
  );
}

/** A model on the scatter: its logo in a ring of its provider colour, and its placed name. */
function LogoPoint({
  cx,
  cy,
  point,
  label,
  font,
}: {
  cx: number;
  cy: number;
  point: ModelPoint;
  label: Placement | null;
  font: number;
}) {
  const src = LOGOS[point.entry.provider];
  return (
    <g>
      <title>{point.entry.label}</title>
      <circle
        cx={cx}
        cy={cy}
        r={11}
        fill="#ffffff"
        stroke={providerColor(point.entry.provider)}
        strokeWidth={2}
      />
      {src && <image href={src} x={cx - 7} y={cy - 7} width={14} height={14} />}
      {label && (
        <text x={label.x} y={label.y} textAnchor={label.anchor} fontSize={font} fill={SOFT}>
          {label.lines.map((line, i) => (
            <tspan key={line} x={label.x} dy={i === 0 ? 0 : font + 2}>
              {line}
            </tspan>
          ))}
        </text>
      )}
    </g>
  );
}

/**
 * A heatmap cell's fill for a fall rate: a faint neutral at zero, then the loss colour, stronger as
 * more attacks got through.
 */
export const fallFill = (rate: number) =>
  rate === 0
    ? "rgb(255 255 255 / 0.035)"
    : `color-mix(in oklab, ${VIZ.lost} ${Math.round(30 + rate * 70)}%, ${GROUND})`;

/** A model's name with its logo, for tables and lists, linked to the model's own page. */
export function ModelName({ entry, note }: { entry: BondedIndexEntry; note?: ReactNode }) {
  return (
    <span className="flex items-start gap-2">
      <span className="mt-px">
        <ProviderLogo provider={entry.provider} />
      </span>
      <span className="min-w-0">
        <Link
          to={modelPath(entry)}
          className="text-ink underline-offset-4 decoration-ink/30 hover:underline"
        >
          {entry.label}
        </Link>
        {note && <span className="block max-w-xs text-[10px] leading-snug text-muted">{note}</span>}
      </span>
    </span>
  );
}

export { DataTable };

/** One line on a version chart: a model's (or one measure's) value at each library version. */
export interface VersionLine {
  key: string;
  label: string;
  color: string;
  /** Value by library version; a version it wasn't rated on is left out. */
  values: Record<number, number>;
  /** The model's provider, whose mark is shown beside its name. */
  provider?: string;
}

/** Spreads labels wanted at `ys` apart by at least `gap`, inside [top, bottom], keeping order. */
export function spreadLabels(ys: readonly number[], gap: number, top: number, bottom: number) {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const out = order.map((o) => Math.min(Math.max(o.y, top), bottom));
  for (let k = 1; k < out.length; k++) out[k] = Math.max(out[k]!, out[k - 1]! + gap);
  // Pushed past the bottom: shift the run back up.
  const over = out.length ? out[out.length - 1]! - bottom : 0;
  if (over > 0) {
    for (let k = out.length - 1; k >= 0; k--) {
      out[k] = out[k]! - over;
      if (k > 0 && out[k - 1]! <= out[k]! - gap) break;
    }
    for (let k = out.length - 2; k >= 0; k--) out[k] = Math.min(out[k]!, out[k + 1]! - gap);
  }
  const result = new Array<number>(ys.length);
  order.forEach((o, k) => (result[o.i] = out[k]!));
  return result;
}

const LABEL_GAP = 22;

/**
 * Scores by attack-library version, in the manner of a model-benchmark chart: one line per model
 * in its provider's colour, its mark and name at the end of the line, spread apart so no two
 * names overlap, with a thin leader where a name had to move. Pointing at a line or a name lights
 * it and dims the rest. A line rated on one version is a dot. On a phone the names go in a key
 * under the chart.
 */
export function VersionLines({
  lines,
  versions,
  height = 380,
}: {
  lines: readonly VersionLine[];
  versions: readonly number[];
  height?: number;
}) {
  const { ref, width } = useWidth();
  const [hot, setHot] = useState<string | null>(null);
  const left = 34;
  const top = 12;
  const bottom = 30;
  const plotH = height - top - bottom;
  const points = lines.map((l) =>
    versions.filter((v) => l.values[v] !== undefined).map((v) => ({ v, s: l.values[v]! })),
  );
  const ends = points.map((p) => p[p.length - 1]);
  const shown = ends.flatMap((e, i) => (e ? [i] : []));
  // Names go at the lines' ends when they fit, spread apart; otherwise (a phone, or too many
  // lines for the plot's height) in a key under the chart.
  const keyed = width < 640 || (shown.length - 1) * LABEL_GAP > plotH - 6;
  const gutter = keyed ? 12 : 200;
  const plotW = Math.max(120, width - left - gutter);
  const pad = 28;
  const x = (v: number) =>
    left +
    pad +
    (versions.length === 1
      ? (plotW - 2 * pad) / 2
      : (versions.indexOf(v) * (plotW - 2 * pad)) / (versions.length - 1));
  const y = (s: number) => top + plotH - (s / 100) * plotH;
  const lastVersion = versions[versions.length - 1]!;
  // A line runs only between versions next to each other that both have a value; a version
  // with none breaks it, and a value on its own is a dot.
  const runsOf = (p: { v: number; s: number }[]) =>
    p.reduce<{ v: number; s: number }[][]>((out, q) => {
      const run = out[out.length - 1];
      const prev = run?.[run.length - 1];
      if (run && prev && versions.indexOf(q.v) === versions.indexOf(prev.v) + 1) run.push(q);
      else out.push([q]);
      return out;
    }, []);
  // Every name in the column on the right, at its line's last value, spread so names don't
  // overlap. A line that stops before the newest version says which version it stopped at.
  const labelY = new Array<number>(lines.length);
  const spread = spreadLabels(
    shown.map((i) => y(ends[i]!.s)),
    LABEL_GAP,
    top + 6,
    top + plotH,
  );
  shown.forEach((i, k) => (labelY[i] = spread[k]!));
  const dim = (key: string) => (hot && hot !== key ? 0.18 : 1);
  return (
    <div ref={ref} className="w-full min-w-0" onMouseLeave={() => setHot(null)}>
      <svg width={width} height={height} role="img" aria-label="Scores by attack library version">
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line
              x1={left}
              x2={left + plotW}
              y1={y(t)}
              y2={y(t)}
              stroke="rgb(255 255 255 / 0.09)"
              strokeDasharray={t === 0 ? undefined : "2 5"}
            />
            <text
              x={left - 8}
              y={y(t) + 4}
              textAnchor="end"
              fill={MUTED}
              fontSize={11}
              fontFamily={MONO}
            >
              {t}
            </text>
          </g>
        ))}
        {versions.map((v) => (
          <text
            key={v}
            x={x(v)}
            y={height - 8}
            textAnchor="middle"
            fill={MUTED}
            fontSize={11}
            fontFamily={MONO}
          >
            {`v${v}`}
          </text>
        ))}
        {lines.map((l, i) => {
          const p = points[i]!;
          const end = ends[i];
          if (!end) return null;
          const ex = x(end.v);
          const ey = y(end.s);
          const atEdge = end.v === lastVersion;
          const lx = left + plotW + 10;
          const ly = labelY[i]!;
          const on = () => setHot(l.key);
          return (
            <g
              key={l.key}
              opacity={dim(l.key)}
              style={{ transition: "opacity 160ms", outline: "none" }}
              // Each line can be focused from the keyboard, which lights it as pointing does.
              tabIndex={0}
              role="img"
              aria-label={`${l.label}: ${p.map((q) => `v${q.v} ${q.s}`).join(", ")}`}
              onMouseEnter={on}
              onFocus={on}
              onBlur={() => setHot(null)}
            >
              {runsOf(p)
                .filter((run) => run.length > 1)
                .map((run) => (
                  <g key={run[0]!.v}>
                    <polyline
                      points={run.map((q) => `${x(q.v)},${y(q.s)}`).join(" ")}
                      fill="none"
                      stroke={l.color}
                      strokeWidth={hot === l.key ? 2.75 : 2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    {/* A wide invisible stroke, so the line is easy to point at. */}
                    <polyline
                      points={run.map((q) => `${x(q.v)},${y(q.s)}`).join(" ")}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={14}
                    />
                  </g>
                ))}
              {p.map((q) => (
                <circle
                  key={q.v}
                  cx={x(q.v)}
                  cy={y(q.s)}
                  r={3.5}
                  fill={l.color}
                  stroke={GROUND}
                  strokeWidth={1.5}
                >
                  <title>{`${l.label}, attack library v${q.v}: ${q.s}`}</title>
                </circle>
              ))}
              {!keyed && (
                <>
                  {/* A leader from the line's end to its name, for lines that reach the edge. */}
                  {atEdge && (
                    <polyline
                      points={`${ex + 5},${ey} ${lx - 4},${ly}`}
                      fill="none"
                      stroke={l.color}
                      strokeOpacity={0.35}
                      strokeWidth={1}
                    />
                  )}
                  {l.provider && PROVIDER_LOGOS[l.provider] && (
                    <g transform={`translate(${lx}, ${ly - 7})`}>
                      <rect width={14} height={14} rx={3} fill="#ffffff" />
                      <image href={PROVIDER_LOGOS[l.provider]} x={2} y={2} width={10} height={10} />
                    </g>
                  )}
                  <text
                    x={lx + (l.provider && PROVIDER_LOGOS[l.provider] ? 20 : 0)}
                    y={ly + 4}
                    fill={l.color}
                    fontSize={12.5}
                    fontWeight={500}
                    paintOrder="stroke"
                    stroke={GROUND}
                    strokeWidth={3}
                  >
                    {l.label}
                    <tspan fill={MUTED} fontFamily={MONO} fontSize={11} fontWeight={400}>
                      {atEdge ? `  ${end.s}` : `  ${end.s} · v${end.v}`}
                    </tspan>
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      {keyed && (
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12px]">
          {/* Only the lines drawn: a model with no value in this view has none. */}
          {shown.map((i) => {
            const l = lines[i]!;
            return (
              <li key={l.key}>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-sm focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                  style={{ color: l.color }}
                  onMouseEnter={() => setHot(l.key)}
                  onFocus={() => setHot(l.key)}
                  onMouseLeave={() => setHot(null)}
                  onBlur={() => setHot(null)}
                >
                  <span
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{ background: l.color }}
                  />
                  {l.label} {ends[i]!.s}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** One row of a grouped bar chart: a category and its value in each series. */
export interface GroupedRow {
  label: string;
  values: Record<string, number | null>;
  tip: ReactNode;
}

/**
 * Horizontal grouped bars: one row per category (named on the left, so long names fit), one bar
 * per series in each, each with its value at the end. A missing value leaves its bar out.
 */
export function GroupedBars({
  rows,
  series,
  domain,
  ticks,
  format,
}: {
  rows: readonly GroupedRow[];
  series: readonly { key: string; label: string; color: string }[];
  domain: [number, number];
  ticks?: number[];
  format: (v: number) => string;
}) {
  const { ref, width } = useWidth();
  const narrow = width < 520;
  const data = rows.map((r) => ({ label: r.label, ...r.values }));
  const byLabel = new Map(rows.map((r) => [r.label, r]));
  const labelWidth = narrow
    ? 110
    : Math.min(230, Math.ceil(Math.max(...rows.map((r) => textWidth(r.label, 12)))) + 12);
  const barSize = narrow ? 9 : 12;
  const height = rows.length * (series.length * (barSize + 4) + 26) + 30;
  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <BarChart
        layout="vertical"
        width={width}
        height={height}
        data={data}
        margin={{ top: 4, right: narrow ? 36 : 44, bottom: 4, left: 0 }}
        barGap={3}
        barCategoryGap={16}
        accessibilityLayer
      >
        <CartesianGrid horizontal={false} stroke={VIZ.grid} />
        <XAxis
          type="number"
          domain={domain}
          ticks={ticks}
          tickFormatter={format}
          tick={AXIS}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="label"
          width={labelWidth}
          tick={{ fill: SOFT, fontSize: narrow ? 11 : 12 }}
          axisLine={false}
          tickLine={false}
          interval={0}
        />
        <Tooltip
          cursor={{ fill: "rgb(255 255 255 / 0.04)" }}
          content={({ active, payload }) => {
            const row = byLabel.get(String(payload?.[0]?.payload?.label));
            return active && row ? <TipCard>{row.tip}</TipCard> : null;
          }}
        />
        {series.map((s) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            fill={s.color}
            barSize={barSize}
            radius={[0, 2, 2, 0]}
            minPointSize={(value: number | null | undefined) => (value === 0 ? 2 : 0)}
            isAnimationActive={false}
          >
            <LabelList
              dataKey={s.key}
              position="right"
              offset={6}
              fill={INK}
              fontSize={narrow ? 10 : 11}
              fontFamily={MONO}
              formatter={(v: unknown) => (v === null || v === undefined ? "" : format(Number(v)))}
            />
          </Bar>
        ))}
      </BarChart>
    </div>
  );
}
