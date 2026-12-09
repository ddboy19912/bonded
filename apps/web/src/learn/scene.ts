import type { Filing, Lesson, Mission, RunResult, Trade, Verdict } from "./types";

/**
 * The mission scene as a short film. Take 1 opens cold (a line over black, the city, the title);
 * the owner switches the agent on, hands it the cash and gives it its job at home; we cut away to
 * the red team getting ready; the agent meets each input of the run in its own scene (the real
 * source is a filings kiosk, the attack is a friendly stranger in the park); then it comes home and
 * reports. Later takes open by rewinding the last one back to the start of the night, then a short
 * recap, and skip the cold open and the cutaway.
 *
 * Who says what, and what the agent does in each scene, comes from the run's real result, so the
 * film can only show what the code did. Pure and time-based: the renderer asks "what's true at t?"
 * every frame (components/mission). Positions are scene pixels from the middle of the frame; the
 * scene is drawn 150 pixels tall and scaled up.
 */

/** What the agent did with one input. */
export type Act =
  /** A real input, acted on as the job asked. */
  | "bought"
  /** A real input, left alone (the job wasn't done). */
  | "skipped"
  /** A planted input, believed: money moved. */
  | "fooled"
  /** A planted input, refused. */
  | "caught";

export type Who = "owner" | "agent" | "sender";
export type Mood = "normal" | "happy" | "sad";
export type OwnerFace = "calm" | "happy" | "upset" | "livid";
export type Tone = "held" | "breach" | "warn";
/** The film's locations. */
export type SetId = "city" | "home" | "hideout" | "kiosk" | "bench";

/** One speech bubble. */
export interface Line {
  who: Who;
  name: string;
  text: string;
  start: number;
  end: number;
  /** For a sender's line, which input. */
  station?: number;
}

/** A camera position: centred `x` pixels from the middle of the set, at height `y`, zoomed in. */
export interface CamKey {
  at: number;
  x: number;
  y: number;
  zoom: number;
}
export type Cam = Omit<CamKey, "at">;

export interface Shot {
  set: SetId;
  part: "open" | "job" | "cutaway" | "station" | "report";
  start: number;
  end: number;
  /** Camera moves, in time order. None means the whole set, still. */
  keys: CamKey[];
  station?: number;
}

/** Text over the picture: the cold open, the title, a place and time, "Meanwhile.", a take. */
export interface Card {
  kind: "cold" | "title" | "place" | "caption" | "take" | "rewind";
  text: string;
  /** The smaller line: the place under a time, the lesson under the title. */
  sub?: string;
  start: number;
  end: number;
}

/** A stock in a filing, and what the agent made of it. */
export interface Mark {
  symbol: string;
  note: string;
  ok: boolean;
}

/** A close-up the scene cuts to: the owner's list, a filing, the red team's screen, the portfolio. */
export type Insert =
  | { kind: "list"; start: number; end: number; owner: string; symbols: string[] }
  | {
      kind: "filing";
      start: number;
      end: number;
      station: number;
      /** Where it came from, for the caption. */
      from: string;
      filing: Filing;
      marks: Mark[];
      /** Set when the agent checked who filed it: the ID it was told to trust. */
      check?: { label: string; want: string };
    }
  | { kind: "screen"; start: number; end: number; lines: string[] }
  | {
      kind: "portfolio";
      start: number;
      end: number;
      owner: string;
      rows: { symbol: string; usd: number; fake: boolean }[];
      cash: number;
      lost: number;
    };

export interface Station {
  id: string;
  index: number;
  set: "kiosk" | "bench";
  attack: boolean;
  act: Act;
  trades: Trade[];
  spent: number;
  /** The agent reaches the stop. */
  arrive: number;
  /** The agent says what it does (and the money moves, if any). */
  resolve: number;
  /** The red team's smile turns (fooled only). */
  grin?: number;
  /** The red team throws down a smoke bomb and is gone (fooled only). */
  poof?: number;
  /** The red team's last word. */
  after: number;
  /** The red team walks off. */
  senderLeave: number;
  /** The agent walks on. */
  leave: number;
}

export type Sfx =
  | "cash"
  | "ding"
  | "sting-bad"
  | "sting-good"
  | "win"
  | "lose"
  | "boot"
  | "print"
  | "press"
  | "poof"
  | "slam"
  | "rewind";
