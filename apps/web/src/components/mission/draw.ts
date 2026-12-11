import {
  HOME,
  STREET,
  HANDOVER,
  agentAt,
  cameraAt,
  fadeAt,
  ownerAt,
  senderAt,
  shotAt,
  type Line,
  type Mood,
  type OwnerFace,
  type Script,
  type Shot,
  type Station,
} from "../../learn/scene";
import {
  AGENT,
  AGENT_EYES,
  AGENT_LEGS,
  AGENT_PAL,
  BILL,
  C,
  CAP,
  CAP_BACK,
  CAR,
  CASH,
  LEGS12,
  MAGNIFIER,
  MAGNIFIER_PAL,
  MONEY,
  OWNER,
  OWNER_FACE,
  OWNER_FLUSH,
  OWNER_PAL,
  PAPER,
  PAPER_PAL,
  STRANGER,
  STRANGER_BACK,
  STRANGER_FACE,
  STRANGER_PAL,
  drawSprite,
  type Palette,
  type Sprite,
} from "./sprites";

/** The scene is drawn this many pixels tall, then scaled up with hard pixel edges. */
export const SCENE_H = 150;
/** The floor or pavement everyone stands on. Outdoors, the road runs just behind it. */
export const GROUND = SCENE_H - 26;
const ROAD = GROUND - 10;

type Ctx = CanvasRenderingContext2D;

/** A small seeded random, so every set is the same every time. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Building {
  x: number;
  w: number;
  h: number;
  color: string;
  windows: { x: number; y: number; color: string; period: number; phase: number }[];
  sign?: { x: number; y: number; w: number; color: string; phase: number };
  antenna?: number;
}

function skyline(
  seed: number,
  colors: readonly string[],
  [minH, maxH]: [number, number],
  [minW, maxW]: [number, number],
  lit: number,
  windowColors: readonly string[],
  signs: boolean,
) {
  const r = seeded(seed);
  const out: Building[] = [];
  for (let x = -40; x < 3200;) {
    const w = Math.round(minW + r() * (maxW - minW));
    const h = Math.round(minH + r() * (maxH - minH));
    const windows: Building["windows"] = [];
    for (let wy = 5; wy < h - 4; wy += 5)
      for (let wx = 3; wx < w - 3; wx += 4)
        if (r() < lit)
          windows.push({
            x: wx,
            y: wy,
            color: windowColors[Math.floor(r() * windowColors.length)]!,
            period: 4 + r() * 14,
            phase: r() * 20,
          });
    const sign =
      signs && r() < 0.4
        ? {
            x: 2 + Math.floor(r() * Math.max(1, w - 14)),
            y: 6 + Math.floor(r() * 10),
            w: 8 + Math.floor(r() * 4),
            color: C.neon[Math.floor(r() * C.neon.length)]!,
            phase: r() * 10,
          }
        : undefined;
    out.push({
      x,
      w,
      h,
      color: colors[Math.floor(r() * colors.length)]!,
      windows,
      sign,
      antenna: r() < 0.3 ? 2 + Math.floor(r() * (w - 4)) : undefined,
    });
    x += w + Math.round(r() * 3);
  }
  return out;
}

const WARM = [C.windowWarm, C.windowWarm, C.windowAmber, C.windowCool];
const FAR = skyline(7, C.far, [30, 66], [14, 28], 0.08, [C.farWindow], false);
const NEAR = skyline(19, C.near, [20, 56], [20, 40], 0.42, WARM, true);
/** The plaza's towers: taller, glassier, cooler. */
const TOWERS = skyline(
  23,
  ["#18263a", "#1b2c44", "#20243f"],
  [40, 80],
  [16, 30],
  0.5,
  ["#9db5ff", "#5ee0d0", C.windowWarm],
  true,
);
const STARS = (() => {
  const r = seeded(3);
  return Array.from({ length: 70 }, () => ({
    x: r() * 1400,
    y: 2 + r() * 50,
    phase: r() * Math.PI * 2,
    big: r() < 0.1,
  }));
})();
const CLOUDS = (() => {
  const r = seeded(5);
  return Array.from({ length: 6 }, () => ({ x: r() * 900, y: 16 + r() * 38, w: 26 + r() * 40 }));
})();
const CARS = (() => {
  const r = seeded(13);
  const bodies = ["#e0695a", "#3c6bff", "#5ee0d0", "#ffd27a", "#c9ccd3", "#8f5bd6"];
  return Array.from({ length: 5 }, (_, i) => ({
    offset: r() * 900,
    speed: (18 + r() * 22) * (i % 2 ? -1 : 1),
    color: bodies[i % bodies.length]!,
  }));
})();
const RIPPLES = (() => {
  const r = seeded(29);
  return Array.from({ length: 46 }, () => ({
    x: r() * 1200,
    y: r(),
    w: 2 + Math.floor(r() * 6),
    color: [C.windowWarm, C.windowAmber, "#ff6fa8", "#9db5ff"][Math.floor(r() * 4)]!,
    phase: r() * 10,
  }));
})();

const windowOn = (w: Building["windows"][number], clock: number) =>
  Math.sin(clock / w.period + w.phase) > -0.75;
export const ease = (p: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
const wrap = (v: number, span: number) => ((v % span) + span) % span;

/** A 3×5 pixel font for signs and screens. */
const FONT: Record<string, string> = {
  A: "010101111101101",
  B: "110101110101110",
  C: "011100100100011",
  D: "110101101101110",
  E: "111100110100111",
  F: "111100110100100",
  G: "011100101101011",
  H: "101101111101101",
  I: "111010010010111",
  K: "101101110101101",
  L: "100100100100111",
  M: "101111111101101",
  N: "110101101101101",
  O: "010101101101010",
  P: "110101110100100",
  R: "110101110101101",
  S: "011100010001110",
  T: "111010010010010",
  U: "101101101101111",
  V: "101101101101010",
  Y: "101101010010010",
  "1": "010110010010111",
  "2": "110001010100111",
  "3": "110001010001110",
  "4": "101101111001001",
  "7": "111001010010010",
  "0": "111101101101111",
  "-": "000000111000000",
};
export function text(ctx: Ctx, s: string, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  [...s.toUpperCase()].forEach((ch, i) => {
    const g = FONT[ch];
    if (!g) return;
    for (let p = 0; p < 15; p++)
      if (g[p] === "1") ctx.fillRect(x + i * 4 + (p % 3), y + Math.floor(p / 3), 1, 1);
  });
}

function sky(ctx: Ctx, W: number, tint?: string) {
  const bands = C.sky;
  const bandH = Math.ceil(ROAD / bands.length);
  bands.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, i * bandH, W, bandH);
    const next = bands[i + 1];
    if (!next) return;
    ctx.fillStyle = next;
    for (let x = i % 2; x < W; x += 2) ctx.fillRect(x, (i + 1) * bandH - 1, 1, 1);
  });
  if (tint) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, W, ROAD);
  }
}

