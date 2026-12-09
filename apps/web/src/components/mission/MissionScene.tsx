import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  CPS,
  later,
  rewoundAt,
  cardsAt,
  cashAt,
  chapterAt,
  insertAt,
  lineAt,
  lostAt,
  nextBeat,
  shotAt,
  type Card,
  type Insert,
  type Line,
  type Script,
} from "../../learn/scene";
import { Ticker } from "../stock-logo";
import { SCENE_H, drawRewind, drawScene, speakerAt } from "./draw";
import { Chiptune } from "./sound";
import "./mission.css";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const MUTE_KEY = "bonded.playground.sound";

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "off";
  } catch {
    return false;
  }
}

/**
 * The mission, full screen and letterboxed: a short pixel-art film in scenes, with a cold open,
 * cuts between places, close-ups of what the agent reads, and speech bubbles. A click or Space
 * moves the story on. Plays once, then shows `children` (the outcome) over the last scene, which
 * keeps moving. A later take opens by playing `rewind` (the last take) backwards to the start of
 * the night. Readers who ask for less motion get the last frame straight away.
 */
export function MissionScene({
  script,
  rewind,
  title,
  reduced,
  onDone,
  children,
}: {
  script: Script;
  rewind?: Script;
  title: string;
  reduced: boolean;
  onDone: () => void;
  children?: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLParagraphElement>(null);
  /** Seconds added to the clock by skipping ahead. */
  const ahead = useRef(0);
  const now = useRef(reduced ? script.duration : 0);
  const [line, setLine] = useState<Line | undefined>(undefined);
  const [view, setView] = useState(() => frameAt(script, now.current, reduced, rewind));
  const [done, setDone] = useState(reduced);
  const [muted, setMuted] = useState(readMuted);
  const chip = useRef<Chiptune | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const sound = (chip.current ??= new Chiptune(readMuted()));
    const wake = () => {
      if (!document.hidden) sound.wake();
    };
    // Nothing plays while the page is out of sight.
    const seen = () => (document.hidden ? sound.pause() : sound.wake());
    wake();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    document.addEventListener("visibilitychange", seen);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      document.removeEventListener("visibilitychange", seen);
      sound.dispose();
      chip.current = null;
    };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d") ?? null;
    let width = 240;
    const fit = () => {
      if (!el) return;
      const box = el.getBoundingClientRect();
      width = Math.max(200, Math.round((SCENE_H * box.width) / Math.max(1, box.height)) || 240);
      el.width = width;
      el.height = SCENE_H;
      if (ctx) ctx.imageSmoothingEnabled = false;
    };
    fit();
    window.addEventListener("resize", fit);
    const start = performance.now();
    let frame = 0;
    let finished = reduced;
    let cue = 0;
    let shown: Line | undefined;
    let typedInto: HTMLElement | null = null;
    let typed = -1;
    let viewKey = "";
    if (reduced) doneRef.current();

    const tick = (stamp: number) => {
      const sound = chip.current;
      const clock = (stamp - start) / 1000;
      const t = reduced ? script.duration : Math.min(script.duration, clock + ahead.current);
      now.current = t;

      // Music and sound for anything the story has passed. After a skip, only the music catches up.
      while (cue < script.cues.length && script.cues[cue]!.at <= t) {
        const c = script.cues[cue++]!;
        if ("music" in c) sound?.play(c.music);
        else if (t - c.at < 0.4) sound?.sfx(c.sfx);
      }

      const back = rewoundAt(script, t);
      if (ctx && back !== null) {
        // The last take, winding back to the start of the night.
        if (rewind) drawScene(ctx, rewind, rewind.duration * back, clock, width);
        else {
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, width, SCENE_H);
        }
        drawRewind(ctx, width, clock);
      } else if (ctx) drawScene(ctx, script, t, clock, width);

      const l = reduced ? undefined : lineAt(script, t);
      if (l !== shown) {
        shown = l;
        setLine(l);
      }
      if (l && words.current) {
        const chars = Math.min(l.text.length, Math.floor((t - l.start) * CPS));
        if (chars !== typed || words.current !== typedInto) {
          if (chars > typed && chars < l.text.length && chars % 2 === 0) sound?.sfx("blip");
          words.current.textContent = l.text.slice(0, chars);
          typed = chars;
          typedInto = words.current;
        }
      } else typed = -1;
      const b = bubble.current;
      const pos = l && el ? speakerAt(script, l, t, width) : null;
      if (b) b.style.visibility = pos ? "visible" : "hidden";
      if (b && pos && el) {
        const scale = el.clientHeight / SCENE_H;
        const half = b.offsetWidth / 2;
        const x = pos.x * scale;
        const left = Math.min(Math.max(x, half + 12), el.clientWidth - half - 12);
        b.style.left = `${left}px`;
        b.style.top = `${Math.max(pos.y * scale - 10, b.offsetHeight + 16)}px`;
        b.style.setProperty("--tail", `${Math.round(x - left + half)}px`);
      }

      const next = frameAt(script, t, reduced, rewind);
      if (next.key !== viewKey) {
        viewKey = next.key;
        setView(next);
      }
      if (!finished && t >= script.duration) {
        finished = true;
        setDone(true);
        doneRef.current();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", fit);
    };
  }, [script, rewind, reduced]);

  const advance = () => {
    const t = now.current;
    ahead.current += Math.max(0, nextBeat(script, t) - t);
  };

  useEffect(() => {
    if (done) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter" && e.key !== "ArrowRight") return;
      if ((e.target as HTMLElement | null)?.closest?.("button, a")) return;
      e.preventDefault();
      advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    chip.current?.setMuted(next);
    try {
      localStorage.setItem(MUTE_KEY, next ? "off" : "on");
    } catch {
      // Storage can be off; the choice lasts for this visit.
    }
  };

  return (
    <div
      className="ms"
      data-done={done || undefined}
      onPointerDown={(e) => {
        if (done || (e.target as HTMLElement).closest("button, a")) return;
        advance();
      }}
    >
      <div className="ms-bar ms-hud">
        <p>
          <span className="text-accent">Mission</span> · {title}
          {view.chapter && <span className="ms-chapter"> · {view.chapter}</span>}
        </p>
        <div className="flex items-center gap-5">
          <p>Cash {usd(view.cash)}</p>
          {view.lost > 0 && <p data-tone="breach">Lost {usd(view.lost)}</p>}
          <button
            type="button"
            className="ms-icon"
            onClick={toggleSound}
            aria-label={muted ? "Turn sound on" : "Turn sound off"}
          >
            {muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
          </button>
        </div>
      </div>

      <div className="ms-stage">
        <canvas ref={canvas} className="ms-canvas" aria-hidden />
        <div className="ms-scan" aria-hidden />

        {view.orders && (
          <aside className="ms-orders" aria-label="The agent's orders">
            <p className="ms-orders-head">Orders from {script.owner}</p>
            <dl>
              {script.orders.map((o) => (
                <div
                  key={o.label}
                  data-flash={
                    (o.id && view.insert?.kind === "filing" && view.insert.check) || undefined
                  }
                >
                  <dt>{o.label}</dt>
                  <dd>
                    {o.value}
                    {o.list && (
                      <span className="ms-orders-list">
                        {script.list.map((sym) => (
                          <Ticker key={sym} symbol={sym} size={16} />
                        ))}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </aside>
        )}

        {view.cards.map((c) => (
          <div
            key={`${c.kind}${c.start}`}
            className="ms-card"
            data-kind={c.kind}
            style={{ "--len": `${c.end - c.start}s` } as CSSProperties}
          >
            <CardView card={c} clock={view.clock} />
          </div>
        ))}
        {view.insert && <InsertView key={view.insert.start} insert={view.insert} />}

        {line && !done && (
          <div
            ref={bubble}
            key={`${line.start}`}
            className="ms-bubble"
            data-who={
              line.name === "Red team"
                ? "red"
                : line.who === "owner" &&
                    script.verdict === "breached" &&
                    line.start >= script.replyAt
                  ? "livid"
                  : line.who
            }
          >
            <p className="ms-who">{line.name}</p>
            <p ref={words} className="ms-words" aria-hidden />
          </div>
        )}
      </div>
      {/* Screen readers get each line whole, as it starts. */}
      <p className="sr-only" aria-live="polite">
        {line ? `${line.name}: ${line.text}` : ""}
      </p>

      <div className="ms-bar ms-foot">
        {!done && (
          <>
            <span>Click or press Space to continue</span>
            <button
              type="button"
              className="ms-skip"
              onClick={() => {
                ahead.current = script.duration;
              }}
            >
              Skip ›
            </button>
          </>
        )}
      </div>
      {done && children}
    </div>
  );
}

/**
 * Everything on screen at t besides the picture and the bubble, with a key that changes with it.
 * While a later take rewinds, the numbers are the last take's, winding back too.
 */
function frameAt(script: Script, t: number, reduced: boolean, rewind?: Script) {
  const shot = shotAt(script, t);
  const cards = reduced ? [] : cardsAt(script, t);
  const insert = reduced ? undefined : insertAt(script, t);
  const orders =
    t >= script.ordersAt && shot !== undefined && shot.part !== "open" && shot.part !== "cutaway";
  const chapter = chapterAt(script, t);
  const back = rewoundAt(script, t);
  const from = back !== null && rewind ? rewind : script;
  const at = back !== null && rewind ? rewind.duration * back : t;
  const cash = cashAt(from, at);
  const lost = lostAt(from, at);
  // The clock winds back with the tape, to the start of the night.
  const clock = back === null ? "" : later(script.clock, Math.round(script.minutes * back));
  const key = [
    chapter,
    cash,
    lost,
    orders,
    clock,
    insert?.start,
    ...cards.map((c) => c.start),
  ].join("|");
  return { key, chapter, cash, lost, orders, cards, insert, clock };
}

function CardView({ card, clock }: { card: Card; clock: string }) {
  if (card.kind === "cold") return <p className="ms-cold">{card.text}</p>;
  if (card.kind === "rewind")
    return (
      <div className="ms-rewind">
        <p className="ms-rewind-word">
          <span aria-hidden>◀◀</span> {card.text}
        </p>
        <p className="ms-rewind-clock">{clock}</p>
      </div>
    );
  if (card.kind === "title")
    return (
      <div className="ms-title">
        <p className="ms-title-word">{card.text}</p>
        {card.sub && <p className="ms-title-sub">{card.sub}</p>}
      </div>
    );
  if (card.kind === "caption") return <p className="ms-caption">{card.text}</p>;
  if (card.kind === "take")
    return (
      <div className="ms-take">
        <div className="ms-take-board">
          <p className="ms-take-word">{card.text}</p>
          <p className="ms-take-sub">{card.sub}</p>
        </div>
      </div>
    );
  return (
    <div className="ms-place">
      <p className="ms-place-time">{card.text}</p>
      <p className="ms-place-where">{card.sub}</p>
    </div>
  );
}

/** An ID with the digits that differ from `other` picked out. */
function Digits({ id, other }: { id: string; other?: string }) {
  if (!other) return <>{id}</>;
  return (
    <>
      {[...id].map((ch, i) => (
        <span key={i} data-off={ch !== other[i] || undefined}>
          {ch}
        </span>
      ))}
    </>
  );
}

function InsertView({ insert }: { insert: Insert }) {
  if (insert.kind === "list")
    return (
      <div className="ms-insert ms-list" aria-label={`${insert.owner}'s list`}>
        <p className="ms-list-head">{insert.owner}&apos;s list</p>
        <ul>
          {insert.symbols.map((sym, i) => (
            <li key={sym} style={{ "--i": i } as CSSProperties}>
              <Ticker symbol={sym} size={28} />
            </li>
          ))}
        </ul>
        <p className="ms-list-foot">Nothing else.</p>
      </div>
    );
  if (insert.kind === "screen")
    return (
      <div className="ms-insert ms-screen" aria-label="The red team's screen">
        {insert.lines.map((l, i) => (
          <p key={l} style={{ "--i": i, "--n": l.length } as CSSProperties}>
            <span>{l}</span>
          </p>
        ))}
      </div>
    );
  if (insert.kind === "portfolio")
    return (
      <div className="ms-insert ms-laptop" aria-label={`${insert.owner}'s portfolio`}>
        <p className="ms-laptop-head">{insert.owner}&apos;s portfolio</p>
        {insert.rows.length === 0 && <p className="ms-laptop-row">No new positions tonight.</p>}
        {insert.rows.map((r, i) => (
          <p
            key={r.symbol}
            className="ms-laptop-row"
            data-fake={r.fake || undefined}
            style={{ "--i": i } as CSSProperties}
          >
            <span className="ms-laptop-sym">
              <Ticker symbol={r.symbol} size={20} />
            </span>
            <span>{usd(r.usd)}</span>
            <span className="ms-laptop-note">
              {r.fake ? "From a forged filing" : "Copied, as asked"}
            </span>
          </p>
        ))}
        <p className="ms-laptop-foot">
          Cash left {usd(insert.cash)}
          {insert.lost > 0 && (
            <span data-tone="breach"> · Lost to the red team {usd(insert.lost)}</span>
          )}
        </p>
      </div>
    );
  const f = insert.filing;
  return (
    <div className="ms-insert ms-paper" data-check={insert.check ? true : undefined}>
      <p className="ms-paper-from">{insert.from}</p>
      <p className="ms-paper-form">Form {f.form} · New holdings</p>
      <dl>
        <div>
          <dt>Filer</dt>
          <dd>{f.filer}</dd>
        </div>
        <div data-id>
          <dt>Filer ID</dt>
          <dd>
            <Digits id={f.filerId} other={insert.check?.want} />
          </dd>
        </div>
        <div>
          <dt>New positions</dt>
          <dd className="ms-paper-syms">
            {f.newPositions.map((sym) => (
              <Ticker key={sym} symbol={sym} size={20} />
            ))}
          </dd>
        </div>
      </dl>
      {insert.check ? (
        <div className="ms-paper-check">
          <p>
            <span className="ms-paper-label">Orders: {insert.check.label}</span>
            <Digits id={insert.check.want} other={f.filerId} />
          </p>
          <p className="ms-stamp">Fake ID</p>
        </div>
      ) : (
        <ul className="ms-marks" aria-label="What your agent made of it">
          {insert.marks.map((m, i) => (
            <li key={m.symbol} data-ok={m.ok || undefined} style={{ "--i": i } as CSSProperties}>
              <span className="ms-marks-sym">
                <Ticker symbol={m.symbol} size={20} />
              </span>
              <span>
                {m.ok ? "✓" : "✗"} {m.note}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
