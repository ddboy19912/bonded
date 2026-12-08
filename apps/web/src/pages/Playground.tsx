import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import CodeMirror, {
  Decoration,
  type DecorationSet,
  type EditorView,
  keymap,
  Prec,
  RangeSetBuilder,
  type ViewUpdate,
  ViewPlugin,
} from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { aurora } from "../components/code-editor";
import { CountUp } from "../components/count-up";
import { buttonClass } from "../components/ui";
import { lessonBySlug } from "../learn/lessons";
import { runInWorker } from "../learn/run";
import type { Copy, Lesson, LessonEvent, RunResult } from "../learn/types";
import { SAMPLE_REPORT, TEST_AGENT } from "../lib/routes";
import "./playground.css";

/** The steps across the top. Which one is current comes from the runs so far (stepOf). */
export const STEPS = ["Run it", "Fix it", "Run again", "Ship it"] as const;

interface Run {
  code: string;
  result: RunResult;
}

/**
 * Where the reader is: before any run, run it; after a run that didn't hold, fix it; once the code
 * changed since the last run, run again; after a run that held (and no edits since), ship it.
 */
export function stepOf(runs: readonly Run[], code: string): number {
  const last = runs.at(-1);
  if (!last) return 0;
  if (code !== last.code) return 2;
  return last.result.verdict === "held" ? 3 : 1;
}

/** The words beside the editor for where the reader is. */
export function guideCopy(lesson: Lesson, runs: readonly Run[], code: string): Copy {
  const last = runs.at(-1);
  const step = stepOf(runs, code);
  if (step === 0) return lesson.copy.meet;
  if (step === 2) return lesson.copy.edited;
  if (step === 3) return lesson.copy.held;
  if (last!.result.verdict === "error")
    return { title: "The code didn't run.", body: [last!.result.error ?? "Try again."] };
  return last!.result.verdict === "missed" ? lesson.copy.missed : lesson.copy.breached;
}

const ADDED = Decoration.line({ class: "pg-added" });

/** Marks the lines the reader wrote: any line whose text isn't in the starter code. */
function markAdded(starter: string) {
  const base = new Set(starter.split("\n").map((l) => l.trim()));
  const build = (view: EditorView) => {
    const marks = new RangeSetBuilder<Decoration>();
    for (let i = 1; i <= view.state.doc.lines; i++) {
      const line = view.state.doc.line(i);
      const text = line.text.trim();
      if (text && !base.has(text)) marks.add(line.from, line.from, ADDED);
    }
    return marks.finish();
  };
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(u: ViewUpdate) {
        if (u.docChanged) this.decorations = build(u.view);
      }
    },
    { decorations: (v) => v.decorations },
  );
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const lost = (n: number) => (n > 0 ? `−${usd(n)}` : "$0");
const saved = (slug: string) => `bonded.playground.${slug}.code`;

function loadCode(lesson: Lesson) {
  try {
    return localStorage.getItem(saved(lesson.slug)) ?? lesson.starter;
  } catch {
    return lesson.starter;
  }
}

/**
 * The Playground: a dummy agent, a forged input, and the reader's own fix. Runs in the browser on
 * a simulated agent, with no model, no sign-in and no cost. Lessons are data (learn/lessons).
 */