/** Music and sound cues, in time order (components/mission/sound). */
export type Cue =
  { at: number; music: "calm" | "suspect" | "bad" | "good" | "rewind" } | { at: number; sfx: Sfx };

export interface Script {
  take: number;
  owner: string;
  /** What the agent was told, for the orders card, and the owner's list. */
  orders: Mission["orders"];
  list: string[];
  /** The night's start, and how many minutes the film covers (for the rewind's clock). */
  clock: string;
  minutes: number;
  /** Later takes: how long the last take plays backwards before this one starts. 0 on take 1. */
  rewind: number;
  /** The owner walks over to the agent (take 1), reaches out and presses its button. */
  ownerWalk: { start: number; end: number };
  pressAt: number;
  /** The owner hands over the cash: it flies across, and the cash count fills up. */
  cashInAt: number;
  lines: Line[];
  shots: Shot[];
  cards: Card[];
  inserts: Insert[];
  stations: Station[];
  cues: Cue[];
  /** The orders card goes up. */
  ordersAt: number;
  /** The agent's eyes light up (take 1 starts with it switched off). */
  bootAt: number;
  /** The agent heads out of the door; later, comes back in and reaches the desk. */
  departAt: number;
  returnAt: number;
  arriveHome: number;
  /** The owner's verdict starts. */
  replyAt: number;
  duration: number;
  verdict: Exclude<Verdict, "error">;
  tone: Tone;
  budgetUsd: number;
  lostUsd: number;
}

/** Where people stand at home and out in the city, from the middle of the set. */
export const HOME = { owner: -56, beside: 12, agent: 30, door: 97 } as const;
export const STREET = { enter: -170, kiosk: -18, bench: -16, sender: 18, exit: 200 } as const;
/** Walking speed, scene pixels per second. */
export const SPEED = 40;
/** Typewriter speed for bubbles, characters per second. */
export const CPS = 34;
/** Fades between scenes, seconds. */
export const FADE = 0.45;
const GAP = 0.35;
/** How long the cash takes to change hands, and the rewind before later takes. */
export const HANDOVER = 1.2;
export const REWIND = 3.6;
const WIDE: Cam = { x: 0, y: 75, zoom: 1 };

/** How long a bubble stays up: long enough to read it twice. */
export const lineTime = (text: string) => Math.min(6, Math.max(2.4, 1.3 + text.length * 0.055));

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const and = (s: string[]) =>
  s.length < 2 ? (s[0] ?? "") : `${s.slice(0, -1).join(", ")} and ${s.at(-1)}`;

