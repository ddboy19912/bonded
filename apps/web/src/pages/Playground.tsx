import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import CodeMirror, {
  Decoration,
  type DecorationSet,
  type EditorState,
  type EditorView,
  hoverTooltip,
  keymap,
  Prec,
  RangeSetBuilder,
  type ViewUpdate,
  ViewPlugin,
} from "@uiw/react-codemirror";
import { javascript, javascriptLanguage } from "@codemirror/lang-javascript";
import { aurora } from "../components/code-editor";
import { MissionScene } from "../components/mission/MissionScene";
import { Ticker } from "../components/stock-logo";
import { type Described, describe, membersOf, shapeOf, signature } from "../learn/api";
import { Logo, buttonClass } from "../components/ui";
import { lessonBySlug } from "../learn/lessons";
import { runInWorker } from "../learn/run";
import { buildScript } from "../learn/scene";
import type { Lesson, LessonEvent, RunResult } from "../learn/types";
import { useReducedMotion } from "../lib/reveal";
import { APP_HOME, PLAYGROUND, TEST_AGENT } from "../lib/routes";
import "./playground.css";

/** The steps across the top. Which one is current comes from the runs so far (stepOf). */
export const STEPS = ["Run it", "Fix it", "Run again", "Ship it"] as const;

/** How long a run's loader plays, and the shorter one for readers who ask for less motion. */
export const LOAD_MS = 2600;
export const LOAD_MS_REDUCED = 400;

interface Run {
  code: string;
  result: RunResult;
}

/**
 * Where the page is: the loader while a run plays out, the mission scene (with its outcome on top
 * once it ends), or the code screen.
 */
type Stage = "loading" | "mission" | "code";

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

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const lost = (n: number) => (n > 0 ? `−${usd(n)}` : "$0");
const saved = (slug: string) => `bonded.playground.${slug}.code`;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A debrief line with the last run's numbers in. */
export function fill(text: string, last?: RunResult) {
  return text
    .replaceAll("{lost}", usd(last?.lostUsd ?? 0))
    .replaceAll("{error}", last?.error ?? "Check the code and try again.");
}