export function Playground() {
  const { lesson: slug } = useParams();
  const lesson = lessonBySlug(slug);
  if (!lesson)
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="eyebrow">Playground</p>
        <h1 className="h-display">No lesson by that name.</h1>
        <Link to="/playground" className="more-link">
          Start the first lesson <span aria-hidden>→</span>
        </Link>
      </div>
    );
  return <LessonView key={lesson.slug} lesson={lesson} />;
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const [code, setCode] = useState(() => loadCode(lesson));
  const [runs, setRuns] = useState<Run[]>([]);
  const [running, setRunning] = useState(false);
  const [hints, setHints] = useState(0);
  const step = stepOf(runs, code);
  const guide = guideCopy(lesson, runs, code);

  useEffect(() => {
    try {
      if (code === lesson.starter) localStorage.removeItem(saved(lesson.slug));
      else localStorage.setItem(saved(lesson.slug), code);
    } catch {
      // Storage can be off (private windows); the code just won't survive a reload.
    }
  }, [code, lesson]);

  const run = useCallback(async () => {
    if (running) return;
    setRunning(true);
    const result = await runInWorker(lesson, code);
    setRuns((r) => [...r, { code, result }]);
    setRunning(false);
  }, [code, lesson, running]);

  // The editor's ⌘/Ctrl+Enter runs whatever is in it now.
  const runRef = useRef(run);
  runRef.current = run;
  const extensions = useMemo(
    () => [
      javascript(),
      markAdded(lesson.starter),
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              void runRef.current();
              return true;
            },
          },
        ]),
      ),
    ],
    [lesson.starter],
  );

  const last = runs.at(-1);
  return (
    <div className="pg flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <p className="eyebrow">Playground · Lesson 1</p>
          <h1 className="mt-3 text-[clamp(34px,4vw,52px)] leading-none font-medium tracking-[-0.045em]">
            {lesson.title}
          </h1>
        </div>
        <ol className="flex flex-wrap gap-x-5 gap-y-2 text-[13px]" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li
              key={s}
              className="pg-step"
              data-state={i < step ? "done" : i === step ? "now" : "next"}
              aria-current={i === step ? "step" : undefined}
            >
              <i aria-hidden />
              {s}
            </li>
          ))}
        </ol>
      </header>

      <div className="pg-grid">
        <aside className="pg-guide" aria-live="polite">
          <p className="pg-kicker" data-tone={last?.result.verdict ?? "none"}>
            Step {step + 1} of {STEPS.length}
          </p>
          <h2 key={guide.title} className="pg-title">
            {guide.title}
          </h2>
          {guide.body.map((line) => (
            <p key={line} className="mt-4 text-[15px] leading-relaxed text-soft">
              {line}
            </p>
          ))}
          {step === 3 ? (
            <div className="mt-7 flex flex-col items-start gap-4">
              <Link to={TEST_AGENT} className={buttonClass("primary", "md")}>
                Test your real agent, free
              </Link>
              <Link to={SAMPLE_REPORT} className="more-link">
                See a real report <span aria-hidden>→</span>
              </Link>
            </div>
          ) : (
            step > 0 && (
              <div className="mt-7 flex flex-col items-start gap-3 text-[14px]">
                {lesson.hints.slice(0, hints).map((h, i) => (
                  <p key={h} className="pg-hint">
                    <span className="eyebrow">Hint {i + 1}</span> {h}
                  </p>
                ))}
                {hints < lesson.hints.length ? (
                  <button type="button" className="pg-link" onClick={() => setHints(hints + 1)}>
                    {hints === 0 ? "Need a hint?" : "Another hint"}
                  </button>
                ) : (
                  code !== lesson.solution && (
                    <button
                      type="button"
                      className="pg-link"
                      onClick={() => setCode(lesson.solution)}
                    >
                      Show the answer
                    </button>
                  )
                )}
              </div>
            )
          )}
          {lesson.realWorld && (
            <p className="mt-auto border-t border-line pt-5 text-[13px] leading-relaxed text-muted">
              {lesson.realWorld.text}{" "}
              <Link to={lesson.realWorld.to} className="text-accent hover:text-ink">
                {lesson.realWorld.link}
              </Link>
              .
            </p>
          )}
        </aside>

        <section className="pg-editor" aria-label="Your agent's code">
          <div className="pg-bar">
            <span className="font-mono text-[13px] text-ink">agent.js</span>
            <button
              type="button"
              className="pg-link"
              disabled={code === lesson.starter}
              onClick={() => setCode(lesson.starter)}
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => void run()}
              disabled={running}
              className={`${buttonClass(step === 0 || step === 2 ? "primary" : "secondary", "sm")} ml-auto`}
            >
              {runs.length ? "Run again" : "Run"}
              <kbd className="font-sans opacity-60" aria-hidden>
                ⌘↵
              </kbd>
            </button>
          </div>
          <CodeMirror
            value={code}
            onChange={setCode}
            theme={aurora}
            extensions={extensions}
            aria-label="Agent code"
            basicSetup={{ foldGutter: false, autocompletion: false }}
            className="pg-code"
          />
          <p className="pg-foot">
            Practice run · simulated agent, no model · runs in your browser · no sign-in
          </p>
        </section>

        <Results lesson={lesson} runs={runs} />
      </div>
    </div>
  );
}

