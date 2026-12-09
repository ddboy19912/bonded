/**
 * The mission scene's pixel art, drawn as text: one character per pixel, "." for none, and a
 * palette per sprite. Kept as data so new characters and props are a few lines each.
 */

export type Sprite = readonly string[];
export type Palette = Readonly<Record<string, string>>;

/** A dusk city: indigo overhead, warm haze on the horizon, the brand blue in the agent and signs. */
export const C = {
  sky: [
    "#0b0a22",
    "#120f30",
    "#1a133d",
    "#25174a",
    "#341b54",
    "#4a215c",
    "#64295f",
    "#82345f",
    "#a3445c",
    "#c45a55",
    "#de7a4f",
  ],
  star: "#fff3dc",
  moon: "#fff1d6",
  moonShade: "#e6c9a8",
  cloud: "#3c2453",
  cloudLit: "#a2475e",
  far: ["#2a1b45", "#2f1d4b", "#271a40"],
  farWindow: "#8a5a6e",
  near: ["#1f2340", "#2c1f3d", "#1d2f3a", "#382634", "#262a46", "#30233f"],
  windowWarm: "#ffd27a",
  windowAmber: "#ffb347",
  windowCool: "#9db5ff",
  windowOff: "#15162a",
  neon: ["#ff6fa8", "#5ee0d0", "#3c6bff", "#ffb347"],
  road: "#17172a",
  roadLine: "#4b4868",
  curb: "#5a5577",
  walk: "#25243c",
  walkSeam: "#1c1b30",
  lampPole: "#2b2944",
  lampHead: "#ffe2a8",
  glow: "rgb(255 210 140 / 0.045)",
  held: "#7ee2b0",
  breach: "#ff7a45",
  breachDeep: "#ff5c3a",
  warn: "#ffb347",
  paper: "#f4efe3",
  paperLine: "#8a8f9a",
} as const;

/** The agent: a small blue bot with a visor and an antenna. Rows 5–8 are its eyes. */
export const AGENT: Sprite = [
  ".......a........",
  ".......k........",
  "....hhhhhhhh....",
  "...hbbbbbbbbd...",
  "..hbbbbbbbbbbd..",
  "..hbvvvvvvvvbd..",
  "..hbvwwvvwwvbd..",
  "..hbvwwvvwwvbd..",
  "..hbvvvvvvvvbd..",
  "..hbbbbbbbbbbd..",
  ".nhbbbbbbbbbbdn.",
  ".nhbbbbbbbbbbdn.",
  "...dbbbbbbbbd...",
  "....dddddddd....",
];
/** Eyes by mood: content, pleased (^ ^), and let down. */
export const AGENT_EYES = {
  normal: AGENT.slice(5, 9),
  happy: ["..hbvvvvvvvvbd..", "..hbvwvvvvwvbd..", "..hbwvwvvwvwbd..", "..hbvvvvvvvvbd.."],
  sad: ["..hbvvvvvvvvbd..", "..hbvvvvvvvvbd..", "..hbvwwvvwwvbd..", "..hbwvvvvvvwbd.."],
  blink: ["..hbvvvvvvvvbd..", "..hbvvvvvvvvbd..", "..hbvwwvvwwvbd..", "..hbvvvvvvvvbd.."],
  off: ["..hbvvvvvvvvbd..", "..hbvvvvvvvvbd..", "..hbvvvvvvvvbd..", "..hbvvvvvvvvbd.."],
} as const;
export const AGENT_LEGS: readonly Sprite[] = [
  ["....dd....dd....", "....dd....dd...."],
  ["...dd......dd...", "..dd........dd.."],
  [".....dd..dd.....", ".....dd..dd....."],
];
export const AGENT_PAL: Palette = {
  a: "#e6edff",
  k: "#6f8bd8",
  h: "#9db5ff",
  b: "#3c6bff",
  d: "#1e40af",
  v: "#0a1030",
  w: "#e8f0ff",
  n: "#2f5ff5",
};

/** The owner: hair down, a coral jacket, a phone in hand. */
export const OWNER: Sprite = [
  "...hhhhhh...",
  "..hhhhhhhh..",
  ".hhsssssshh.",
  ".hhsEssEshh.",
  ".hhsssssshh.",
  ".hhssMMsshh.",
  ".hh.ssss.hh.",
  "..ttttttttt.",
  ".tttttttttt.",
  ".tttwwwwttt.",
  ".stttwwtttf.",
  "..tttttttt..",
  "..tttttttt..",
  "..pppppppp..",
  "..ppp..ppp..",
  "..ppp..ppp..",
  "..ppp..ppp..",
  "..kkk..kkk..",
];
/**
 * The owner's face (rows 2–6, brows to chin): as she is, pleased, upset, and livid (brows down in
 * a V, mouth open, shouting).
 */
export const OWNER_FACE = {
  calm: OWNER.slice(2, 7),
  happy: [".hhsssssshh.", ".hhsEssEshh.", ".hhsssssshh.", ".hhsMssMshh.", ".hh.sMMs.hh."],
  upset: [".hhsssssshh.", ".hhsEssEshh.", ".hhsssssshh.", ".hhssMMsshh.", ".hh.MssM.hh."],
  livid: [".hhEssssEhh.", ".hhsEssEshh.", ".hhsssssshh.", ".hhsMMMMshh.", ".hh.MWWM.hh."],
} as const;
/** Her skin when she's livid: flushed. */
export const OWNER_FLUSH = "#f08a7a";
export const OWNER_PAL: Palette = {
  h: "#4a2c22",
  s: "#e8b48f",
  E: "#1a1420",
  M: "#a0484a",
  W: "#fff6e6",
  t: "#e0695a",
  w: "#f4efe3",
  f: "#3c6bff",
  p: "#2d3352",
  k: "#141320",
};