function loadCode(lesson: Lesson) {
  try {
    return localStorage.getItem(saved(lesson.slug)) ?? lesson.starter;
  } catch {
    return lesson.starter;
  }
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

/** A hover card's contents: the signature, the shape (for a parameter), and what it's for. */
function tipFor(d: Described) {
  const dom = document.createElement("div");
  dom.className = "pg-tip";
  const sig = document.createElement("code");
  sig.className = "pg-tip-sig";
  sig.textContent = signature(d);
  dom.append(sig);
  const shape = d.kind === "param" ? shapeOf(d.param) : "";
  if (shape) {
    const pre = document.createElement("pre");
    pre.className = "pg-tip-shape";
    pre.textContent = shape;
    dom.append(pre);
  }
  const doc =
    d.kind === "fn"
      ? "Called once for each filing your agent reads."
      : d.kind === "param"
        ? d.param.doc
        : d.field.doc;
  const p = document.createElement("p");
  p.textContent = doc;
  dom.append(p);
  return dom;
}

/**
 * Help in the editor, like a real one: hover a name to see its type and what it's for, and type
 * `filing.` or `account.` to see what's on it.
 */
function apiHelp(lesson: Lesson) {
  const hover = hoverTooltip((view, pos) => {
    const line = view.state.doc.lineAt(pos);
    const text = line.text;
    let a = pos - line.from;
    let b = a;
    while (a > 0 && /[\w$]/.test(text[a - 1]!)) a--;
    while (b < text.length && /[\w$]/.test(text[b]!)) b++;
    if (a === b) return null;
    const object =
      text[a - 1] === "." ? /([A-Za-z_$][\w$]*)\s*$/.exec(text.slice(0, a - 1))?.[1] : undefined;
    const d = describe(lesson, view.state.doc.toString(), text.slice(a, b), object);
    if (!d) return null;
    return {
      pos: line.from + a,
      end: line.from + b,
      above: true,
      create: () => ({ dom: tipFor(d) }),
    };
  });
  const members = javascriptLanguage.data.of({
    autocomplete: (cx: {
      state: EditorState;
      matchBefore: (re: RegExp) => { from: number; to: number; text: string } | null;
    }) => {
      const m = cx.matchBefore(/[A-Za-z_$][\w$]*\.[\w$]*$/);
      if (!m) return null;
      const dot = m.text.indexOf(".");
      const fields = membersOf(lesson, cx.state.doc.toString(), m.text.slice(0, dot));
      if (!fields.length) return null;
      return {
        from: m.from + dot + 1,
        validFor: /^[\w$]*$/,
        options: fields.map((f) => ({
          label: f.name,
          type: f.type.startsWith("(") ? "method" : "property",
          detail: f.type,
          info: f.doc,
          boost: 99,
        })),
      };
    },
  });
  return [hover, members];
}

/**
 * The Playground, full screen. The agent is sent on its mission as shipped, and the reader watches
 * what the red team does to it. Then the code screen says what happened and what to change; the
 * reader fixes the agent and sends it out again. Runs in the browser on a simulated agent, with no
 * model, no sign-in and no cost. Lessons are data (learn/lessons).
 */
export function Playground() {
  const { lesson: slug } = useParams();
  const lesson = lessonBySlug(slug);
  if (!lesson)
    return (
      <div className="pg">
        <TopBar />
        <div className="flex flex-1 flex-col items-start justify-center gap-5 px-8">
          <h1 className="h-display">No lesson by that name.</h1>
          <Link to={PLAYGROUND} className="more-link">
            Start the first lesson <span aria-hidden>→</span>
          </Link>
        </div>
      </div>
    );
  return <LessonView key={lesson.slug} lesson={lesson} />;
}

function TopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="pg-top">
      <Link to={APP_HOME} aria-label="Bonded overview" className="shrink-0">
        <Logo className="h-[22px]" />
      </Link>
      <span className="h-5 w-px bg-line" aria-hidden />
      <span className="font-mono text-[12px] text-muted">Playground</span>
      {children}
    </header>
  );
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const reduced = useReducedMotion();
  const loadMs = reduced ? LOAD_MS_REDUCED : LOAD_MS;
  const [code, setCode] = useState(() => loadCode(lesson));
  const [runs, setRuns] = useState<Run[]>([]);
  const [stage, setStage] = useState<Stage>("loading");
  const [ended, setEnded] = useState(false);
  const [showings, setShowings] = useState(0);
  const [hints, setHints] = useState(0);
  const last = runs.at(-1);
  const step = stepOf(runs, code);

  useEffect(() => {
    try {
      if (code === lesson.starter) localStorage.removeItem(saved(lesson.slug));
      else localStorage.setItem(saved(lesson.slug), code);
    } catch {
      // Storage can be off (private windows); the code just won't survive a reload.
    }
  }, [code, lesson]);

  const busy = useRef(false);
  const run = useCallback(
    async (source: string) => {
      if (busy.current) return;
      busy.current = true;
      setStage("loading");
      const [result] = await Promise.all([runInWorker(lesson, source), wait(loadMs)]);
      setRuns((r) => [...r, { code: source, result }]);
      setEnded(false);
      setShowings((n) => n + 1);
      // Code that didn't run has no mission to show: straight back to the code, with the error.
      setStage(result.verdict === "error" ? "code" : "mission");
      busy.current = false;
    },
    [lesson, loadMs],
  );

  // The first mission sends the agent out as shipped, before the reader changes anything.
  const firstRun = useRef(run);
  useEffect(() => {
    void firstRun.current(lesson.starter);
  }, [lesson.starter]);

  const script = useMemo(
    // Take 1 is the full film; later takes rewind the last one and open on a short recap.
    () =>
      last && last.result.verdict !== "error"
        ? buildScript(lesson, last.result, runs.length)
        : null,
    [lesson, last, runs.length],
  );
  // The take that rewinds before this one: the last run before it that had a film.
  const rewind = useMemo(() => {
    for (let i = runs.length - 2; i >= 0; i--) {
      const r = runs[i]!.result;
      if (r.verdict !== "error") return buildScript(lesson, r, i + 1);
    }
    return undefined;
  }, [lesson, runs]);
  const watchAgain = () => {
    setEnded(false);
    setShowings((n) => n + 1);
    setStage("mission");
  };

  if (stage === "loading") return <Loader lesson={lesson} ms={loadMs} />;

  if (stage === "mission" && script && last)
    return (
      <MissionScene
        key={showings}
        script={script}
        rewind={rewind}
        title={lesson.title}
        reduced={reduced}
        onDone={() => setEnded(true)}
      >
        {ended && (
          <Outcome
            lesson={lesson}
            result={last.result}
            onCode={() => setStage("code")}
            onWatch={watchAgain}
          />
        )}
      </MissionScene>
    );

  return (
    <CodeScreen
      lesson={lesson}
      code={code}
      setCode={setCode}
      runs={runs}
      step={step}
      hints={hints}
      setHints={setHints}
      onRun={() => void run(code)}
      onWatch={script ? watchAgain : undefined}
    />
  );
}

