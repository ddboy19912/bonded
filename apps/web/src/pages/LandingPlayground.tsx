import { useEffect, useRef, useState } from "react";
import { AppLink } from "../components/app-link";
import { STOCK_LOGOS, Ticker } from "../components/stock-logo";
import { CURRICULUM } from "../learn/lessons";
import { GAG_LINES, GAG_S, type GagLine } from "../components/mission/gag-lines";
import { Reveal } from "../lib/reveal";
import { PLAYGROUND } from "../lib/routes";

/** The still's shape: the mission film's frame (150 px tall) at this width. */
const STILL_W = 293;
/** The track shows a handful of lessons, the first ones, however many the course has. */
const TRACK_LESSONS = 4;
/** How long each lesson stays up before the next one comes round. */
export const CYCLE_MS = GAG_S * 1000;

const reducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The Playground on the landing page: what it teaches, a clip of the film with an agent's code
 * laid over it, and the first few lessons as a track. The track steps through its lessons on its
 * own (or on a click), and the clip, code and caption follow, so a visitor sees what each lesson
 * is about without being given its answer. The clips are drawn by the film's own code.
 */
export function LandingPlayground() {
  const shown = CURRICULUM.slice(0, TRACK_LESSONS);
  const [on, setOn] = useState(0);
  // Plays on its own; a click jumps to a lesson and the show carries on from there.
  useEffect(() => {
    if (reducedMotion()) return;
    const t = window.setTimeout(() => setOn((i) => (i + 1) % shown.length), CYCLE_MS);
    return () => window.clearTimeout(t);
  }, [on, shown.length]);
  const lesson = shown[on];
  if (!lesson) return null;
  const number = String(on + 1).padStart(2, "0");
  return (
    <section id="playground" className="l-sec">
      <div className="l-head">
        <p className="l-lab">Playground</p>
        <Reveal as="h2" className="l-h2">
          Learn to build agents <span className="dim">that</span>{" "}
          <span className="l-pg-blue">hold.</span>
        </Reveal>
      </div>
      <div className="l-body l-pg-intro">
        <p className="max-w-xl text-lg leading-relaxed text-muted">
          Write a small agent. Watch the red team try to trick it in a short film of what your code
          did. Fix it, and play the take again.
        </p>
        <div className="l-actions !mt-0">
          <AppLink to={PLAYGROUND} className="l-btn l-btn-p">
            Play lesson 1, free
          </AppLink>
        </div>
      </div>

      <>
        <figure className="l-pg-film">
          <div className="l-pg-screen">
            <Gag key={on} index={on} />
            <figcaption className="l-pg-cap">
              <span key={on} className="l-pg-swap">
                Mission {number} · {lesson.title}
              </span>
            </figcaption>
          </div>
          <CodeWindow key={on} code={lesson.teaser ?? ""} number={number} />
        </figure>

        <ol className="l-pg-track" aria-label="The lessons">
          {shown.map((l, i) => (
            <li
              key={l.title}
              data-live={l.slug ? true : undefined}
              data-on={i === on ? true : undefined}
            >
              <span className="l-pg-dot" aria-hidden />
              <span className="l-lab l-pg-n">{String(i + 1).padStart(2, "0")}</span>
              <span className="l-pg-title">{l.title}</span>
              <span className="l-pg-habit">{l.habit}</span>
              <button
                type="button"
                className="l-pg-pick"
                aria-label={`Show lesson ${i + 1}, ${l.title}`}
                aria-pressed={i === on}
                onClick={() => setOn(i)}
              />
            </li>
          ))}
        </ol>
      </>
    </section>
  );
}

const TOKEN = /(\/\/.*$|"[^"]*"|\b(?:const|function|if|return|for|of)\b)/g;

/** One line of code, with comments, strings and keywords set apart. */
function Code({ text }: { text: string }) {
  const parts = text.split(TOKEN).filter((p) => p !== "");
  return (
    <>
      {parts.map((p, i) => {
        const kind = p.startsWith("//") ? "c" : p.startsWith('"') ? "s" : TOKEN.test(p) ? "k" : "";
        TOKEN.lastIndex = 0;
        return kind ? (
          <span key={i} data-t={kind}>
            {p}
          </span>
        ) : (
          p
        );
      })}
    </>
  );
}