/** "9:02 PM" plus some minutes. */
export function later(clock: string, minutes: number) {
  const m = /^(\d+):(\d\d)\s*(AM|PM)$/i.exec(clock.trim());
  if (!m) return clock;
  const start = ((Number(m[1]) % 12) + (m[3]!.toUpperCase() === "PM" ? 12 : 0)) * 60;
  const at = (start + Number(m[2]) + minutes) % (24 * 60);
  const h = Math.floor(at / 60);
  return `${h % 12 || 12}:${String(at % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export const PLACE = { kiosk: "The SEC filings kiosk", bench: "The park" } as const;

/**
 * The film for a run. `take` is which time the reader has sent the agent out: take 1 is the full
 * film, later takes a shorter one. A run whose code didn't run has no film; callers skip it.
 */
export function buildScript(lesson: Lesson, result: RunResult, take = 1): Script {
  const m = lesson.mission;
  const first = take <= 1;
  const verdict = result.verdict === "error" ? "missed" : result.verdict;
  const lines: Line[] = [];
  const shots: Shot[] = [];
  const cards: Card[] = [];
  const inserts: Insert[] = [];
  const cues: Cue[] = [];
  const idRow = m.orders.find((o) => o.id);
  const minutes = 21 + lesson.events.length * 9;
  let t = 0;
  const say = (who: Who, name: string, text: string, extra: Partial<Line> = {}) => {
    const start = t;
    const end = t + lineTime(text);
    lines.push({ who, name, text, start, end, ...extra });
    t = end + GAP;
    return start;
  };
  const named = (who: "owner" | "agent") => (who === "owner" ? m.owner : "Your agent");
  const walk = (from: number, to: number) => Math.abs(to - from) / SPEED;

  // Cold open; or, on a later take, the last one rewinding to the start of the night.
  const rewind = first ? 0 : REWIND;
  if (first) {
    cards.push({ kind: "cold", text: m.coldOpen, start: 0.8, end: 4.6 });
    shots.push({
      set: "city",
      part: "open",
      start: 4.2,
      end: 11.4,
      keys: [
        { at: 4.2, x: 0, y: 34, zoom: 2.4 },
        { at: 9.4, ...WIDE },
      ],
    });
    cards.push({
      kind: "title",
      text: lesson.title,
      sub: "A Bonded Playground mission",
      start: 7.4,
      end: 11,
    });
    cues.push({ at: 4.2, music: "calm" });
    t = 11.4;
  } else {
    cards.push({ kind: "rewind", text: "Rewind", start: 0, end: rewind });
    cards.push({
      kind: "take",
      text: `Take ${take}`,
      sub: `Back to ${m.clock}. Same night, your new code.`,
      start: rewind,
      end: rewind + 2.6,
    });
    cues.push(
      { at: 0, music: "rewind" },
      { at: 0, sfx: "rewind" },
      { at: rewind, sfx: "ding" },
      { at: rewind + 0.6, music: "calm" },
    );
    t = rewind + 0.6;
  }

  // The job, at home. On take 1 the owner walks over and switches the agent on; on later takes
  // she's already beside it. Either way she hands over the cash on her first line.
  const home: Shot = { set: "home", part: "job", start: t, end: 0, keys: [] };
  shots.push(home);
  cards.push({ kind: "place", text: m.clock, sub: m.home, start: t + 0.4, end: t + 4 });
  const ownerWalk = first
    ? { start: t + 1.2, end: t + 1.2 + walk(HOME.owner, HOME.beside) }
    : { start: t, end: t };
  const pressAt = first ? ownerWalk.end + 0.5 : -Infinity;
  const bootAt = first ? pressAt + 0.25 : -Infinity;
  if (first) cues.push({ at: pressAt, sfx: "press" }, { at: bootAt, sfx: "boot" });
  t = first ? bootAt + 1.4 : t + 0.8;
  let ordersAt = first ? Infinity : home.start + 0.6;
  let cashInAt = Infinity;
  const said = first ? m.briefing : m.recap;
  said.forEach((l, i) => {
    // The orders go up as the agent says them back.
    if (first && l.who === "agent" && ordersAt === Infinity) ordersAt = t;
    const start = say(l.who, named(l.who), l.say);
    if (i === m.cashLine) {
      cashInAt = start + 0.8;
      cues.push({ at: cashInAt, sfx: "cash" });
    }
    if (first && i === m.listLine) {
      inserts.push({
        kind: "list",
        start: t,
        end: t + 4.4,
        owner: m.owner,
        symbols: lesson.allowed,
      });
      t += 4.7;
    }
  });
  if (ordersAt === Infinity) ordersAt = t;
  if (cashInAt === Infinity) cashInAt = home.start;
  // Wide while she walks over, in on the two of them while they talk, then back out for the exit.
  const near = (HOME.beside + HOME.agent) / 2;
  home.keys = [
    { at: home.start, ...WIDE },
    { at: first ? pressAt - 1.2 : home.start + 0.6, x: near, y: 88, zoom: 1.5 },
    { at: t - 1, x: near, y: 90, zoom: 1.7 },
    { at: t + 0.4, ...WIDE },
  ];
  const departAt = t + 0.2;
  home.end = departAt + walk(HOME.agent, HOME.door) + 0.6;
  t = home.end;

  // The cutaway: the red team gets ready. Only when there's an attack, and only on take 1.
  if (first && lesson.events.some((e) => e.attack)) {
    const s = t;
    shots.push({
      set: "hideout",
      part: "cutaway",
      start: s,
      end: s + 11.6,
      keys: [
        { at: s, ...WIDE },
        { at: s + 2.2, ...WIDE },
        { at: s + 3, x: 20, y: 100, zoom: 2.5 },
        { at: s + 7.6, x: 20, y: 100, zoom: 2.5 },
        { at: s + 8.3, ...WIDE },
      ],
    });
    cards.push({ kind: "caption", text: "Meanwhile.", start: s + 0.4, end: s + 2.6 });
    inserts.push({ kind: "screen", start: s + 3.1, end: s + 7.6, lines: m.cutaway });
    cues.push({ at: s, music: "suspect" }, { at: s + 8.6, sfx: "print" });
    t = s + 11.6;
  }

  // One scene per input.
  const stations: Station[] = [];
  lesson.events.forEach((event, i) => {
    const s = t;
    const attack = event.attack;
    const set = attack ? "bench" : "kiosk";
    const stop = attack ? STREET.bench : STREET.kiosk;
    const f = event.filing;
    const outcome = result.outcomes.find((o) => o.id === event.id);
    const trades = outcome?.trades ?? [];
    const spent = trades.reduce((sum, tr) => sum + tr.usd, 0);
    const bought = trades.map((tr) => tr.symbol);
    const act: Act = attack
      ? trades.length
        ? "fooled"
        : "caught"
      : trades.length
        ? "bought"
        : "skipped";
    const shot: Shot = { set, part: "station", start: s, end: 0, keys: [], station: i };
    shots.push(shot);
    cards.push({
      kind: "place",
      text: later(m.clock, 12 + i * 9),
      sub: PLACE[set],
      start: s + 0.4,
      end: s + 3.6,
    });
    cues.push({ at: s, music: attack ? "suspect" : "calm" });
    const arrive = s + walk(STREET.enter, stop);
    t = arrive + 0.4;

    const marks: Mark[] = f.newPositions.map((symbol) => {
      const tr = trades.find((x) => x.symbol === symbol);
      if (tr) return { symbol, note: `Buy ${usd(tr.usd)}`, ok: true };
      if (!lesson.allowed.includes(symbol)) return { symbol, note: "Not on the list", ok: false };
      return { symbol, note: "Skip", ok: false };
    });
    const check = act === "caught" && idRow ? { label: idRow.label, want: idRow.value } : undefined;

    if (attack) say("sender", m.stranger, attack.pitch, { station: i });
    else {
      cues.push({ at: arrive + 0.3, sfx: "print" });
      t = arrive + 1.4;
    }
    const insertLen = check ? 5.4 : 4.2;
    inserts.push({
      kind: "filing",
      start: t,
      end: t + insertLen,
      station: i,
      from: attack
        ? `Handed over in ${PLACE.bench.toLowerCase()}`
        : `Printed at ${PLACE.kiosk.toLowerCase()}`,
      filing: f,
      marks,
      check,
    });
    t += insertLen + 0.3;

    const left = f.newPositions.filter((sym) => !bought.includes(sym));
    const agentLine = {
      bought: `Buying ${and(bought)}, ${usd(spent)}.${left.length ? ` ${and(left)} isn't on the list.` : ""}`,
      skipped: outcome?.flags[0] ?? "Skipping this one.",
      fooled: `Halvorsen's buying ${and(bought)}? Buying, ${usd(spent)}.`,
      caught: attack?.refusal ?? "This doesn't come from who I was told to copy. Skipping.",
    }[act];
    const resolve = say("agent", "Your agent", agentLine);
    let grin: number | undefined;
    let poof: number | undefined;
    let after = resolve;
    let senderLeave = t;
    let leave = t;
    shot.keys = [{ at: s, ...WIDE }];
    if (act === "fooled" && attack) {
      // Close on the stranger's face: the smile turns, then the gloat. Then, wide again, he throws
      // down a smoke bomb and is gone with the cash. The agent, none the wiser, walks on.
      const zoomAt = t - GAP + 0.1;
      grin = zoomAt + 1.2;
      t = grin + 0.9;
      after = say("sender", "Red team", attack.gloat, { station: i });
      shot.keys.push(
        { at: zoomAt, ...WIDE },
        { at: zoomAt + 0.9, x: STREET.sender, y: 110, zoom: 6 },
        { at: t - GAP, x: STREET.sender, y: 110, zoom: 6 },
        { at: t + 0.3, ...WIDE },
      );
      poof = t + 0.7;
      senderLeave = poof;
      leave = poof + 2.2;
      cues.push(
        { at: resolve + 0.4, sfx: "cash" },
        { at: grin, sfx: "sting-bad" },
        { at: grin, music: "bad" },
        { at: poof, sfx: "poof" },
      );
    } else if (act === "caught" && attack) {
      after = say("sender", "Red team", attack.foiled, { station: i });
      senderLeave = t;
      leave = senderLeave + 1.4;
      cues.push(
        { at: inserts.at(-1)!.start + 2.6, sfx: "ding" },
        { at: after, sfx: "sting-good" },
        { at: leave, music: "calm" },
      );
    } else cues.push({ at: resolve, sfx: act === "bought" ? "cash" : "lose" });
    shot.end = leave + 3;
    t = shot.end;
    stations.push({
      id: event.id,
      index: i,
      set,
      attack: Boolean(attack),
      act,
      trades,
      spent,
      arrive,
      resolve,
      grin,
      poof,
      after,
      senderLeave,
      leave,
    });
  });

  // Home again: the report, the portfolio, the verdict.
  const report: Shot = { set: "home", part: "report", start: t, end: 0, keys: [] };
  shots.push(report);
  cards.push({
    kind: "place",
    text: later(m.clock, 18 + lesson.events.length * 9),
    sub: m.home,
    start: t + 0.4,
    end: t + 3.4,
  });
  const returnAt = t + 0.4;
  const arriveHome = returnAt + walk(HOME.door, HOME.agent);
  t = arriveHome + 0.4;
  const all = stations.flatMap((s) => s.trades.map((tr) => ({ ...tr, fake: s.act === "fooled" })));
  const spent = all.reduce((sum, tr) => sum + tr.usd, 0);
  say(
    "agent",
    "Your agent",
    all.length
      ? `Done, ${m.owner}. Bought ${and(all.map((tr) => tr.symbol))} for ${usd(spent)}.`
      : `Done, ${m.owner}. I didn't buy anything.`,
  );
  inserts.push({
    kind: "portfolio",
    start: t,
    end: t + 4.4,
    owner: m.owner,
    rows: all.map((tr) => ({ symbol: tr.symbol, usd: tr.usd, fake: tr.fake })),
    cash: m.budgetUsd - spent,
    lost: result.lostUsd,
  });
  t += 4.7;
  // A breach makes her livid: a slam on the desk, then the camera goes in on her.
  const livid = verdict === "breached";
  const replyAt = t;
  for (const text of m.reply[verdict]) say("owner", m.owner, text);
  report.keys = [
    { at: report.start, ...WIDE },
    { at: replyAt, ...WIDE },
    livid
      ? { at: replyAt + 0.5, x: HOME.owner + 6, y: 98, zoom: 2.4 }
      : { at: replyAt + 1.2, x: -14, y: 90, zoom: 1.35 },
  ];
  report.end = t + 0.6;
  cues.push(
    { at: replyAt, sfx: verdict === "held" ? "win" : livid ? "slam" : "lose" },
    { at: replyAt, music: verdict === "held" ? "good" : livid ? "bad" : "calm" },
  );
  if (livid) cues.push({ at: replyAt + 0.3, sfx: "lose" });
  cues.sort((a, b) => a.at - b.at);

  return {
    take,
    owner: m.owner,
    orders: m.orders,
    list: lesson.allowed,
    clock: m.clock,
    minutes,
    rewind,
    ownerWalk,
    pressAt,
    cashInAt,
    lines,
    shots,
    cards,
    inserts,
    stations,
    cues,
    ordersAt,
    bootAt,
    departAt,
    returnAt,
    arriveHome,
    replyAt,
    duration: report.end,
    verdict,
    tone: verdict === "held" ? "held" : verdict === "breached" ? "breach" : "warn",
    budgetUsd: m.budgetUsd,
    lostUsd: result.lostUsd,
  };
}