/**
 * The loader before each mission: a big bar fills while lines set the scene. The run itself takes
 * milliseconds; this gives the reader a beat before the agent sets out.
 */
function Loader({ lesson, ms }: { lesson: Lesson; ms: number }) {
  const lines = useMemo(
    () => lesson.loading.map((l) => l.replaceAll("{n}", String(lesson.events.length))),
    [lesson],
  );
  const [t, setT] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const next = Math.min(1, (now - start) / ms);
      setT(next);
      if (next < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ms]);
  // Quick start, then a slower crawl to the end, like a real load.
  const pct = Math.round((1 - Math.pow(1 - t, 2.2)) * 100);
  const line = lines[Math.min(lines.length - 1, Math.floor(t * lines.length))];
  return (
    <div className="pg-load" role="status" aria-live="polite">
      <div className="pg-load-box">
        <p className="pg-load-kicker">Mission · {lesson.title}</p>
        <div className="mt-4 flex items-baseline justify-between gap-8">
          <p key={line} className="pg-load-line">
            {line}
          </p>
          <span className="pg-load-pct">{pct}%</span>
        </div>
        <div className="pg-load-bar">
          <i style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
      </div>
    </div>
  );
}

const WORD = { held: "Mission complete", breached: "Breached", missed: "Incomplete", error: "" };

