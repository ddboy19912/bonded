import type { Sfx as SceneSfx } from "../../learn/scene";

/**
 * The mission's music and sound, made in the browser with the Web Audio API: square and triangle
 * waves and a little noise, like an old console. No audio files, so nothing to license.
 *
 * Four loops (calm, suspect, bad, good), a tape-rewind whirr, and a handful of one-shot sounds. Quiet by default, and
 * silent where there's no audio (tests, old browsers).
 */

export type Music = "calm" | "suspect" | "bad" | "good" | "rewind";
export type Sfx = SceneSfx | "blip";

type Wave = "square" | "triangle";
interface Track {
  wave: Wave;
  gain: number;
  /** One entry per 16th note: a MIDI note, or null for a rest. */
  notes: (number | null)[];
  /** How many 16ths each note rings for. */
  len: number;
}
interface Theme {
  bpm: number;
  tracks: Track[];
  /** A soft hat on these 16ths of each bar. */
  hats?: number[];
}

/** Repeats a bar pattern over chord roots: `fill(root)` gives one bar of 16 steps. */
const bars = (roots: number[], fill: (root: number, i: number) => (number | null)[]) =>
  roots.flatMap((r, i) => fill(r, i));

const on = (steps: number[], note: number) =>
  Array.from({ length: 16 }, (_, i) => (steps.includes(i) ? note : null));
/** One bar of 16 steps from {step: note}. */
const bar = (notes: Record<number, number>) =>
  Array.from({ length: 16 }, (_, i) => notes[i] ?? null);

// Chords as offsets from the root.
const MINOR = [0, 3, 7, 12];
const MAJOR = [0, 4, 7, 12];
const arp = (root: number, chord: number[], every: number) =>
  Array.from({ length: 16 }, (_, i) => (i % every === 0 ? root + chord[(i / every) % 4]! : null));

const THEMES: Record<Music, Theme> = {
  // Tape winding back: fast falling runs, high and thin.
  rewind: {
    bpm: 300,
    tracks: [
      {
        wave: "square",
        gain: 0.035,
        len: 1,
        notes: Array.from({ length: 16 }, (_, i) => 96 - i * 2),
      },
      {
        wave: "triangle",
        gain: 0.12,
        len: 1,
        notes: Array.from({ length: 16 }, (_, i) => 60 - (i % 4)),
      },
    ],
  },
  // A night walk in A minor: Am, F, C, G.
  calm: {
    bpm: 84,
    tracks: [
      { wave: "triangle", gain: 0.5, len: 7, notes: bars([45, 41, 48, 43], (r) => on([0, 8], r)) },
      {
        wave: "square",
        gain: 0.07,
        len: 2,
        notes: bars([69, 65, 72, 67], (r, i) => arp(r, i === 0 ? MINOR : MAJOR, 2)),
      },
    ],
    hats: [4, 12],
  },
  // Someone's coming: a low pulse and a high, uneasy note.
  suspect: {
    bpm: 100,
    tracks: [
      {
        wave: "triangle",
        gain: 0.5,
        len: 1,
        notes: bars([38, 38], (r) =>
          bar({ 0: r, 2: r, 4: r + 1, 6: r, 8: r, 10: r, 12: r + 3, 14: r + 1 }),
        ),
      },
      {
        wave: "square",
        gain: 0.05,
        len: 3,
        notes: bars([81, 80], (r) => on([0, 10], r)),
      },
    ],
    hats: [2, 6, 10, 14],
  },
  // It went wrong: slow, falling, minor.
  bad: {
    bpm: 66,
    tracks: [
      { wave: "triangle", gain: 0.5, len: 14, notes: bars([33, 32], (r) => on([0], r)) },
      {
        wave: "square",
        gain: 0.06,
        len: 4,
        notes: [...bar({ 0: 76, 4: 74, 8: 72, 12: 71 }), ...bar({ 0: 69, 8: 68 })],
      },
    ],
  },
  // It went right: bright, quick, C major.
  good: {
    bpm: 116,
    tracks: [
      {
        wave: "triangle",
        gain: 0.5,
        len: 3,
        notes: bars([48, 43, 45, 41], (r) => on([0, 4, 8, 12], r)),
      },
      {
        wave: "square",
        gain: 0.07,
        len: 1,
        notes: bars([72, 67, 69, 65], (r, i) => arp(r, i === 2 ? MINOR : MAJOR, 1)),
      },
    ],
    hats: [2, 6, 10, 14],
  },
};

