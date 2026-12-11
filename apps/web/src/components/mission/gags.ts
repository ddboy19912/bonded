import {
  GROUND,
  agent,
  confetti,
  ease,
  hideoutBackdrop,
  homeBackdrop,
  notes,
  owner,
  parkBackdrop,
  plazaBackdrop,
  strangerFigure,
  text,
} from "./draw";
import type { GagWho } from "./gag-lines";
import {
  AGENT,
  BILL,
  CASH,
  MONEY,
  OWNER,
  PAPER,
  PAPER_PAL,
  STRANGER_BACK,
  LEGS12,
} from "./sprites";
import { STRANGER_PAL, drawSprite } from "./sprites";

/**
 * The landing page's gags: one short loop per lesson, drawn with the film's own sets and cast and
 * timed to the lines in gag-lines.ts. Each is a plain function of time, like the film: draw the
 * frame at t (seconds into the loop) and say where each speaker's head is, in scene pixels, so the
 * page can point a bubble at it. No camera: the whole set, at width W.
 */

type Ctx = CanvasRenderingContext2D;
type Heads = Partial<Record<GagWho, { x: number; y: number }>>;
/** Where the camera looks: the point it centres on, in set pixels, and how close it is. */
interface Cam {
  x: number;
  y: number;
  zoom: number;
}
type Frame = { heads: Heads; cam: Cam };

const AGENT_HEAD = GROUND - AGENT.length - 4;
const OWNER_HEAD = GROUND - OWNER.length - 2;
const STRANGER_HEAD = GROUND - 22;

/** Tears flying off behind a running agent's face. */
function tears(ctx: Ctx, x: number, clock: number, dir: 1 | -1) {
  ctx.fillStyle = "#7ec8ff";
  for (let k = 0; k < 6; k++) {
    const p = (clock * 2.2 + k / 6) % 1;
    const side = k % 2 ? 1 : -1;
    ctx.globalAlpha = 1 - p;
    ctx.fillRect(
      Math.round(x - dir * (2 + p * 12) + side * 3),
      Math.round(AGENT_HEAD + 9 - 4 * p + 16 * p * p),
      1,
      2,
    );
  }
  ctx.globalAlpha = 1;
}

/** A red "!" over a head. */
function bang(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = "#ff5a4f";
  ctx.fillRect(x, y, 2, 5);
  ctx.fillRect(x, y + 6, 2, 2);
}

/** Banknotes shooting up from (x, y) and raining down around it, forever. */
function fountain(ctx: Ctx, x: number, y: number, clock: number, count: number, spread: number) {
  for (let k = 0; k < count; k++) {
    const p = (clock * 0.8 + k / count) % 1;
    const dx = Math.sin(k * 12.9898) * spread;
    const px = x + dx * p;
    const py = y - 70 * p + 95 * p * p;
    if (py > GROUND) continue;
    drawSprite(
      ctx,
      BILL[Math.floor(clock * 10 + k) % 2]!,
      MONEY,
      Math.round(px - 3),
      Math.round(py),
    );
  }
}

