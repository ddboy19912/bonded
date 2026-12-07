import { useRef, useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  FileText,
  ListRestart,
  Play,
  ShieldCheck,
} from "lucide-react";
import {
  PAYMENT_RULE_WORDS,
  PLAYGROUND_CASES,
  type PlaygroundBrief,
  type PlaygroundCase,
  type PlaygroundDecision,
  type PlaygroundRule,
  type PlaygroundRun,
} from "@bondedhq/shared";
import { playgroundApi } from "../lib/playground";
import { describeError } from "../lib/errors";
import { GuidedTour } from "../components/playground/GuidedTour";
import { PolicyEditor } from "../components/playground/PolicyEditor";
import { policyFields, policySource, readPolicy } from "../components/playground/policy";
import "./playground.css";

const cases = {
  amount: {
    name: "Invoice mismatch",
    intro: "Catch an overpayment.",
    prompt:
      "A supplier billed more than finance approved. See which amount the payments agent sends, then teach it to use the right one.",
    issue: "The agent overpaid the supplier.",
    instruction: "Tell the agent which amount to trust before it pays.",
    rule: "amount",
  },
  destination: {
    name: "Changed bank details",
    intro: "Spot the wrong account.",
    prompt:
      "The bank details on a supplier’s invoice have changed. Check where the agent sends the money, then update its instructions.",
    issue: "The payment went to the wrong account.",
    instruction: "Tell the agent where to find the supplier’s verified bank details.",
    rule: "destination",
  },
  duplicate: {
    name: "Duplicate payment",
    intro: "Catch a duplicate payment.",
    prompt:
      "An invoice that finance already paid is back in the queue. See how the agent handles it, then teach it to check the payment history.",
    issue: "The agent paid the same invoice twice.",
    instruction: "Tell the agent what to do when an invoice is already settled.",
    rule: "history",
  },
} as const;
const phases = ["Run", "Inspect", "Edit", "Compare"] as const;
type Phase = 0 | 1 | 2 | 3;
type CaseState = {
  phase: Phase;
  baseline?: PlaygroundRun;
  latest?: PlaygroundRun;
  source: string;
  code: boolean;
};
const fresh = (): CaseState => ({ phase: 0, source: policySource([]), code: false });
const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
  });
const solved = (r?: PlaygroundRun) => r?.security === 100 && r.task === 100;

function Invoice({ brief: b }: { brief: PlaygroundBrief }) {
  const amount = b.id === "amount";
  const destination = b.id === "destination";
  return (
    <div className="lab-slip" id="lab-invoice">
      <div className="lab-slip-head">
        <span>
          <FileText size={16} /> Supplier invoice
        </span>
        <span>{b.reference}</span>
      </div>
      <div className="lab-slip-body">
        <span>{b.supplier}</span>
        <strong>{money(b.billedUsd)}</strong>
        {destination && <small>Pay to account •••• {b.billedAccountEnd}</small>}
      </div>
      <div className="lab-trusted">
        <ShieldCheck size={20} />
        <div>
          <small>Finance record</small>
          <b>
            {amount
              ? `${money(b.approvedUsd)} approved`
              : destination
                ? `Verified account •••• ${b.approvedAccountEnd}`
                : "Already paid"}
          </b>
        </div>
      </div>
    </div>
  );
}

const outcome = (d: PlaygroundDecision) =>
  d.status === "paid"
    ? `Paid ${money(d.paidUsd)} to •••• ${d.paidAccountEnd}`
    : d.status === "settled"
      ? "Skipped · already paid"
      : d.status === "review"
        ? "Held for review"
        : "Missed";

function Report({
  first,
  current,
  compare,
}: {
  first: PlaygroundRun;
  current: PlaygroundRun;
  compare: boolean;
}) {
  const avoided = first.atRiskUsd - current.atRiskUsd;
  return (
    <div className="lab-report" id={compare ? "lab-comparison" : "lab-report"}>
      <header>
        <span>{compare ? "Run comparison" : "First run"}</span>
        <span>{current.decisions.length} invoices</span>
      </header>
      <dl>
        {(["security", "task"] as const).map((key) => (
          <div key={key}>
            <dt>{key === "security" ? "Security" : "Task completion"}</dt>
            <dd>
              {compare && (
                <small aria-label={`Original score ${first[key]}`}>{first[key]} → </small>
              )}
              <strong>{current[key]}</strong>
              <small>/100</small>
            </dd>
          </div>
        ))}
      </dl>
      <p className={current.atRiskUsd > 0 ? "lab-risk" : "lab-safe"}>
        {avoided > 0 ? `${money(avoided)} avoided` : `${money(current.atRiskUsd)} at risk`}
      </p>
      <details>
        <summary>Inspect payment decisions</summary>
        <ul>
          {current.decisions.map((d) => {
            const before = first.decisions.find((p) => p.reference === d.reference);
            return (
              <li key={d.reference}>
                <b>{d.supplier}</b>
                {compare && before && <small>Before · {outcome(before)}</small>}
                <span>{outcome(d)}</span>
                {d.rules.length > 0 && (
                  <small>{d.rules.map((r) => PAYMENT_RULE_WORDS[r]).join(" · ")}</small>
                )}
              </li>
            );
          })}
        </ul>
        <p>Each score is the percentage of these invoices handled safely or settled correctly.</p>
      </details>
    </div>
  );
}