/** Twelve-wide legs, standing and two walking frames, for the stranger. */
export const LEGS12: readonly Sprite[] = [
  ["..ppp..ppp..", "..ppp..ppp..", "..ppp..ppp..", "..kkk..kkk.."],
  ["..ppp..ppp..", ".ppp....ppp.", ".pp......pp.", ".kk......kk."],
  ["...pp..pp...", "...pp..pp...", "...pp..pp...", "...kk..kk..."],
];

/**
 * The friendly stranger (the red team in disguise), facing right: a flat cap, ginger hair, rosy
 * cheeks, a mustard cardigan. Rows 0–2 are the cap and rows 4–8 the face, so both can be swapped.
 */
export const STRANGER: Sprite = [
  "...cccccc...",
  "..cccccccc..",
  "..ccccccccbb",
  "..hssssssh..",
  "..sEssssEs..",
  "..srssssrs..",
  "..sMssssMs..",
  "...sMMMMs...",
  "....ssss....",
  "..yyywwyyy..",
  ".yyyywwyyyy.",
  ".yyyyowyyyy.",
  ".yyyywwyyyy.",
  ".syyyowyyys.",
  "..yyyywyyy..",
  "..pppppppp..",
];
/** His face: friendly, the grin once the trick has worked, and frozen when it didn't. */
export const STRANGER_FACE = {
  friendly: STRANGER.slice(4, 9),
  grin: ["..sEssssEs..", "..srEssEsr..", "..MssssssM..", "..sMWWWWMs..", "...sMMMMs..."],
  frozen: ["..sEssssEs..", "..srssssrs..", "..ssssssss..", "...sMMMMs...", "....ssss...."],
} as const;
/** The cap turned round, brim at the back: the disguise is off. */
export const CAP_BACK: Sprite = ["...cccccc...", "..cccccccc..", "bbcccccccc.."];
/** The same man from behind, in his room, before the cap goes on. */
export const STRANGER_BACK: Sprite = [
  "............",
  "............",
  "....hhhh....",
  "..hhhhhhhh..",
  "..hhhhhhhh..",
  "..hhhhhhhh..",
  ".shhhhhhhhs.",
  "...hhhhhh...",
  "....ssss....",
  "..yyyyyyyy..",
  ".yyyyyyyyyy.",
  ".yyyyyyyyyy.",
  ".yyyyyyyyyy.",
  ".syyyyyyyys.",
  "..yyyyyyyy..",
  "..pppppppp..",
];
export const CAP: Sprite = ["...cccccc...", "..cccccccc..", "..cccccccc.."];
export const STRANGER_PAL: Palette = {
  c: "#8a5a3c",
  b: "#6b4329",
  h: "#c9773b",
  s: "#f0c09a",
  E: "#1a1420",
  r: "#e89a8a",
  M: "#7a3030",
  W: "#fff6e6",
  y: "#d9a441",
  w: "#f4efe3",
  o: "#7a5a2a",
  p: "#3d3a52",
  k: "#141320",
};

export const PAPER: Sprite = ["pppppp", "pllllp", "pppppp", "pllllp", "pppppp"];
export const PAPER_PAL: Palette = { p: C.paper, l: C.paperLine };

export const MAGNIFIER: Sprite = [
  ".ggg...",
  "g...g..",
  "g...g..",
  "g...g..",
  ".ggg...",
  "....k..",
  ".....k.",
];
export const MAGNIFIER_PAL: Palette = { g: C.held, k: "#9db5ff" };

/** A banknote, flat and mid-flutter, and a wad of them with a paper band. */
export const BILL: readonly Sprite[] = [
  ["ggggggg", "glldllg", "gldddlg", "glldllg", "ggggggg"],
  ["ggggggg", "gldddlg", "ggggggg"],
];
export const CASH: Sprite = [
  "gggggggg",
  "glllllll",
  "gggggggg",
  "wwwwwwww",
  "gggggggg",
  "glllllll",
  "gggggggg",
];
export const MONEY: Palette = { g: "#3f8a4f", l: "#9fdc9a", d: "#2f6b3c", w: "#f4efe3" };

/** A small car, facing right: r body, g glass, h headlight, t taillight, k wheels. */
export const CAR: Sprite = [
  "....rrrrrr......",
  "...rggrrggr.....",
  ".rrrrrrrrrrrrrh.",
  "trrrrrrrrrrrrrrh",
  ".rrrrrrrrrrrrrr.",
  "..kk.......kk...",
];

/** Draws a sprite with its top-left at (x, y), in whole pixels. */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  pal: Palette,
  x: number,
  y: number,
  flip = false,
) {
  const w = sprite[0]!.length;
  for (let r = 0; r < sprite.length; r++) {
    const row = sprite[r]!;
    for (let c = 0; c < row.length; c++) {
      const color = pal[row[c]!];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x + (flip ? w - 1 - c : c)), Math.round(y + r), 1, 1);
    }
  }
}