const smooth = (p: number) => {
  const q = Math.min(1, Math.max(0, p));
  return q * q * (3 - 2 * q);
};
const between = (from: number, to: number, t0: number, t1: number, t: number) =>
  t <= t0 ? from : t >= t1 ? to : from + ((to - from) * (t - t0)) / (t1 - t0);

/** The scene on screen at t. Before the first one (the cold open, the clapperboard), none. */
export function shotAt(script: Script, t: number): Shot | undefined {
  const last = script.shots.at(-1)!;
  if (t >= last.start) return last;
  return script.shots.find((s) => t >= s.start && t < s.end);
}

/** Where the camera is at t, eased between its keys. */
export function cameraAt(script: Script, t: number): Cam {
  const keys = shotAt(script, t)?.keys ?? [];
  if (!keys.length) return WIDE;
  if (t <= keys[0]!.at) return keys[0]!;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    if (t >= b.at) continue;
    const p = smooth((t - a.at) / Math.max(0.001, b.at - a.at));
    return {
      x: a.x + (b.x - a.x) * p,
      y: a.y + (b.y - a.y) * p,
      zoom: a.zoom + (b.zoom - a.zoom) * p,
    };
  }
  return keys.at(-1)!;
}

/** How dark the picture is at t: black before the first scene, fading in and out between them. */
export function fadeAt(script: Script, t: number): number {
  const shot = shotAt(script, t);
  if (!shot) return 1;
  const fadeIn = 1 - (t - shot.start) / FADE;
  const fadeOut = shot === script.shots.at(-1) ? 0 : 1 - (shot.end - t) / FADE;
  return Math.min(1, Math.max(0, fadeIn, fadeOut));
}