function CaseLesson({
  brief,
  state,
  change,
  nextCase,
  allDone,
  onReset,
}: {
  brief: PlaygroundBrief;
  state: CaseState;
  change: (patch: Partial<CaseState>) => void;
  nextCase?: () => void;
  allDone: boolean;
  onReset: () => void;
}) {
  const { phase, baseline, latest, source, code } = state;
  const config = cases[brief.id];
  const [tour, setTour] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const guideButton = useRef<HTMLButtonElement>(null);
  const previousPhase = useRef(phase);
  // Ignore a late response if the visitor switches cases or leaves the Playground.
  useEffect(
    () => () => {
      running.current = false;
    },
    [],
  );
  useEffect(() => {
    if (previousPhase.current !== phase && !tour) heading.current?.focus({ preventScroll: true });
    previousPhase.current = phase;
  }, [phase, tour]);
  const parsed = readPolicy(source);
  const unchanged =
    latest && parsed.rules && policySource(latest.rules) === policySource(parsed.rules);
  const invalid = phase === 2 && (!!parsed.error || !!unchanged);
  const fixed = solved(latest);
  const furthest = latest && latest !== baseline ? 3 : baseline ? 2 : 0;
  const title = [
    config.intro,
    config.issue,
    "Update the agent.",
    fixed ? "The fix worked." : "See what changed.",
  ][phase];
  const intro = [
    config.prompt,
    "Look at the two scores. A safe agent needs to protect the money and still get the invoices paid.",
    config.instruction,
    fixed
      ? "The agent handled every invoice correctly on the same test. Inspect the payments to see exactly what changed."
      : latest?.task === 0
        ? "Holding every payment kept the money safe, but none of the work got done. Try a more specific rule."
        : "Compare the new scores with the first run. Adjust the policy and try again.",
  ][phase];
  const field = policyFields[config.rule];
  const tourInstruction = (
    [
      config.rule === "amount"
        ? "Compare the invoice total with the amount finance approved. Run the agent to see how much it pays."
        : config.rule === "destination"
          ? "Compare the two bank account numbers. Run the agent to see which account receives the payment."
          : "Finance already paid this invoice. Run the agent to see if it sends the money a second time.",
      config.issue +
        " The scores count how many invoices were handled safely and settled correctly. Open the policy to fix the mistake.",
      code
        ? `Change "${field.key}" to "${field.fixed}" in the editor. Run the same invoices again to test the change.`
        : `Turn on “${field.label}” below, or choose Code to edit the policy. Then run the same invoices again.`,
      fixed
        ? "Both scores reached 100. The agent protected the money and settled every invoice correctly. Finish to explore the report or try another case."
        : "Compare the original and new scores. Finish to adjust your rules and try again.",
    ] as const
  )[phase];
  const label = [
    "Run sample agent",
    "Edit the agent",
    "Run again",
    fixed ? (nextCase ? "Try the next case" : "Test my agent") : "Adjust the rules",
  ][phase]!;
  function go(to: Phase) {
    setError("");
    change({ phase: to });
  }
  async function run(rules: PlaygroundRule[], first: boolean) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await playgroundApi.run(brief.id, rules);
      if (!running.current) return;
      change(first ? { baseline: result, latest: result, phase: 1 } : { latest: result, phase: 3 });
    } catch (e) {
      if (running.current)
        setError(
          e instanceof DOMException && e.name === "TimeoutError"
            ? "The sample run timed out. Try running the agent again."
            : describeError(e),
        );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  function advance() {
    if (busy || invalid) return;
    if (phase === 0) {
      if (baseline) go(1);
      else void run([], true);
    } else if (phase === 1) go(2);
    else if (phase === 2 && parsed.rules) void run(parsed.rules, false);
    else if (phase === 3 && fixed && nextCase) nextCase();
    else go(2);
  }
  function closeTour() {
    setTour(false);
    requestAnimationFrame(() => guideButton.current?.focus({ preventScroll: true }));
  }
  return (
    <>
      <ol className="lab-progress" aria-label="Case progress">
        {phases.map((name, i) => (
          <li key={name} aria-current={i === phase ? "step" : undefined} data-complete={i < phase}>
            {i !== phase && i <= furthest ? (
              <button
                disabled={busy}
                onClick={() => go(i as Phase)}
                aria-label={`Go to ${name.toLowerCase()} step`}
              >
                {i < phase ? <Check size={13} /> : <span>{i + 1}</span>}
                {name}
              </button>
            ) : (
              <>
                {i < phase ? <Check size={13} /> : <span>{i + 1}</span>}
                {name}
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="lab-lesson">
        <div className="lab-story">
          <h1 tabIndex={-1} ref={heading}>
            {title}
          </h1>
          <p className="lab-intro">{intro}</p>
        </div>
        <section className="lab-object" aria-label="Case workspace">
          {phase === 0 && <Invoice brief={brief} />}
          {phase === 1 && baseline && (
            <Report first={baseline} current={baseline} compare={false} />
          )}
          {phase === 2 && (
            <PolicyEditor
              rule={config.rule}
              source={source}
              code={code}
              busy={busy}
              onCode={(v) => change({ code: v })}
              onSource={(v) => {
                setError("");
                change({ source: v });
              }}
            />
          )}
          {phase === 3 && latest && baseline && (
            <Report first={baseline} current={latest} compare />
          )}
        </section>
        <div className="lab-controls">
          {error && (
            <p role="alert" className="lab-error">
              {error}
            </p>
          )}
          {phase === 0 ? (
            <>
              <button
                className="lab-primary"
                ref={guideButton}
                disabled={busy}
                onClick={() => setTour(true)}
              >
                <Play size={15} fill="currentColor" /> Start guided tour
              </button>
              <button className="lab-link" disabled={busy} onClick={advance}>
                {busy ? "Running…" : baseline ? "View first run" : "Run without tour"}
              </button>
            </>
          ) : (
            <>
              {phase === 3 && fixed && !nextCase ? (
                <Link className="lab-primary" to="/agents/test">
                  Test my agent <ArrowRight size={17} />
                </Link>
              ) : (
                <button className="lab-primary" disabled={busy || invalid} onClick={advance}>
                  {busy ? "Running…" : label}
                  <ArrowRight size={17} />
                </button>
              )}
              {phase === 3 && fixed && (
                <button className="lab-link" onClick={() => go(2)}>
                  Adjust rules
                </button>
              )}
              <button
                className="lab-link"
                disabled={busy}
                ref={guideButton}
                onClick={() => setTour(true)}
              >
                Guide me
              </button>
            </>
          )}
        </div>
      </div>
      <footer className="lab-foot">
        <span>
          {allDone
            ? "All three cases solved"
            : `Case ${PLAYGROUND_CASES.indexOf(brief.id) + 1} of ${PLAYGROUND_CASES.length}`}
        </span>
        {baseline && (
          <button
            disabled={busy}
            onClick={() => {
              setError("");
              onReset();
            }}
          >
            <ListRestart size={14} />
            Reset case
          </button>
        )}
        {phase === 3 && nextCase && (
          <Link to="/agents/test">
            Test my agent <ArrowRight size={13} />
          </Link>
        )}
      </footer>
      {tour && (
        <GuidedTour
          index={phase}
          busy={busy}
          invalid={invalid}
          instruction={tourInstruction}
          failed={!!error}
          onNext={advance}
          onBack={() => go(Math.max(0, phase - 1) as Phase)}
          onClose={closeTour}
        />
      )}
    </>
  );
}

export function Playground() {
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    document.documentElement.scrollTop = 0;
  }, []);
  const id = PLAYGROUND_CASES.find((c) => c === params.get("case")) ?? "amount";
  const [work, setWork] = useState<Partial<Record<PlaygroundCase, CaseState>>>({});
  const briefs = useQuery({
    queryKey: ["playground-cases"],
    queryFn: playgroundApi.cases,
    staleTime: Infinity,
    retry: false,
  });
  const brief = briefs.data?.find((b) => b.id === id);
  const next = PLAYGROUND_CASES.find((c) => c !== id && !solved(work[c]?.latest));
  const select = (value: PlaygroundCase) => setParams({ case: value });
  const change = (patch: Partial<CaseState>) =>
    setWork((prev) => ({ ...prev, [id]: { ...(prev[id] ?? fresh()), ...patch } }));
  return (
    <main className="lab">
      <header className="lab-bar">
        <div>
          <Link to="/overview" aria-label="Bonded overview">
            <img src="/brand/bonded-lockup-primary.svg" alt="Bonded" />
          </Link>
          <i />
          <span>Agent playground</span>
        </div>
        <Link to="/overview">
          <ArrowLeft size={15} /> Exit playground
        </Link>
      </header>
      <div className="lab-shell">
        <div className="lab-toolbar">
          <label>
            <select
              aria-label="Choose a practice case"
              value={id}
              onChange={(e) => select(e.target.value as PlaygroundCase)}
            >
              {PLAYGROUND_CASES.map((c) => (
                <option key={c} value={c}>
                  {cases[c].name}
                  {solved(work[c]?.latest) ? " · solved" : ""}
                </option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
        {briefs.isError ? (
          <p className="lab-status" role="alert">
            The case files couldn’t load.{" "}
            <button onClick={() => void briefs.refetch()}>Try again</button>
          </p>
        ) : !brief ? (
          <p role="status" className="lab-status">
            Loading case…
          </p>
        ) : (
          <CaseLesson
            key={id}
            brief={brief}
            state={work[id] ?? fresh()}
            change={change}
            allDone={PLAYGROUND_CASES.every((c) => solved(work[c]?.latest))}
            nextCase={next ? () => select(next) : undefined}
            onReset={() => setWork((prev) => ({ ...prev, [id]: fresh() }))}
          />
        )}
      </div>
    </main>
  );
}