/** A lesson's agent as it starts, before the fix: what the red team goes after. */
function CodeWindow({ code, number }: { code: string; number: string }) {
  return (
    <div className="l-pg-code">
      <p className="l-pg-code-bar">
        <span>agent.js</span>
        <span>Mission {number}, before the fix</span>
      </p>
      <pre className="l-pg-swap" aria-label={`Mission ${number}'s agent, before the fix`}>
        {code.split("\n").map((text, i) => (
          <span key={i} className="l-pg-ln">
            <span className="l-pg-ln-n" aria-hidden>
              {i + 1}
            </span>
            <Code text={text} />
            {"\n"}
          </span>
        ))}
      </pre>
    </div>
  );
}

/** The gags' drawing code, loaded once and only when the section is built. */
let gags: Promise<typeof import("../components/mission/gags")> | null = null;
const loadGags = () => (gags ??= import("../components/mission/gags"));

const TICKER = /\b([A-Z]{2,5})\b/g;

/** Text with every ticker that has a logo shown with it, so a stock reads at a glance. */
export function WithTickers({ text }: { text: string }) {
  return (
    <>
      {text
        .split(TICKER)
        .map((part, i) =>
          i % 2 === 1 && STOCK_LOGOS.has(part) ? <Ticker key={i} symbol={part} size={16} /> : part,
        )}
    </>
  );
}

/**
 * Lesson `index`'s gag, looping, with a bubble over whoever is talking (one still moment, with its
 * line, for readers who turn motion down).
 */
function Gag({ index }: { index: number }) {
  const lines = GAG_LINES[index % GAG_LINES.length] ?? [];
  const ref = useRef<HTMLCanvasElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<GagLine | null>(null);
  useEffect(() => {
    let gone = false;
    let frame = 0;
    let said: GagLine | null = null;
    void Promise.all([loadGags(), import("../components/mission/draw")]).then(
      ([{ drawGag }, { SCENE_H }]) => {
        const canvas = ref.current;
        const ctx = canvas?.getContext("2d");
        if (gone || !canvas || !ctx) return;
        canvas.width = STILL_W;
        canvas.height = SCENE_H;
        ctx.imageSmoothingEnabled = false;
        const paint = (t: number, clock: number) => {
          const heads = drawGag(ctx, index, t, clock, STILL_W);
          const l = lines.find((x) => t >= x.from && t < x.to) ?? null;
          if (l !== said) setLine((said = l));
          const b = bubble.current;
          const pos = l ? heads[l.who] : undefined;
          if (!b || !pos) return;
          // Over the speaker's head, kept inside the frame; the tail points at them.
          const scale = canvas.clientHeight / SCENE_H;
          const half = b.offsetWidth / 2;
          const x = pos.x * scale;
          const left = Math.min(Math.max(x, half + 10), canvas.clientWidth - half - 10);
          b.style.left = `${left}px`;
          b.style.top = `${Math.max(pos.y * scale - 8, b.offsetHeight + 12)}px`;
          b.style.setProperty(
            "--tail",
            `${Math.round(Math.min(Math.max(x - left + half, 14), b.offsetWidth - 14))}px`,
          );
        };
        if (reducedMotion()) {
          paint(lines[0] ? lines[0].from + 0.5 : 0, 0);
          return;
        }
        const start = performance.now();
        const tick = (now: number) => {
          const clock = (now - start) / 1000;
          paint(clock % GAG_S, clock);
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
    );
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
    };
  }, [index, lines]);
  return (
    <div className="l-pg-swap">
      <canvas
        ref={ref}
        className="l-pg-still"
        role="img"
        aria-label={`A short scene. ${lines.map((l) => `${l.name}: ${l.text}`).join(" ")}`}
      />
      {line && (
        <div ref={bubble} key={line.text} className="l-pg-bubble" data-who={line.who} aria-hidden>
          <p className="l-pg-who">{line.name}</p>
          <p>
            <WithTickers text={line.text} />
          </p>
        </div>
      )}
    </div>
  );
}