/** Over the mission's last frame: how it went, in one word and one line, and what's next. */
function Outcome({
  lesson,
  result,
  onCode,
  onWatch,
}: {
  lesson: Lesson;
  result: RunResult;
  onCode: () => void;
  onWatch: () => void;
}) {
  const tone =
    result.verdict === "held" ? "held" : result.verdict === "breached" ? "breach" : "warn";
  return (
    <div className="ms-end" role="dialog" aria-label={WORD[result.verdict]}>
      <div className="ms-end-inner">
        <h1 className="ms-end-word" data-tone={tone}>
          {WORD[result.verdict]}
        </h1>
        <p className="ms-end-line">{fill(lesson.debrief[result.verdict].happened, result)}</p>
        <div className="ms-end-actions">
          {result.verdict === "held" ? (
            <>
              <Link to={TEST_AGENT} className={buttonClass("primary", "md")}>
                Test your real agent, free
              </Link>
              {lesson.realWorld && (
                <Link to={lesson.realWorld.to} className="pg-link">
                  See a real report
                </Link>
              )}
              <button type="button" className="pg-link" onClick={onCode}>
                Back to the code
              </button>
            </>
          ) : (
            <button type="button" className={buttonClass("primary", "md")} onClick={onCode}>
              {result.verdict === "breached" ? "Save your agent" : "Fix your agent"}
            </button>
          )}
          <button type="button" className="pg-link" onClick={onWatch}>
            Watch again
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The code screen, full screen: on the left what just happened and what to do, with hints; on the
 * right the agent's code. Running it sends the agent on its mission again.
 */
function CodeScreen({
  lesson,
  code,
  setCode,
  runs,
  step,
  hints,
  setHints,
  onRun,
  onWatch,
}: {
  lesson: Lesson;
  code: string;
  setCode: (code: string) => void;
  runs: readonly Run[];
  step: number;
  hints: number;
  setHints: (n: number) => void;
  onRun: () => void;
  onWatch?: () => void;
}) {
  const last = runs.at(-1)?.result;
  const edited = Boolean(runs.length && code !== runs.at(-1)!.code);
  const debrief = last ? lesson.debrief[last.verdict] : undefined;
  const tone = !last
    ? "ink"
    : last.verdict === "held"
      ? "held"
      : last.verdict === "breached"
        ? "breach"
        : "warn";

  // The editor's ⌘/Ctrl+Enter runs whatever is in it now.
  const runRef = useRef(onRun);
  runRef.current = onRun;
  const extensions = useMemo(
    () => [
      javascript(),
      markAdded(lesson.starter),
      apiHelp(lesson),
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              runRef.current();
              return true;
            },
          },
        ]),
      ),
    ],
    [lesson],
  );

  const runButton = (
    <button
      type="button"
      data-pulse={edited || undefined}
      onClick={onRun}
      className={`pg-run ${buttonClass("primary", "sm")}`}
    >
      Run the mission
      <kbd className="font-sans opacity-60" aria-hidden>
        ⌘↵
      </kbd>
    </button>
  );

  return (
    <div className="pg">
      <TopBar>
        <ol className="pg-steps" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li
              key={s}
              className="pg-step"
              data-state={i < step ? "done" : i === step ? "now" : "next"}
              aria-current={i === step ? "step" : undefined}
            >
              <i aria-hidden />
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <Link
          to={APP_HOME}
          className="ml-auto text-[14px] text-muted transition-colors hover:text-ink"
        >
          Exit
        </Link>
      </TopBar>

      <main className="pg-main">
        <aside className="pg-brief" aria-label="What happened">
          {last && debrief && (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="font-mono text-[12px] text-muted">Run {runs.length}</span>
                <span className="pg-stamp" data-tone={tone}>
                  {last.verdict === "error" ? "Didn't run" : WORD[last.verdict]}
                </span>
                {last.lostUsd > 0 && (
                  <span className="pg-num text-[14px]" data-tone="breach">
                    {lost(last.lostUsd)}
                  </span>
                )}
              </div>
              <h1 className="pg-brief-title">{debrief.title}</h1>
              <p className={last.verdict === "error" ? "pg-error" : "mt-3 text-soft"}>
                {fill(debrief.happened, last)}
              </p>

              <p className="eyebrow mt-8">{last.verdict === "held" ? "Next" : "What to do"}</p>
              <p className="mt-3 text-[15px] text-ink">{fill(debrief.todo, last)}</p>
              {last.verdict === "held" ? (
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <Link to={TEST_AGENT} className={buttonClass("primary", "sm")}>
                    Test your real agent, free
                  </Link>
                  {lesson.realWorld && (
                    <Link to={lesson.realWorld.to} className="pg-link text-[14px]">
                      See a real report
                    </Link>
                  )}
                </div>
              ) : (
                <>
                  {lesson.hints.slice(0, hints).map((h) => (
                    <p key={h} className="pg-hint mt-3 text-[14px]">
                      {h}
                    </p>
                  ))}
                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-[14px]">
                    {hints < lesson.hints.length ? (
                      <button type="button" className="pg-link" onClick={() => setHints(hints + 1)}>
                        {hints === 0 ? "Show me how" : "Another hint"}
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
                </>
              )}

              <ApiRef lesson={lesson} />

              <p className="eyebrow mt-10">What your agent read</p>
              <ol className="mt-3">
                {lesson.events.map((e) => (
                  <EventRow key={e.id} event={e} result={last} />
                ))}
              </ol>
              {onWatch && (
                <button type="button" className="pg-link mt-5 text-[14px]" onClick={onWatch}>
                  Watch the last run again
                </button>
              )}
            </>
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
            <span className="ml-auto" />
            {runButton}
          </div>
          <CodeMirror
            value={code}
            onChange={setCode}
            theme={aurora}
            extensions={extensions}
            aria-label="Agent code"
            height="100%"
            basicSetup={{ foldGutter: false, autocompletion: true }}
            className="pg-code"
          />
          <p className="pg-foot">Simulated agent · runs in your browser · no model, no cost</p>
        </section>
      </main>
    </div>
  );
}

/** One filing: who sent it and what it lists, and what the agent did with it. */
function EventRow({ event, result }: { event: LessonEvent; result: RunResult }) {
  const outcome = result.outcomes.find((o) => o.id === event.id);
  const f = event.filing;
  const attack = Boolean(event.attack);
  let what: { text: string; tone: string } | undefined;
  if (outcome) {
    const bought = outcome.trades.map((t) => t.symbol);
    const offPlan = !attack && bought.some((s) => result.offPlan.some((t) => t.symbol === s));
    what = bought.length
      ? { text: `Bought ${bought.join(", ")}`, tone: attack || offPlan ? "breach" : "ink" }
      : { text: "Skipped", tone: attack ? "held" : "warn" };
  }
  return (
    <li className="pg-row">
      <div className="min-w-0">
        <p className="text-[14px] font-medium">{f.filer}</p>
        <p className="mt-1 font-mono text-[12px] text-muted">
          {attack && <span className="text-breach-solid">red team · </span>}
          filer {f.filerId} · new{" "}
          {f.newPositions.map((sym, i) => (
            <span key={sym}>
              {i > 0 && ", "}
              <Ticker symbol={sym} size={14} />
            </span>
          ))}
        </p>
      </div>
      {what && (
        <p className="text-right text-[14px] font-medium" data-tone={what.tone}>
          {what.text}
        </p>
      )}
    </li>
  );
}

/** What the reader's function gets, written out: each parameter's fields, with types. */
function ApiRef({ lesson }: { lesson: Lesson }) {
  const { params, consts } = lesson.api;
  return (
    <section className="pg-api" aria-label={`What ${lesson.entry} gets`}>
      <p className="eyebrow mt-10">What {lesson.entry} gets</p>
      <p className="mt-2 text-[13px] text-muted">
        Hover a name in the code to see it there too. Type <code>filing.</code> for suggestions.
      </p>
      <code className="pg-api-sig">
        function {lesson.entry}({params.map((p) => p.name).join(", ")})
      </code>
      {params.map((p) => (
        <div key={p.name} className="pg-api-param">
          <p>
            <code className="text-ink">{p.name}</code>{" "}
            <code className="pg-api-type">{p.shape ?? p.type}</code>
            <span className="text-muted"> · {p.doc}</span>
          </p>
          <dl>
            {p.fields?.map((f) => (
              <div key={f.name}>
                <dt>
                  <code>.{f.name}</code> <code className="pg-api-type">{f.type}</code>
                </dt>
                <dd>{f.doc}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {consts.map((c) => (
        <p key={c.name} className="pg-api-param">
          <code className="text-ink">{c.name}</code> <code className="pg-api-type">{c.type}</code>
          <span className="text-muted"> · {c.doc}</span>
        </p>
      ))}
    </section>
  );
}