const SFX: Record<
  Sfx,
  {
    notes: number[];
    step: number;
    wave: Wave;
    gain: number;
    /** Noise instead of tones, through a filter: high-pass for ticks, low-pass for thumps. */
    noise?: { pass: "highpass" | "lowpass"; at: number; len?: number };
  }
> = {
  blip: { notes: [88], step: 0.025, wave: "square", gain: 0.025 },
  // Notes changing hands: a quick paper rustle.
  cash: {
    notes: [0, 0, 0, 0, 0, 0],
    step: 0.09,
    wave: "square",
    gain: 0.09,
    noise: { pass: "highpass", at: 3000, len: 0.07 },
  },
  // A button pressed.
  press: { notes: [76], step: 0.05, wave: "triangle", gain: 0.2 },
  // A smoke bomb: a low burst that dies away.
  poof: {
    notes: [0],
    step: 0.1,
    wave: "square",
    gain: 0.5,
    noise: { pass: "lowpass", at: 900, len: 0.9 },
  },
  // A fist on the desk.
  slam: {
    notes: [0],
    step: 0.1,
    wave: "square",
    gain: 0.6,
    noise: { pass: "lowpass", at: 260, len: 0.3 },
  },
  // The tape catching as it starts to wind back.
  rewind: { notes: [84, 79, 74, 69, 64], step: 0.05, wave: "square", gain: 0.05 },
  ding: { notes: [84, 91], step: 0.09, wave: "triangle", gain: 0.25 },
  "sting-bad": { notes: [67, 66, 65, 64, 52], step: 0.13, wave: "square", gain: 0.09 },
  "sting-good": { notes: [72, 76, 79, 84], step: 0.08, wave: "square", gain: 0.08 },
  win: { notes: [72, 76, 79, 84, 79, 84, 88], step: 0.11, wave: "square", gain: 0.08 },
  lose: { notes: [64, 63, 62, 61, 45], step: 0.2, wave: "triangle", gain: 0.3 },
  // The agent powering up: a rising sweep.
  boot: { notes: [48, 55, 60, 67, 72, 79], step: 0.06, wave: "square", gain: 0.06 },
  // A printer: quick dry ticks.
  print: {
    notes: [96, 96, 96, 96, 96, 96, 96, 96, 96, 96],
    step: 0.06,
    wave: "square",
    gain: 0.04,
    noise: { pass: "highpass", at: 7000 },
  },
};

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export class Chiptune {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private theme: Music | null = null;
  private step = 0;
  private next = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private muted: boolean;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  /** Starts audio. Browsers allow it only after the reader has clicked or pressed a key. */
  wake() {
    if (this.muted) return;
    if (!this.ctx) {
      const Ctor =
        typeof window === "undefined"
          ? undefined
          : (window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 30);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      void this.ctx?.suspend();
    } else this.wake();
  }

  /** Goes quiet while the page is out of sight (a background tab, a hidden window); wake() resumes. */
  pause() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    void this.ctx?.suspend();
  }

  /** Switches the loop. The new one starts on the next beat. */
  play(theme: Music) {
    if (this.theme === theme) return;
    this.theme = theme;
    this.step = 0;
  }

  sfx(name: Sfx) {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    const s = SFX[name];
    const now = this.ctx.currentTime;
    s.notes.forEach((n, i) =>
      s.noise
        ? this.hat(now + i * s.step, s.gain, s.noise.len ?? s.step * 0.8, s.noise)
        : this.tone(s.wave, hz(n), now + i * s.step, s.step * 1.4, s.gain),
    );
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    void this.ctx?.close();
    this.ctx = null;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.theme || ctx.state !== "running") return;
    const theme = THEMES[this.theme];
    const sixteenth = 60 / theme.bpm / 4;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.15) {
      for (const tr of theme.tracks) {
        const note = tr.notes[this.step % tr.notes.length];
        if (note != null) this.tone(tr.wave, hz(note), this.next, sixteenth * tr.len, tr.gain);
      }
      if (theme.hats?.includes(this.step % 16)) this.hat(this.next);
      this.next += sixteenth;
      this.step++;
    }
  }

  private tone(wave: Wave, freq: number, at: number, dur: number, gain: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.05, dur));
    osc.connect(g).connect(this.master!);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  private hat(
    at: number,
    gain = 0.05,
    dur = 0.04,
    filter: { pass: "highpass" | "lowpass"; at: number } = { pass: "highpass", at: 7000 },
  ) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = filter.pass;
    hp.frequency.value = filter.at;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(hp).connect(g).connect(this.master!);
    src.start(at);
    src.stop(at + Math.min(1, dur + 0.05));
  }
}