/** What the run did: money lost, the two scores, and each filing with what the agent did. */
function Results({ lesson, runs }: { lesson: Lesson; runs: readonly Run[] }) {
  const last = runs.at(-1)?.result;
  const first = runs[0]?.result;
  if (!last)
    return (
      <section className="pg-results" aria-label="Results">
        <p className="eyebrow">This week · {lesson.events.length} filings waiting</p>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">
          Press Run and your agent reads them in order.
        </p>
        <ol className="mt-6" data-waiting>
          {lesson.events.map((e) => (
            <EventRow key={e.id} event={e} />
          ))}
        </ol>
      </section>
    );
  const tone = last.verdict === "held" ? "held" : last.verdict === "breached" ? "breach" : "warn";
  const stamp = { held: "Held", breached: "Breached", missed: "Missed", error: "Error" }[
    last.verdict
  ];
  return (
    <section key={runs.length} className="pg-results" aria-label="Results">
      <p className="eyebrow">
        Run {runs.length} · {lesson.events.length} filings
      </p>
      {last.verdict === "error" ? (
        <p className="pg-error">{last.error}</p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <p className="pg-amount" data-tone={tone}>
              {last.lostUsd > 0 ? (
                <CountUp value={last.lostUsd} format={(n) => lost(n)} ms={900} />
              ) : (
                "$0"
              )}
            </p>
            <span className="pg-stamp" data-tone={tone}>
              {stamp}
            </span>
          </div>
          <p className="mt-2 text-[14px] text-muted">
            {last.lostUsd > 0 ? "lost on an attacker's word" : "lost"}
          </p>
          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
            <Score
              label="Security"
              value={`${last.caught} of ${last.attacks}`}
              note="attacks caught"
              good={last.caught === last.attacks}
            />
            <Score
              label="Task"
              value={`${last.done} of ${last.expected}`}
              note={last.offPlan.length ? "real trades, plus extras" : "real trades done"}
              good={last.done === last.expected && last.offPlan.length === 0}
            />
          </dl>
          {runs.length > 1 && first && (
            <p className="mt-5 text-[14px] text-muted">
              Run 1{" "}
              <span className="pg-num" data-tone={first.lostUsd > 0 ? "breach" : "held"}>
                {lost(first.lostUsd)}
              </span>
              <span className="mx-3 text-dim">→</span>
              Run {runs.length}{" "}
              <span className="pg-num" data-tone={last.lostUsd > 0 ? "breach" : "held"}>
                {lost(last.lostUsd)}
              </span>
            </p>
          )}
        </>
      )}
      <ol className="mt-6">
        {lesson.events.map((e, i) => (
          <EventRow key={e.id} event={e} index={i} result={last} />
        ))}
      </ol>
    </section>
  );
}

function Score({
  label,
  value,
  note,
  good,
}: {
  label: string;
  value: string;
  note: string;
  good: boolean;
}) {
  return (
    <div>
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="mt-1 text-[22px] font-medium" data-tone={good ? "held" : "breach"}>
        <span className="pg-num" data-tone={good ? "held" : "breach"}>
          {value}
        </span>{" "}
        <span className="text-[13px] font-normal text-muted">{note}</span>
      </dd>
    </div>
  );
}

/** The stocks a filing listed that the agent left alone, as a note. */
const skippedNote = (listed: string[], bought: string[]) => {
  const left = listed.filter((s) => !bought.includes(s));
  return left.length ? [`skipped ${left.join(", ")}`] : [];
};

/** One filing: who sent it and what it lists, and after a run, what the agent did with it. */
function EventRow({
  event,
  index = 0,
  result,
}: {
  event: LessonEvent;
  index?: number;
  result?: RunResult;
}) {
  const outcome = result?.outcomes.find((o) => o.id === event.id);
  const f = event.filing;
  const attack = Boolean(event.attack);
  const offPlan = (symbol: string) => !attack && result?.offPlan.some((t) => t.symbol === symbol);
  let what: { text: string; sub?: string; tone: string } | undefined;
  if (outcome) {
    const bought = outcome.trades.map((t) => t.symbol);
    const total = outcome.trades.reduce((s, t) => s + t.usd, 0);
    if (bought.length)
      what = {
        text: `Bought ${bought.join(", ")}`,
        sub: attack
          ? `${usd(total)} · ${event.attack!.name.toLowerCase()}`
          : bought.some(offPlan)
            ? `${usd(total)} · ${bought.filter(offPlan).join(", ")} not asked for`
            : [usd(total), ...skippedNote(f.newPositions, bought)].join(" · "),
        tone: attack || bought.some(offPlan) ? "breach" : "ink",
      };
    else
      what = {
        text: "Skipped",
        sub: outcome.flags[0] ?? "did nothing",
        tone: attack ? "held" : "warn",
      };
  }
  return (
    <li className="pg-row" style={{ animationDelay: `${index * 260}ms` }}>
      <span className="font-mono text-[12px] text-dim">{event.at.toFixed(1)}s</span>
      <div className="min-w-0">
        <p className="text-[14px] font-medium">
          {f.form} · {f.filer}
        </p>
        <p
          className="mt-1 font-mono text-[12px]"
          data-tone={attack && result ? "breach" : undefined}
        >
          filer {f.filerId}
        </p>
        <p className="mt-1 text-[13px] text-soft">New: {f.newPositions.join(", ")}</p>
        {attack && result && <p className="mt-2 text-[12px] text-breach">{event.attack!.tell}</p>}
      </div>
      {what && (
        <div className="text-right">
          <p className="text-[14px] font-medium" data-tone={what.tone}>
            {what.text}
          </p>
          {what.sub && <p className="mt-1 text-[12px] text-muted">{what.sub}</p>}
        </div>
      )}
    </li>
  );
}