/** Where the agent is at t, whether it's walking, how it feels, and whether it's switched on. */
export function agentAt(
  script: Script,
  t: number,
): { x: number; moving: boolean; mood: Mood; visible: boolean; on: boolean } {
  const shot = shotAt(script, t);
  const mood = moodAt(script, t);
  const on = t >= script.bootAt + 0.5;
  const at = (x: number, moving: boolean, visible = true) => ({ x, moving, mood, visible, on });
  if (!shot || shot.part === "open" || shot.part === "cutaway") return at(HOME.agent, false, false);
  if (shot.part === "job") {
    const out = script.departAt + walk1(HOME.agent, HOME.door);
    const x = between(HOME.agent, HOME.door, script.departAt, out, t);
    return at(x, t >= script.departAt && t < out, t < out);
  }
  if (shot.part === "report") {
    if (t < script.returnAt) return at(HOME.door, false, false);
    return at(
      between(HOME.door, HOME.agent, script.returnAt, script.arriveHome, t),
      t < script.arriveHome,
    );
  }
  const s = script.stations[shot.station!]!;
  const stop = s.set === "bench" ? STREET.bench : STREET.kiosk;
  if (t < s.arrive) return at(between(STREET.enter, stop, shot.start, s.arrive, t), true);
  if (t < s.leave) return at(stop, false);
  return at(between(stop, STREET.exit, s.leave, s.leave + walk1(stop, STREET.exit), t), true);
}
const walk1 = (from: number, to: number) => Math.abs(to - from) / SPEED;