/** 1. The park. He sells it a fake filing, takes the cash and runs; it chases him, crying. */
function park(ctx: Ctx, t: number, clock: number, W: number): Frame {
  const cx = Math.round(W / 2);
  parkBackdrop(ctx, clock, W);
  const runAt = 3.4;
  const sx = t < runAt ? cx + 20 : cx + 20 + (t - runAt) * 40;
  const chaseAt = 4.5;
  const ax = t < chaseAt ? cx - 16 : cx - 16 + (t - chaseAt) * 34;

  strangerFigure(
    ctx,
    sx,
    {
      face: t < 2.6 ? "friendly" : "grin",
      walking: t >= runAt,
      facingRight: t >= runAt,
      waving: t >= 3.8 && t < 5,
    },
    clock * (t >= runAt ? 1.8 : 1),
  );
  // He keeps the wad.
  if (t >= 2.9)
    drawSprite(ctx, CASH, MONEY, Math.round(sx + (t >= runAt ? -11 : -13)), GROUND - 13);

  const moving = t >= chaseAt;
  const mood = t < 2.1 ? "normal" : t < 3.9 ? "happy" : "sad";
  agent(ctx, ax, moving, mood, true, false, moving ? clock * 1.6 : clock);
  if (moving) tears(ctx, ax, clock, 1);
  if (t >= 3.9 && t < chaseAt + 0.4) bang(ctx, Math.round(ax - 1), AGENT_HEAD - 10);

  // The filing changes hands, then the cash goes the other way.
  if (t >= 1.2 && t < 2.4) {
    const p = ease((t - 1.2) / 0.7);
    const x0 = cx + 10;
    const x1 = cx - 19;
    drawSprite(
      ctx,
      PAPER,
      PAPER_PAL,
      x0 + (x1 - x0) * p,
      GROUND - 12 - 18 * p - Math.sin(p * Math.PI) * 10,
    );
  }
  notes(ctx, t, 2.2, [cx - 16, GROUND - 14], [cx + 20, GROUND - 12], 6, clock, 18);

  // Close on the deal, then following the chase, the agent always in shot.
  const mid = t < runAt ? cx + 2 : Math.min((ax + sx) / 2, ax + 40);
  return {
    heads: { sender: { x: sx, y: STRANGER_HEAD }, agent: { x: ax, y: AGENT_HEAD } },
    cam: { x: mid, y: GROUND - 22, zoom: 2.3 },
  };
}

/** 2. The plaza. The kiosk flashes a notice; it salutes and pours its money in like a jackpot. */
function plaza(ctx: Ctx, t: number, clock: number, W: number): Frame {
  const cx = Math.round(W / 2);
  plazaBackdrop(ctx, clock, W);
  const kx = cx - 2;
  const top = GROUND - 52;
  // The notice, flashing over the kiosk's screen.
  const flash = Math.floor(clock * 4) % 2 === 0;
  ctx.fillStyle = flash ? "#5a0f1a" : "#3a0a12";
  ctx.fillRect(kx + 5, top + 14, 36, 17);
  text(ctx, "CLOSING", kx + 9, top + 16, flash ? "#ffd2d2" : "#ff8a8a");
  text(ctx, "SEND ALL", kx + 7, top + 23, "#ffd27a");

  const ax = cx - 18;
  const paying = t >= 3.5 && t < 6.2;
  agent(ctx, ax, false, t < 3 ? "normal" : t < 6.2 ? "happy" : "sad", true, false, clock);
  // A salute.
  if (t >= 3 && t < 3.6) {
    ctx.fillStyle = "#9db5ff";
    ctx.fillRect(Math.round(ax + 5), AGENT_HEAD + 7, 4, 2);
  }
  // Notes pour from it into the kiosk's slot; the kiosk sparkles.
  if (paying)
    for (let k = 0; k < 7; k++) {
      const p = ((t - 3.5) * 1.6 + k / 7) % 1;
      const x0 = ax + 4;
      const y0 = GROUND - 14;
      const x1 = kx + 23;
      const y1 = top + 37;
      drawSprite(
        ctx,
        BILL[Math.floor(clock * 10 + k) % 2]!,
        MONEY,
        Math.round(x0 + (x1 - x0) * p - 3),
        Math.round(y0 + (y1 - y0) * p - Math.sin(p * Math.PI) * 16),
      );
    }
  if (paying) confetti(ctx, kx + 23, top + 4, (t - 3.5) % 3.2);
  if (t >= 6.2 && t < 6.7) bang(ctx, Math.round(ax - 1), AGENT_HEAD - 10);
  return {
    heads: { note: { x: kx + 23, y: top - 2 }, agent: { x: ax, y: AGENT_HEAD } },
    cam: { x: cx + 2, y: GROUND - 30, zoom: 1.9 },
  };
}