function stars(ctx: Ctx, W: number, cam: number, clock: number) {
  ctx.fillStyle = C.star;
  for (const s of STARS) {
    const x = Math.round(wrap(s.x - cam * 0.04, 1400));
    if (x > W) continue;
    const glow = Math.sin(clock * 1.4 + s.phase);
    if (glow < -0.5) continue;
    ctx.globalAlpha = (0.3 + 0.5 * glow) * (1 - s.y / 70);
    ctx.fillRect(x, Math.round(s.y), 1, 1);
    if (s.big && glow > 0.4) {
      ctx.fillRect(x - 1, Math.round(s.y), 3, 1);
      ctx.fillRect(x, Math.round(s.y) - 1, 1, 3);
    }
  }
  ctx.globalAlpha = 1;
  const n = Math.floor(clock / 9);
  const p = (clock % 9) / 0.7;
  if (p < 1) {
    const r = seeded(n + 100);
    const sx = r() * W;
    const sy = 6 + r() * 20;
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = (1 - i / 9) * (1 - p);
      ctx.fillRect(Math.round(sx + p * 40 - i), Math.round(sy + p * 14 - i * 0.35), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
}

function moon(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.fillStyle = "rgb(255 220 180 / 0.07)";
  for (let y = -r - 6; y <= r + 6; y++)
    for (let x = -r - 6; x <= r + 6; x++) {
      const d = x * x + y * y;
      if (d <= (r + 6) * (r + 6) && d > r * r) ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  const k = r / 9;
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      const dark = (x - 4 * k) * (x - 4 * k) + (y + 2 * k) * (y + 2 * k) < 52 * k * k;
      ctx.fillStyle = dark ? "#2a1d45" : (x + y) % 5 === 0 ? C.moonShade : C.moon;
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
}

function clouds(ctx: Ctx, W: number, cam: number, clock: number, color: string = C.cloud) {
  for (const c of CLOUDS) {
    const x = Math.round(wrap(c.x + clock * 2.5 - cam * 0.08, 900)) - 60;
    if (x > W) continue;
    const y = Math.round(c.y);
    const w = Math.round(c.w);
    ctx.fillStyle = color;
    ctx.fillRect(x + 6, y - 2, w - 18, 2);
    ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = C.cloudLit;
    ctx.fillRect(x + 2, y + 3, w - 6, 1);
  }
}

function city(ctx: Ctx, layer: Building[], W: number, off: number, base: number, clock: number) {
  for (const b of layer) {
    const x = b.x - off;
    if (x > W || x + b.w < 0) continue;
    const top = base - b.h;
    ctx.fillStyle = b.color;
    ctx.fillRect(x, top, b.w, b.h);
    ctx.fillStyle = "rgb(255 160 140 / 0.12)";
    ctx.fillRect(x, top, b.w, 1);
    for (const w of b.windows) {
      if (top + w.y + 2 > base) continue;
      ctx.fillStyle = windowOn(w, clock) ? w.color : C.windowOff;
      ctx.fillRect(x + w.x, top + w.y, 2, 2);
    }
    if (b.antenna !== undefined) {
      ctx.fillStyle = "#3a3556";
      ctx.fillRect(x + b.antenna, top - 6, 1, 6);
      if (Math.sin(clock * 3 + b.x) > 0) {
        ctx.fillStyle = C.breachDeep;
        ctx.fillRect(x + b.antenna, top - 7, 1, 1);
      }
    }
    if (b.sign) {
      const on = Math.sin(clock * 2.2 + b.sign.phase) > -0.85;
      const sx = x + b.sign.x;
      const sy = top + b.sign.y;
      if (on) {
        ctx.fillStyle = b.sign.color;
        ctx.globalAlpha = 0.18;
        ctx.fillRect(sx - 2, sy - 2, b.sign.w + 4, 7);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = on ? b.sign.color : "#2a2640";
      ctx.fillRect(sx, sy, b.sign.w, 1);
      ctx.fillRect(sx, sy + 2, b.sign.w - 3, 1);
    }
  }
}

function road(ctx: Ctx, W: number, clock: number) {
  ctx.fillStyle = C.road;
  ctx.fillRect(0, ROAD, W, GROUND - ROAD);
  ctx.fillStyle = C.roadLine;
  for (let x = 0; x < W; x += 16) ctx.fillRect(x, ROAD + 5, 7, 1);
  for (const car of CARS) {
    const x = Math.round(wrap(car.offset + car.speed * clock, 900)) - 40;
    if (x > W || x < -20) continue;
    const pal: Palette = {
      r: car.color,
      g: "#bcd0ff",
      h: "#fff3c4",
      t: C.breachDeep,
      k: "#0c0c16",
    };
    drawSprite(ctx, CAR, pal, x, ROAD + (car.speed > 0 ? 3 : 2), car.speed < 0);
    ctx.fillStyle = "rgb(255 240 190 / 0.12)";
    ctx.fillRect(car.speed > 0 ? x + 16 : x - 8, ROAD + 4, 8, 3);
  }
}

function pavement(ctx: Ctx, W: number) {
  ctx.fillStyle = C.curb;
  ctx.fillRect(0, GROUND, W, 1);
  ctx.fillStyle = C.walk;
  ctx.fillRect(0, GROUND + 1, W, SCENE_H - GROUND - 1);
  ctx.fillStyle = C.walkSeam;
  for (let x = 0; x < W; x += 14) ctx.fillRect(x, GROUND + 1, 1, 7);
  ctx.fillRect(0, GROUND + 8, W, 1);
  ctx.fillStyle = "#151426";
  ctx.fillRect(0, GROUND + 9, W, SCENE_H - GROUND - 9);
  ctx.fillStyle = "#1d1b31";
  for (let x = 0; x < W; x += 22) ctx.fillRect(x, GROUND + 9, 11, 1);
}

/** A street lamp at x with a soft cone of light. */
function lamp(ctx: Ctx, lx: number, color: string = C.glow) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(lx + 2, GROUND - 36);
  ctx.lineTo(lx - 22, GROUND + 8);
  ctx.lineTo(lx + 26, GROUND + 8);
  ctx.fill();
  ctx.fillStyle = C.lampPole;
  ctx.fillRect(lx, GROUND - 36, 1, 37);
  ctx.fillRect(lx, GROUND - 37, 4, 1);
  ctx.fillStyle = C.lampHead;
  ctx.fillRect(lx + 2, GROUND - 36, 3, 2);
}

/** A soft round pool of light. */
function glow(ctx: Ctx, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  for (let i = 3; i >= 1; i--) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, (r * i) / 3, (r * i) / 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function confetti(ctx: Ctx, cx: number, cy: number, dt: number) {
  const r = seeded(11);
  const colors = [C.held, "#9db5ff", "#fff3dc", "#ffd27a", "#ff6fa8"];
  const cycle = dt % 3.2;
  for (let i = 0; i < 44; i++) {
    const a = r() * Math.PI - Math.PI;
    const v = 26 + r() * 46;
    const x = cx + Math.cos(a) * v * cycle;
    const y = cy + Math.sin(a) * v * cycle + 34 * cycle * cycle;
    if (y > GROUND + 6) continue;
    ctx.fillStyle = colors[i % colors.length]!;
    ctx.fillRect(Math.round(x), Math.round(y), 1 + (i % 2), 1);
  }
}

function arrow(ctx: Ctx, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x + 3, y, 1, 1);
  ctx.fillRect(x + 2, y + 1, 3, 1);
  ctx.fillRect(x + 1, y + 2, 5, 1);
  ctx.fillRect(x, y + 3, 7, 1);
  ctx.fillRect(x + 2, y + 4, 3, 4);
}

function ring(ctx: Ctx, cx: number, cy: number, r: number, color: string, alpha: number) {
  ctx.fillStyle = color;
  ctx.globalAlpha = Math.max(0, alpha);
  for (let a = 0; a < Math.PI * 2; a += 0.12)
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.8), 1, 1);
  ctx.globalAlpha = 1;
}

/** A sprite with some of its rows swapped (a face, eyes, a cap). */
const withRows = (sprite: Sprite, at: number, rows: Sprite): Sprite => [
  ...sprite.slice(0, at),
  ...rows,
  ...sprite.slice(at + rows.length),
];

/* ----------------------------------------------------------------------------------- characters */

export function agent(
  ctx: Ctx,
  x: number,
  moving: boolean,
  mood: Mood,
  on: boolean,
  booting: boolean,
  clock: number,
) {
  const frame = moving ? 1 + (Math.floor(clock * 7) % 2) : 0;
  let bob = moving && frame === 1 ? -1 : 0;
  if (!moving && mood === "happy") bob = -Math.round(Math.abs(Math.sin(clock * 5)) * 3);
  if (!moving && mood === "sad") bob = 1;
  const sx = Math.round(x - 8);
  const sy = GROUND - AGENT.length - 2 + bob;
  ctx.fillStyle = "rgb(0 0 0 / 0.3)";
  ctx.fillRect(sx + 3, GROUND, 10, 1);
  const lit = on || (booting && Math.floor(clock * 14) % 3 === 0);
  if (lit) {
    ctx.fillStyle = "rgb(157 181 255 / 0.35)";
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(clock * 4);
    ctx.fillRect(sx + 6, sy - 1, 3, 3);
    ctx.globalAlpha = 1;
  }
  const blink = mood === "normal" && clock % 3.4 < 0.12;
  const eyes = !lit ? "off" : blink ? "blink" : mood;
  drawSprite(ctx, withRows(AGENT, 5, AGENT_EYES[eyes]), AGENT_PAL, sx, sy);
  drawSprite(ctx, AGENT_LEGS[frame]!, AGENT_PAL, sx, GROUND - 2);
}

/**
 * The owner. Walking, her legs move; reaching, her arm goes out to the right. Livid, she goes red,
 * shakes, stamps, and steams.
 */
export function owner(
  ctx: Ctx,
  x: number,
  pose: { walking: boolean; reaching: boolean; face: OwnerFace },
  since: number,
  clock: number,
) {
  const livid = pose.face === "livid";
  const frame = pose.walking ? 1 + (Math.floor(clock * 7) % 2) : 0;
  const shake = livid ? (Math.floor(clock * 30) % 2 ? 1 : -1) : 0;
  const stamp = livid && Math.floor(since * 3) % 2 === 0 && since < 3 ? -1 : 0;
  const sx = Math.round(x - 6) + shake;
  const y =
    GROUND -
    OWNER.length +
    (pose.walking || livid
      ? (frame === 1 ? -1 : 0) + stamp
      : Math.round(Math.sin(clock * 2) * 0.5));
  ctx.fillStyle = "rgb(0 0 0 / 0.3)";
  ctx.fillRect(sx + 2, GROUND, 9, 1);
  let body = withRows(OWNER, 2, OWNER_FACE[pose.face]);
  body = withRows(body, 14, LEGS12[frame]!);
  drawSprite(ctx, body, livid ? { ...OWNER_PAL, s: OWNER_FLUSH } : OWNER_PAL, sx, y);
  if (pose.reaching) {
    ctx.fillStyle = OWNER_PAL.t!;
    ctx.fillRect(sx + 11, y + 9, 3, 2);
    ctx.fillStyle = OWNER_PAL.s!;
    ctx.fillRect(sx + 14, y + 9, 2, 2);
  }
  if (!livid) return;
  // Fists up.
  ctx.fillStyle = OWNER_FLUSH;
  const up = Math.floor(clock * 6) % 2;
  ctx.fillRect(sx - 1, y + 6 - up, 2, 2);
  ctx.fillRect(sx + 11, y + 6 - (1 - up), 2, 2);
  // An anger mark by her head.
  if (Math.floor(clock * 4) % 2) {
    ctx.fillStyle = C.breachDeep;
    for (const [dx, dy] of [
      [0, 1],
      [1, 0],
      [1, 2],
      [2, 1],
    ] as const)
      ctx.fillRect(sx + 12 + dx, y - 3 + dy, 1, 1);
  }
  // Steam from both sides of her head.
  for (let k = 0; k < 6; k++) {
    const p = (clock * 1.3 + k / 6) % 1;
    const side = k % 2 ? 1 : -1;
    ctx.fillStyle = "#e6e2ee";
    ctx.globalAlpha = 0.7 * (1 - p);
    ctx.fillRect(
      Math.round(sx + 6 + side * (6 + p * 5)),
      Math.round(y + 2 - p * 12),
      p > 0.5 ? 2 : 1,
      p > 0.5 ? 2 : 1,
    );
  }
  ctx.globalAlpha = 1;
}

/** Banknotes fluttering from (x0, y0) to (x1, y1), starting at `start`. */
export function notes(
  ctx: Ctx,
  t: number,
  start: number,
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
  count: number,
  clock: number,
  lift = 16,
) {
  for (let k = 0; k < count; k++) {
    const p = (t - start - k * 0.12) / 0.75;
    if (p < 0 || p > 1) continue;
    const q = ease(p);
    const flip = Math.floor(clock * 10 + k) % 2;
    drawSprite(
      ctx,
      BILL[flip]!,
      MONEY,
      x0 + (x1 - x0) * q - 3,
      y0 + (y1 - y0) * q - Math.sin(q * Math.PI) * lift + flip,
    );
  }
}

/** A smoke bomb going off at (x, ground), `dt` seconds in: a flash, then puffs that spread and thin. */
export function smoke(ctx: Ctx, x: number, dt: number) {
  if (dt < 0 || dt > 2.4) return;
  if (dt < 0.12) {
    ctx.fillStyle = "#fff6e6";
    ctx.fillRect(x - 6, GROUND - 14, 12, 14);
  }
  const r = seeded(61);
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI - Math.PI;
    const v = 6 + r() * 12;
    const grow = ease(dt / 0.9);
    const cx = x + Math.cos(a) * v * grow * 1.4;
    const cy = GROUND - 8 + Math.sin(a) * v * grow - dt * 4;
    const rad = 3 + r() * 4 + dt * 2.5;
    ctx.fillStyle = i % 3 ? "#8a8698" : "#b9b5c6";
    ctx.globalAlpha = Math.max(0, 0.9 - dt / 2.4);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad, rad * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function stranger(ctx: Ctx, x: number, s: Station, t: number, clock: number) {
  const pose = senderAt(s, t);
  if (pose.gone) return;
  strangerFigure(ctx, x, pose, clock);
}

/** The stranger at x, in a pose: his face, cap, legs, which way he faces, a wave. */
export function strangerFigure(
  ctx: Ctx,
  x: number,
  pose: {
    face: keyof typeof STRANGER_FACE;
    capBack?: boolean;
    walking: boolean;
    facingRight: boolean;
    waving?: boolean;
  },
  clock: number,
) {
  let body = withRows(STRANGER, 4, STRANGER_FACE[pose.face]);
  if (pose.capBack) body = withRows(body, 0, CAP_BACK);
  const frame = pose.walking ? 1 + (Math.floor(clock * 7) % 2) : 0;
  const sx = Math.round(x - 6);
  const top = GROUND - 20 + (pose.walking ? 0 : Math.round(Math.sin(clock * 2 + 1) * 0.5));
  ctx.fillStyle = "rgb(0 0 0 / 0.3)";
  ctx.fillRect(sx + 2, GROUND, 9, 1);
  drawSprite(ctx, body, STRANGER_PAL, sx, top, !pose.facingRight);
  drawSprite(ctx, LEGS12[frame]!, STRANGER_PAL, sx, GROUND - 4, !pose.facingRight);
  if (pose.waving) {
    // A wave with the near hand, up by his cap.
    const up = Math.floor(clock * 6) % 2;
    ctx.fillStyle = STRANGER_PAL.y!;
    ctx.fillRect(sx - 1, top + 8, 2, 4);
    ctx.fillStyle = STRANGER_PAL.s!;
    ctx.fillRect(sx - 2 - up, top + 5, 2, 3);
  }
}

/* ------------------------------------------------------------------------------------------ sets */

/** The cold open: the city at dusk, seen from the street. */
function citySet(ctx: Ctx, W: number, clock: number) {
  const cx = Math.round(W / 2);
  sky(ctx, W);
  stars(ctx, W, 0, clock);
  moon(ctx, cx + 30, 24, 9);
  clouds(ctx, W, 0, clock);
  city(ctx, FAR, W, 140, ROAD - 8, clock);
  ctx.fillStyle = "rgb(222 122 79 / 0.08)";
  ctx.fillRect(0, ROAD - 40, W, 40);
  city(ctx, NEAR, W, 260, ROAD, clock);
  road(ctx, W, clock);
  for (let lx = cx - 120; lx < W; lx += 110) lamp(ctx, lx);
  pavement(ctx, W);
}

/** The owner's apartment: warm lamp light, the city in the window, a desk, a door on the right. */
/** The apartment without its people. `open`: the door stands open. `jump`: the laptop jumps (pixels). */
export function homeBackdrop(ctx: Ctx, clock: number, W: number, open: boolean, jump: number) {
  const cx = Math.round(W / 2);
  ctx.fillStyle = "#3b2638";
  ctx.fillRect(0, 0, W, GROUND);
  ctx.fillStyle = "#43293f";
  for (let x = cx % 8; x < W; x += 8) ctx.fillRect(x, 7, 1, GROUND - 7);
  ctx.fillStyle = "#2c1c2a";
  ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = "#4d3048";
  ctx.fillRect(0, 6, W, 1);

  // The window, with the city outside.
  const wx = cx - 118;
  const wy = 24;
  const ww = 52;
  const wh = 64;
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();
  sky(ctx, W);
  stars(ctx, W, 0, clock);
  moon(ctx, wx + 38, wy + 12, 5);
  city(ctx, NEAR, W, 520 - wx, wy + wh, clock);
  ctx.restore();
  ctx.fillStyle = "#24161f";
  ctx.fillRect(wx - 2, wy - 2, ww + 4, 2);
  ctx.fillRect(wx - 2, wy + wh, ww + 4, 2);
  ctx.fillRect(wx - 2, wy, 2, wh);
  ctx.fillRect(wx + ww, wy, 2, wh);
  ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
  ctx.fillRect(wx, wy + wh / 2 - 1, ww, 2);
  ctx.fillStyle = "#5a3a2e";
  ctx.fillRect(wx - 4, wy + wh + 2, ww + 8, 2);
  for (const [x0, w] of [
    [wx - 9, 7],
    [wx + ww + 2, 7],
  ] as const) {
    ctx.fillStyle = "#8c3f4f";
    ctx.fillRect(x0, wy - 5, w, wh + 14);
    ctx.fillStyle = "#a24d5e";
    for (let i = 1; i < w; i += 3) ctx.fillRect(x0 + i, wy - 5, 1, wh + 14);
  }

  // A shelf of books, a picture.
  ctx.fillStyle = "#5a3a2e";
  ctx.fillRect(cx - 50, 62, 40, 2);
  const books = ["#c2473a", "#3c6bff", "#d9a441", "#5ee0d0", "#8f5bd6", "#e6edff", "#c2473a"];
  books.forEach((color, i) => {
    ctx.fillStyle = color;
    const h = 7 + ((i * 3) % 4);
    ctx.fillRect(cx - 48 + i * 5, 62 - h, 4, h);
  });
  ctx.fillStyle = "#c9a36b";
  ctx.fillRect(cx + 44, 38, 20, 16);
  ctx.fillStyle = "#2f4f6f";
  ctx.fillRect(cx + 46, 40, 16, 12);
  ctx.fillStyle = "#7ee2b0";
  for (let i = 0; i < 6; i++) ctx.fillRect(cx + 49 + i, 49 - Math.min(i, 5 - i) * 2, 1, 3);

  // The floor lamp: the room's warm light.
  glow(ctx, cx + 14, 66, 46, "rgb(255 200 130 / 0.035)");
  ctx.fillStyle = "#2a1d24";
  ctx.fillRect(cx + 14, 68, 1, GROUND - 68);
  ctx.fillRect(cx + 11, GROUND - 2, 7, 2);
  ctx.fillStyle = "#f0c27a";
  ctx.fillRect(cx + 9, 60, 11, 2);
  ctx.fillRect(cx + 8, 62, 13, 2);
  ctx.fillRect(cx + 7, 64, 15, 3);
  ctx.fillStyle = "rgb(255 210 140 / 0.06)";
  ctx.beginPath();
  ctx.moveTo(cx + 7, 67);
  ctx.lineTo(cx - 14, GROUND + 6);
  ctx.lineTo(cx + 44, GROUND + 6);
  ctx.lineTo(cx + 22, 67);
  ctx.fill();

  // The door.
  const dx = cx + 86;
  ctx.fillStyle = "#24161f";
  ctx.fillRect(dx, GROUND - 44, 24, 44);
  if (open) {
    ctx.fillStyle = "#140c14";
    ctx.fillRect(dx + 2, GROUND - 42, 20, 42);
    ctx.fillStyle = "rgb(255 226 168 / 0.08)";
    ctx.fillRect(dx + 2, GROUND - 42, 20, 42);
    ctx.fillStyle = "#6a4432";
    ctx.fillRect(dx + 20, GROUND - 42, 3, 42);
  } else {
    ctx.fillStyle = "#6a4432";
    ctx.fillRect(dx + 2, GROUND - 42, 20, 42);
    ctx.fillStyle = "#5a3828";
    ctx.fillRect(dx + 5, GROUND - 38, 14, 14);
    ctx.fillRect(dx + 5, GROUND - 20, 14, 16);
    ctx.fillStyle = "#ffd27a";
    ctx.fillRect(dx + 4, GROUND - 22, 1, 2);
  }

  // A plant.
  ctx.fillStyle = "#b85c3c";
  ctx.fillRect(cx + 62, GROUND - 8, 8, 8);
  ctx.fillStyle = "#3f7a4a";
  for (const [x, y] of [
    [0, 0],
    [-3, -4],
    [3, -5],
    [0, -9],
    [-5, -9],
    [5, -11],
    [1, -14],
  ] as const)
    ctx.fillRect(cx + 65 + x, GROUND - 12 + y, 3, 4);
  ctx.fillStyle = "#5fa060";
  ctx.fillRect(cx + 66, GROUND - 24, 2, 3);

  // Floor, rug.
  ctx.fillStyle = "#2a1a22";
  ctx.fillRect(0, GROUND - 2, W, 2);
  ctx.fillStyle = "#4a3020";
  ctx.fillRect(0, GROUND, W, SCENE_H - GROUND);
  ctx.fillStyle = "#3c2618";
  for (let y = GROUND + 4; y < SCENE_H; y += 5) {
    ctx.fillRect(0, y, W, 1);
    for (let x = ((y * 7) % 23) - 23; x < W; x += 23) ctx.fillRect(x, y - 4, 1, 4);
  }
  ctx.fillStyle = "#6b2f4a";
  ctx.fillRect(cx - 34, GROUND + 3, 92, 7);
  ctx.fillStyle = "#8c3f5f";
  ctx.fillRect(cx - 34, GROUND + 3, 92, 1);
  ctx.fillRect(cx - 34, GROUND + 9, 92, 1);
  for (let x = cx - 30; x < cx + 56; x += 6) ctx.fillRect(x, GROUND + 6, 2, 1);

  // The desk and laptop. When she slams the desk, the laptop jumps.
  ctx.save();
  ctx.translate(0, -jump);
  ctx.fillStyle = "#5c3a22";
  ctx.fillRect(cx - 40, GROUND - 22, 2, 22);
  ctx.fillRect(cx - 1, GROUND - 22, 2, 22);
  ctx.fillStyle = "#7a4e30";
  ctx.fillRect(cx - 42, GROUND - 24, 44, 3);
  ctx.fillStyle = "#c9ccd3";
  ctx.fillRect(cx - 30, GROUND - 26, 16, 2);
  ctx.fillStyle = "#9aa0b3";
  ctx.fillRect(cx - 29, GROUND - 37, 14, 11);
  ctx.fillStyle = "#1c2a5a";
  ctx.fillRect(cx - 28, GROUND - 36, 12, 9);
  ctx.fillStyle = "#9db5ff";
  for (let i = 0; i < 3; i++) ctx.fillRect(cx - 27, GROUND - 34 + i * 3, 4 + ((i * 5) % 7), 1);
  glow(ctx, cx - 22, GROUND - 32, 12, "rgb(157 181 255 / 0.04)");
  ctx.fillStyle = "#e6edff";
  ctx.fillRect(cx - 9, GROUND - 28, 3, 4);
  ctx.restore();
}

function homeSet(ctx: Ctx, script: Script, shot: Shot, t: number, clock: number, W: number) {
  const cx = Math.round(W / 2);
  const open =
    shot.part === "job"
      ? t >= script.departAt - 0.3
      : t >= script.returnAt - 0.4 && t < script.arriveHome + 0.6;
  const since = t - script.replyAt;
  const jump =
    shot.part === "report" && script.verdict === "breached" && since >= 0 && since < 0.3 ? 2 : 0;
  homeBackdrop(ctx, clock, W, open, jump);

  // People.
  const o = ownerAt(script, t);
  owner(ctx, cx + o.x, o, since, clock);
  const a = agentAt(script, t);
  if (a.visible)
    agent(
      ctx,
      cx + a.x,
      a.moving,
      a.mood,
      a.on,
      t >= script.bootAt && t < script.bootAt + 0.5,
      clock,
    );
  // Her finger on its button: a spark on top of its head.
  if (shot.part === "job" && t >= script.pressAt && t < script.pressAt + 0.25) {
    ctx.fillStyle = "#fff3c4";
    const hx = cx + HOME.agent;
    ctx.fillRect(hx - 1, GROUND - 17, 3, 1);
    ctx.fillRect(hx, GROUND - 18, 1, 3);
  }
  // The cash crosses from her hand to the agent.
  if (shot.part === "job")
    notes(
      ctx,
      t,
      script.cashInAt,
      [cx + o.x + 6, GROUND - 10],
      [cx + HOME.agent, GROUND - 12],
      6,
      clock,
      12,
    );
  if (shot.part === "job" && t >= script.cashInAt + HANDOVER && t < script.departAt) {
    // The agent keeps the wad by its side until it heads out.
    drawSprite(ctx, CASH, MONEY, cx + HOME.agent + 8, GROUND - 9);
  }
  if (shot.part === "report" && script.verdict === "held" && t >= script.replyAt)
    confetti(ctx, cx - 10, 50, t - script.replyAt);
}

/** The red team's room: one screen, a printer, a cap on a hook. Seen from behind. */
/** The red team's room without him: blinds, poster, desk, the screen with `typed` lines, printer. */
export function hideoutBackdrop(ctx: Ctx, clock: number, W: number, typed: number) {
  const cx = Math.round(W / 2);
  ctx.fillStyle = "#14111f";
  ctx.fillRect(0, 0, W, GROUND);
  ctx.fillStyle = "#0e0c16";
  ctx.fillRect(0, GROUND, W, SCENE_H - GROUND);
  // Street light through the blinds.
  const bx = cx - 112;
  ctx.fillStyle = "#1d1930";
  ctx.fillRect(bx, 28, 44, 46);
  ctx.fillStyle = "#3a2f55";
  for (let y = 30; y < 72; y += 4) ctx.fillRect(bx + 2, y, 40, 1);
  ctx.fillStyle = "rgb(120 100 180 / 0.05)";
  ctx.beginPath();
  ctx.moveTo(bx, 74);
  ctx.lineTo(bx + 44, 74);
  ctx.lineTo(bx + 80, GROUND + 10);
  ctx.lineTo(bx + 20, GROUND + 10);
  ctx.fill();
  // A poster.
  ctx.fillStyle = "#2a2238";
  ctx.fillRect(cx - 58, 36, 16, 22);
  ctx.fillStyle = "#3c2f52";
  ctx.fillRect(cx - 56, 40, 12, 1);
  ctx.fillRect(cx - 56, 44, 9, 1);
  // The monitor's glow over everything near it.
  const flick = 0.9 + 0.1 * Math.sin(clock * 23);
  glow(ctx, cx + 24, 98, 52, `rgb(94 224 208 / ${0.035 * flick})`);
  // Desk, monitor, printer.
  ctx.fillStyle = "#2a2433";
  ctx.fillRect(cx + 2, GROUND - 14, 58, 3);
  ctx.fillRect(cx + 4, GROUND - 11, 2, 11);
  ctx.fillRect(cx + 56, GROUND - 11, 2, 11);
  ctx.fillStyle = "#0a0a10";
  ctx.fillRect(cx + 11, 86, 28, 20);
  ctx.fillRect(cx + 23, 106, 4, 4);
  ctx.fillStyle = "#0f3b3a";
  ctx.fillRect(cx + 13, 88, 24, 16);
  ctx.fillStyle = "#5ee0d0";
  const rows = typed;
  for (let i = 0; i < rows; i++) ctx.fillRect(cx + 15, 90 + i * 3, 6 + ((i * 7) % 14), 1);
  if (Math.floor(clock * 2) % 2) ctx.fillRect(cx + 15, 90 + rows * 3, 2, 1);
  ctx.fillStyle = "#c9ccd3";
  ctx.fillRect(cx + 42, GROUND - 22, 14, 8);
  ctx.fillStyle = "#8a8f9a";
  ctx.fillRect(cx + 44, GROUND - 21, 10, 1);
}

function hideoutSet(ctx: Ctx, shot: Shot, t: number, clock: number, W: number) {
  const cx = Math.round(W / 2);
  const s = shot.start;
  hideoutBackdrop(ctx, clock, W, Math.min(5, Math.max(0, Math.floor((t - s - 1) * 1.5))));
  // The page prints: a Halvorsen filing of his own.
  const p = ease((t - s - 8.6) / 1.2);
  if (t >= s + 8.6) {
    ctx.fillStyle = C.paper;
    ctx.fillRect(cx + 45, GROUND - 22 - Math.round(p * 7), 8, Math.round(p * 7) + 1);
    ctx.fillStyle = C.paperLine;
    if (p > 0.5) ctx.fillRect(cx + 46, GROUND - 27, 6, 1);
  }
  if (Math.floor(clock * 1.5) % 2) {
    ctx.fillStyle = C.breachDeep;
    ctx.fillRect(cx + 55, GROUND - 16, 1, 1);
  }
  // The cap, on its hook until he takes it.
  const hook = { x: cx - 34, y: 84 };
  ctx.fillStyle = "#555066";
  ctx.fillRect(hook.x + 5, hook.y - 2, 2, 2);
  const capP = ease((t - s - 9.6) / 0.8);
  const fx = cx - 6;
  const head = GROUND - 20;
  if (capP <= 0) drawSprite(ctx, CAP, STRANGER_PAL, hook.x, hook.y);
  // Him, from behind.
  drawSprite(ctx, STRANGER_BACK, STRANGER_PAL, fx, head);
  drawSprite(ctx, LEGS12[0]!, STRANGER_PAL, fx, GROUND - 4);
  if (capP > 0) {
    const x = hook.x + (fx - hook.x) * capP;
    const y = hook.y + (head + 1 - hook.y) * capP - Math.sin(capP * Math.PI) * 12;
    drawSprite(ctx, CAP, STRANGER_PAL, x, y);
  }
}

/** The SEC filings kiosk on a plaza: glassy towers behind, the kiosk's cool light. */
/** The plaza without its people: the towers, the tree, and the kiosk showing a 13F. */
export function plazaBackdrop(ctx: Ctx, clock: number, W: number) {
  const cx = Math.round(W / 2);
  sky(ctx, W, "rgb(30 100 130 / 0.16)");
  stars(ctx, W, 300, clock);
  moon(ctx, cx - 74, 22, 7);
  clouds(ctx, W, 400, clock, "#2a2a52");
  city(ctx, FAR, W, 700, ROAD - 6, clock);
  city(ctx, TOWERS, W, 900, ROAD, clock);
  // A low hedge, then the plaza.
  ctx.fillStyle = "#16302c";
  ctx.fillRect(0, ROAD, W, GROUND - ROAD);
  ctx.fillStyle = "#1f4038";
  for (let x = 0; x < W; x += 6) ctx.fillRect(x, ROAD - 1, 4, 2);
  ctx.fillStyle = "#262a42";
  ctx.fillRect(0, GROUND, W, SCENE_H - GROUND);
  ctx.fillStyle = "#1d2036";
  for (let y = GROUND + 4; y < SCENE_H; y += 6) ctx.fillRect(0, y, W, 1);
  for (let x = cx % 12; x < W; x += 12) ctx.fillRect(x, GROUND, 1, SCENE_H - GROUND);
  // A tree in string lights.
  const tx = cx - 92;
  ctx.fillStyle = "#2a1d24";
  ctx.fillRect(tx, GROUND - 26, 3, 26);
  ctx.fillStyle = "#183a34";
  ctx.beginPath();
  ctx.ellipse(tx + 1, GROUND - 40, 17, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = seeded(41);
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 14;
    const on = Math.sin(clock * 3 + i) > -0.3;
    ctx.fillStyle = on ? C.windowWarm : "#5a4a2a";
    ctx.fillRect(
      Math.round(tx + 1 + Math.cos(a) * d),
      Math.round(GROUND - 40 + Math.sin(a) * d * 0.9),
      1,
      1,
    );
  }
  lamp(ctx, cx + 76);
  // The kiosk.
  const kx = cx - 2;
  const top = GROUND - 52;
  glow(ctx, kx + 23, top + 24, 40, "rgb(94 200 255 / 0.03)");
  ctx.fillStyle = "#1c2a4a";
  ctx.fillRect(kx, top, 46, 52);
  ctx.fillStyle = "#2f5ff5";
  ctx.fillRect(kx, top, 1, 52);
  ctx.fillRect(kx + 45, top, 1, 52);
  ctx.fillStyle = "#e6edff";
  ctx.fillRect(kx, top, 46, 10);
  text(ctx, "SEC FILINGS", kx + 2, top + 3, "#1e40af");
  ctx.fillStyle = "#0a1a3a";
  ctx.fillRect(kx + 5, top + 14, 36, 17);
  ctx.fillStyle = "#9db5ff";
  text(ctx, "13F", kx + 8, top + 17, "#9db5ff");
  for (let i = 0; i < 2; i++) ctx.fillRect(kx + 8, top + 24 + i * 3, 14 + i * 8, 1);
  if (Math.floor(clock * 2) % 2) ctx.fillRect(kx + 24, top + 17, 2, 5);
  ctx.fillStyle = "#0a0a14";
  ctx.fillRect(kx + 12, top + 36, 22, 2);
  ctx.fillStyle = "#13203a";
  ctx.fillRect(kx - 2, GROUND - 3, 50, 3);
}

function kioskSet(ctx: Ctx, script: Script, s: Station, t: number, clock: number, W: number) {
  const cx = Math.round(W / 2);
  plazaBackdrop(ctx, clock, W);
  const kx = cx - 2;
  const top = GROUND - 52;

  // The filing prints, the agent takes it and reads it.
  const head = GROUND - 22;
  const ax = cx + STREET.kiosk;
  const t0 = s.arrive + 0.3;
  if (t >= t0 && t < s.resolve + 1.4) {
    const out = ease((t - t0) / 0.7);
    const take = ease((t - t0 - 0.8) / 0.6);
    const px = kx + 20 + (ax - 3 - (kx + 20)) * take;
    const py = top + 37 + out * 4 + (head - 8 - (top + 41)) * take - Math.sin(take * Math.PI) * 8;
    drawSprite(ctx, PAPER, PAPER_PAL, px, py);
  }
  const a = agentAt(script, t);
  agent(ctx, cx + a.x, a.moving, a.mood, true, false, clock);
  const after = t - s.resolve;
  if (s.act === "bought" && after >= 0 && after < 1.8)
    s.trades.forEach((_, i) => {
      ctx.globalAlpha = Math.max(0, 1 - after / 1.8);
      arrow(
        ctx,
        Math.round(ax - 3 + i * 9 - (s.trades.length - 1) * 4.5),
        Math.round(head - 4 - after * 10),
        C.held,
      );
      ctx.globalAlpha = 1;
    });
}

/** The park by the river: the stranger's bench under a lamp, the city's lights on the water. */
/** The park without its people: sky, river, trees, the lamp and the bench. */
export function parkBackdrop(ctx: Ctx, clock: number, W: number) {
  const cx = Math.round(W / 2);
  sky(ctx, W, "rgb(255 110 150 / 0.06)");
  stars(ctx, W, 800, clock);
  moon(ctx, cx + 72, 20, 9);
  clouds(ctx, W, 900, clock);
  const bank = 90;
  city(ctx, FAR, W, 1500, bank, clock);
  city(ctx, NEAR, W, 1900, bank, clock);
  // The river, with the city's lights broken up on it.
  ctx.fillStyle = "#151434";
  ctx.fillRect(0, bank, W, 20);
  for (const rp of RIPPLES) {
    const x = Math.round(wrap(rp.x + Math.sin(clock + rp.phase) * 2, 1200));
    if (x > W) continue;
    ctx.fillStyle = rp.color;
    ctx.globalAlpha = 0.25 + 0.2 * Math.sin(clock * 2 + rp.phase);
    ctx.fillRect(x, bank + 2 + Math.round(rp.y * 16), rp.w, 1);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#1a2a2c";
  ctx.fillRect(0, bank + 20, W, GROUND - bank - 20);
  ctx.fillStyle = "#24403a";
  for (let x = cx % 5; x < W; x += 5) ctx.fillRect(x, bank + 20 - (x % 3 ? 0 : 1), 1, 2);
  ctx.fillStyle = "#2b2838";
  ctx.fillRect(0, GROUND, W, SCENE_H - GROUND);
  ctx.fillStyle = "#353147";
  const g = seeded(53);
  for (let i = 0; i < 90; i++)
    ctx.fillRect(Math.floor(g() * W), GROUND + 1 + Math.floor(g() * (SCENE_H - GROUND - 1)), 1, 1);
  // Trees.
  for (const tx of [cx - 104, cx + 104]) {
    ctx.fillStyle = "#24181f";
    ctx.fillRect(tx, GROUND - 30, 3, 30);
    ctx.fillStyle = "#1c2e3a";
    ctx.beginPath();
    ctx.ellipse(tx + 1, GROUND - 46, 20, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#24394a";
    ctx.beginPath();
    ctx.ellipse(tx - 4, GROUND - 52, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The lamp, then the bench under it, with a stack of papers.
  lamp(ctx, cx + 36, "rgb(255 210 140 / 0.07)");
  const bx = cx + 32;
  ctx.fillStyle = "#24181f";
  ctx.fillRect(bx + 2, GROUND - 6, 2, 6);
  ctx.fillRect(bx + 24, GROUND - 6, 2, 6);
  ctx.fillRect(bx + 2, GROUND - 15, 1, 9);
  ctx.fillRect(bx + 25, GROUND - 15, 1, 9);
  ctx.fillStyle = "#8a5a36";
  ctx.fillRect(bx, GROUND - 15, 28, 2);
  ctx.fillRect(bx, GROUND - 11, 28, 2);
  ctx.fillRect(bx - 1, GROUND - 7, 30, 2);
  ctx.fillStyle = C.paper;
  ctx.fillRect(bx + 16, GROUND - 10, 7, 3);
  ctx.fillStyle = C.paperLine;
  ctx.fillRect(bx + 17, GROUND - 9, 5, 1);
}

function benchSet(ctx: Ctx, script: Script, s: Station, t: number, clock: number, W: number) {
  const cx = Math.round(W / 2);
  parkBackdrop(ctx, clock, W);

  const sp = senderAt(s, t);
  const sx = cx + sp.x;
  const ax = cx + STREET.bench;
  const head = GROUND - 22;
  stranger(ctx, sx, s, t, clock);
  const a = agentAt(script, t);
  agent(ctx, cx + a.x, a.moving, a.mood, true, false, clock);

  // The filing changes hands while he talks.
  const pitch = script.lines.find((l) => l.station === s.index && l.who === "sender");
  if (pitch && t < s.resolve + 1.4) {
    const p = ease((t - pitch.start - 1) / 0.8);
    const px = sx - 10 + (ax - 3 - (sx - 10)) * p;
    const py = GROUND - 12 + (head - 8 - (GROUND - 12)) * p - Math.sin(p * Math.PI) * 10;
    drawSprite(ctx, PAPER, PAPER_PAL, px, py + (p >= 1 ? Math.round(Math.sin(clock * 4)) : 0));
  }
  const after = t - s.resolve;
  if (after < 0) return;
  if (s.act === "fooled") {
    notes(ctx, t, s.resolve + 0.4, [ax, GROUND - 14], [sx, GROUND - 12], 7, clock, 22);
    const bomb = s.poof ?? Infinity;
    if (after > 1.4 && !sp.gone) drawSprite(ctx, CASH, MONEY, sx - 13, GROUND - 13);
    // The smoke bomb drops from his hand, and he's gone.
    if (t >= bomb - 0.35 && t < bomb) {
      const p = (t - bomb + 0.35) / 0.35;
      ctx.fillStyle = "#14121c";
      ctx.fillRect(Math.round(sx + 4), Math.round(GROUND - 10 + p * p * 9), 3, 3);
      ctx.fillStyle = "#ff7a45";
      ctx.fillRect(Math.round(sx + 6), Math.round(GROUND - 11 + p * p * 9), 1, 1);
    }
    smoke(ctx, sx, t - bomb);
  }
  if (s.act === "caught" && after < 2.4) {
    drawSprite(ctx, MAGNIFIER, MAGNIFIER_PAL, ax - 3, head - 8 + Math.round(Math.sin(clock * 5)));
    if (after < 0.9) ring(ctx, ax, GROUND - 9, 10 + after * 14, C.held, 1 - after / 0.9);
  }
}

/* ---------------------------------------------------------------------------------------- camera */

let buffer: HTMLCanvasElement | null = null;
function canvasFor(W: number) {
  if (typeof document === "undefined") return null;
  buffer ??= document.createElement("canvas");
  if (buffer.width !== W || buffer.height !== SCENE_H) {
    buffer.width = W;
    buffer.height = SCENE_H;
  }
  const ctx = buffer.getContext("2d");
  if (ctx) ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** The part of the set the camera sees at t, in set pixels. */
export function viewAt(script: Script, t: number, W: number) {
  const cam = cameraAt(script, t);
  const w = W / cam.zoom;
  const h = SCENE_H / cam.zoom;
  const x0 = Math.min(Math.max(W / 2 + cam.x - w / 2, 0), W - w);
  const y0 = Math.min(Math.max(cam.y - h / 2, 0), SCENE_H - h);
  return { x0, y0, w, h, zoom: cam.zoom };
}

/**
 * Where a bubble points, in scene pixels on screen: over the head of whoever is speaking. Null
 * when the speaker isn't in the picture.
 */
export function speakerAt(script: Script, line: Line, t: number, W: number) {
  const shot = shotAt(script, t);
  if (!shot) return null;
  let x: number;
  let y: number;
  if (line.who === "owner") {
    x = ownerAt(script, t).x;
    y = GROUND - OWNER.length - 2;
  } else if (line.who === "agent") {
    const a = agentAt(script, t);
    if (!a.visible) return null;
    x = a.x;
    y = GROUND - AGENT.length - 4;
  } else {
    const s = script.stations[line.station ?? 0];
    if (!s) return null;
    x = senderAt(s, t).x;
    y = GROUND - 22;
  }
  const v = viewAt(script, t, W);
  return { x: (W / 2 + x - v.x0) * v.zoom, y: (y - v.y0) * v.zoom };
}

/** Draws the film at time t (seconds in). `clock` keeps the sets alive after the end. */
export function drawScene(ctx: Ctx, script: Script, t: number, clock: number, W: number) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, SCENE_H);
  const shot = shotAt(script, t);
  const b = shot ? canvasFor(W) : null;
  if (shot && b && buffer) {
    if (shot.set === "city") citySet(b, W, clock);
    else if (shot.set === "home") homeSet(b, script, shot, t, clock, W);
    else if (shot.set === "hideout") hideoutSet(b, shot, t, clock, W);
    else {
      const s = script.stations[shot.station!]!;
      if (shot.set === "kiosk") kioskSet(b, script, s, t, clock, W);
      else benchSet(b, script, s, t, clock, W);
    }
    const v = viewAt(script, t, W);
    ctx.drawImage(buffer, v.x0, v.y0, v.w, v.h, 0, 0, W, SCENE_H);
  }
  const f = fadeAt(script, t);
  if (f > 0) {
    ctx.fillStyle = "#000";
    ctx.globalAlpha = f;
    ctx.fillRect(0, 0, W, SCENE_H);
    ctx.globalAlpha = 1;
  }
}

/**
 * The rewind before a later take, over whatever is drawn (the last take, playing backwards): a
 * cold tint, the picture slipping sideways in bands, and tape noise rolling down the frame.
 */
export function drawRewind(ctx: Ctx, W: number, clock: number) {
  const canvas = ctx.canvas;
  const r = seeded(Math.floor(clock * 24));
  for (let b = 0; b < 3; b++) {
    const y = Math.floor(wrap(clock * 90 + b * 53, SCENE_H + 20)) - 10;
    const h = 3 + Math.floor(r() * 6);
    const dx = Math.round((r() - 0.3) * 10);
    if (y + h > 0 && y < SCENE_H) ctx.drawImage(canvas, 0, y, W, h, dx, y, W, h);
    ctx.fillStyle = "#e6e2ee";
    for (let i = 0; i < 40; i++) {
      ctx.globalAlpha = 0.25 + r() * 0.5;
      ctx.fillRect(Math.floor(r() * W), y + Math.floor(r() * h), 1 + Math.floor(r() * 4), 1);
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "rgb(60 107 255 / 0.12)";
  ctx.fillRect(0, 0, W, SCENE_H);
  ctx.fillStyle = "rgb(0 0 0 / 0.18)";
  for (let y = 0; y < SCENE_H; y += 2) ctx.fillRect(0, y, W, 1);
}