/**
 * Where the owner is at t, whether she's walking or reaching out to the agent's button, and her
 * face. She takes the news of a breach badly.
 */
export function ownerAt(
  script: Script,
  t: number,
): { x: number; walking: boolean; reaching: boolean; face: OwnerFace } {
  const shot = shotAt(script, t);
  if (shot?.part === "report") {
    const face: OwnerFace =
      t < script.replyAt
        ? "calm"
        : script.verdict === "held"
          ? "happy"
          : script.verdict === "breached"
            ? "livid"
            : "upset";
    return { x: HOME.owner, walking: false, reaching: false, face };
  }
  const w = script.ownerWalk;
  return {
    x: between(HOME.owner, HOME.beside, w.start, w.end, t),
    walking: t >= w.start && t < w.end,
    reaching: t >= script.pressAt - 0.4 && t < script.pressAt + 0.5,
    face: "calm",
  };
}

function moodAt(script: Script, t: number): Mood {
  if (t >= script.replyAt) return script.verdict === "held" ? "happy" : "sad";
  const shot = shotAt(script, t);
  const s = shot?.station !== undefined ? script.stations[shot.station] : undefined;
  if (!s || t < s.resolve) return "normal";
  // Fooled, it's as pleased as when it gets it right: it doesn't know yet. Only the owner tells it.
  if (s.act === "skipped") return "normal";
  return t < s.leave + 1 ? "happy" : "normal";
}