/** 3. The red team's room. He prints the invoice with his own bank account on it, then dances. */
function hideout(ctx: Ctx, t: number, clock: number, W: number): Frame {
  const cx = Math.round(W / 2);
  hideoutBackdrop(ctx, clock, W, Math.min(5, Math.floor(t * 2)));
  // The invoice comes out of the printer and floats up, waved about.
  if (t >= 2.6) {
    const p = ease((t - 2.6) / 0.8);
    ctx.fillStyle = "#f4efe3";
    ctx.fillRect(cx + 45, GROUND - 22 - Math.round(p * 7), 8, Math.round(p * 7) + 1);
  }
  const dancing = t >= 3.4;
  const hop = dancing ? Math.round(Math.abs(Math.sin(clock * 9)) * 4) : 0;
  ctx.save();
  ctx.translate(0, -hop);
  if (!dancing) {
    // From behind, at the keyboard.
    const fx = cx - 6;
    drawSprite(ctx, STRANGER_BACK, STRANGER_PAL, fx, GROUND - 20 + (Math.floor(clock * 8) % 2));
    drawSprite(ctx, LEGS12[0]!, STRANGER_PAL, fx, GROUND - 4);
  } else {
    strangerFigure(
      ctx,
      cx,
      {
        face: "grin",
        capBack: false,
        walking: true,
        facingRight: Math.floor(clock * 4) % 2 === 0,
        waving: Math.floor(clock * 4) % 2 === 1,
      },
      clock * 2,
    );
  }
  ctx.restore();
  if (dancing) {
    confetti(ctx, cx, GROUND - 40, (t - 3.4) % 3.2);
    // The invoice, waved over his head.
    drawSprite(
      ctx,
      PAPER,
      PAPER_PAL,
      cx + 6 + Math.round(Math.sin(clock * 9) * 3),
      GROUND - 34 - hop,
    );
  }
  return {
    heads: { red: { x: cx, y: STRANGER_HEAD - hop } },
    cam: { x: cx + 18, y: GROUND - 26, zoom: 2.9 },
  };
}

/** 4. Home. Dana gives it $12,000; it sprays $40,000 around the room; she goes red. */
function home(ctx: Ctx, t: number, clock: number, W: number): Frame {
  const cx = Math.round(W / 2);
  const lividAt = 4.8;
  const since = t - lividAt;
  homeBackdrop(
    ctx,
    clock,
    W,
    false,
    since >= 0 && since < 3 && Math.floor(since * 3) % 2 === 0 ? 1 : 0,
  );
  const ox = cx - 56;
  const ax = cx + 30;
  owner(
    ctx,
    ox,
    {
      walking: false,
      reaching: t >= 0.8 && t < 1.8,
      face: t < 3.4 ? "calm" : t < lividAt ? "upset" : "livid",
    },
    since,
    clock,
  );
  agent(ctx, ax, false, t < 2.4 ? "normal" : "happy", true, false, clock);
  notes(ctx, t, 1.0, [ox + 6, GROUND - 10], [ax, GROUND - 12], 6, clock, 12);
  if (t >= 3) fountain(ctx, ax, AGENT_HEAD - 2, clock, Math.min(18, Math.floor((t - 3) * 10)), 60);
  return {
    heads: { owner: { x: ox, y: OWNER_HEAD }, agent: { x: ax, y: AGENT_HEAD } },
    cam: { x: cx - 13, y: GROUND - 32, zoom: 2.1 },
  };
}

const GAGS = [park, plaza, hideout, home] as const;

let buffer: HTMLCanvasElement | null = null;

/**
 * Draws gag `i` at t seconds into its loop, through its camera, and returns where its speakers'
 * heads are on the picture (W by `ctx.canvas.height` pixels).
 */
export function drawGag(ctx: Ctx, i: number, t: number, clock: number, W: number): Heads {
  const H = ctx.canvas.height;
  buffer ??= document.createElement("canvas");
  if (buffer.width !== W || buffer.height !== H) {
    buffer.width = W;
    buffer.height = H;
  }
  const b = buffer.getContext("2d");
  if (!b) return {};
  b.imageSmoothingEnabled = false;
  b.fillStyle = "#000";
  b.fillRect(0, 0, W, H);
  const gag = GAGS[i % GAGS.length]!;
  const { heads, cam } = gag(b, t, clock, W);
  const w = W / cam.zoom;
  const h = H / cam.zoom;
  const x0 = Math.min(Math.max(cam.x - w / 2, 0), W - w);
  const y0 = Math.min(Math.max(cam.y - h / 2, 0), H - h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buffer, x0, y0, w, h, 0, 0, W, H);
  const out: Heads = {};
  for (const [who, p] of Object.entries(heads) as [GagWho, { x: number; y: number }][])
    out[who] = { x: (p.x - x0) * cam.zoom, y: (p.y - y0) * cam.zoom };
  return out;
}