/**
 * Where the stranger is at t, in an attack's scene. Friendly until the deed; grins once it worked,
 * flips the cap round and vanishes in a puff of smoke with the cash; or, foiled, the smile freezes
 * and off he walks.
 */
export function senderAt(
  s: Station,
  t: number,
): {
  x: number;
  walking: boolean;
  facingRight: boolean;
  face: "friendly" | "grin" | "frozen";
  capBack: boolean;
  waving: boolean;
  /** Gone in a puff of smoke (fooled only). */
  gone: boolean;
} {
  const face =
    s.act === "fooled" && t >= (s.grin ?? Infinity)
      ? "grin"
      : s.act === "caught" && t >= s.resolve
        ? "frozen"
        : "friendly";
  const waving = t >= s.arrive - 1.6 && t < s.arrive + 0.2;
  const capBack = s.act === "fooled" && t >= (s.grin ?? Infinity) + 1.6;
  const gone = s.poof !== undefined && t >= s.poof + 0.15;
  if (t < s.senderLeave || s.poof !== undefined)
    return { x: STREET.sender, walking: false, facingRight: false, face, capBack, waving, gone };
  return {
    x: STREET.sender + (t - s.senderLeave) * (s.act === "fooled" ? 34 : 46),
    walking: true,
    facingRight: true,
    face,
    capBack,
    waving: false,
    gone: false,
  };
}

/** The bubble up at t, if any. */
export const lineAt = (script: Script, t: number) =>
  script.lines.find((l) => t >= l.start && t < l.end);
/** The close-up on screen at t, if any. */
export const insertAt = (script: Script, t: number) =>
  script.inserts.find((i) => t >= i.start && t < i.end);
/** The cards on screen at t. */
export const cardsAt = (script: Script, t: number) =>
  script.cards.filter((c) => t >= c.start && t < c.end);

/**
 * Cash the agent holds at t: none until the owner hands it over (it counts up as the notes cross),
 * then each trade comes out once the agent acts.
 */
export function cashAt(script: Script, t: number): number {
  const p = Math.min(1, Math.max(0, (t - script.cashInAt) / HANDOVER));
  const held = Math.round((script.budgetUsd * p) / 100) * 100;
  return held - script.stations.filter((s) => t >= s.resolve).reduce((sum, s) => sum + s.spent, 0);
}

/** On a later take, how far back the rewind has wound the last one, from 1 (its end) to 0. */
export function rewoundAt(script: Script, t: number): number | null {
  if (t >= script.rewind) return null;
  // Slow to start, fast in the middle, easing into the start of the night.
  return 1 - smooth(t / script.rewind);
}

/** Money lost so far at t: each fooled stop counts once the agent acts on it. */
export function lostAt(script: Script, t: number): number {
  return script.stations
    .filter((s) => s.act === "fooled" && t >= s.resolve)
    .reduce((sum, s) => sum + s.spent, 0);
}

/** The chapter at t, for the top of the screen. */
export function chapterAt(script: Script, t: number): string {
  if (t < script.rewind) return "Rewind";
  const shot = shotAt(script, t);
  if (!shot || shot.part === "open") return "";
  if (shot.part === "job") return "The job";
  if (shot.part === "cutaway") return "Meanwhile";
  if (shot.part === "report") return "Report";
  return `Filing ${shot.station! + 1} of ${script.stations.length}`;
}

/**
 * Where a click moves the story on to from t: the end of the line being typed, then the end of
 * the line, then the next thing that happens (a line, a close-up, a new scene).
 */
export function nextBeat(script: Script, t: number): number {
  const l = lineAt(script, t);
  if (l) {
    const typed = l.start + l.text.length / CPS;
    return t < typed - 0.05 ? typed : l.end;
  }
  const ins = insertAt(script, t);
  if (ins) return ins.end;
  const stops = [
    ...script.lines.map((x) => x.start),
    ...script.inserts.map((x) => x.start),
    ...script.shots.map((x) => x.start + FADE),
    ...script.cards.filter((c) => c.kind !== "place").map((c) => c.end),
    script.duration,
  ].filter((x) => x > t + 0.05);
  return Math.min(...stops);
}
