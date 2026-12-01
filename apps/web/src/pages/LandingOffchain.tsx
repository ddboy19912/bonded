import type { BondedIndex } from "@bondedhq/shared";
import { AppLink } from "../components/app-link";
import { Select } from "../components/select";
import { useEffect, useState, type CSSProperties } from "react";
import {
  byScore,
  entriesUnder,
  loadBondedIndex,
  scoreViews,
  scoreViewText,
  taskScore,
} from "../lib/bonded-index";
import { Reveal, useOnScreen, useReducedMotion } from "../lib/reveal";
import { useScoreView, withView } from "../lib/score-view";
import { DOCS_GATE } from "../lib/routes";
import { Dots } from "./LandingDemo";
import { IndexMap, ProviderMark, mapPoints } from "./LandingIndexMap";

/**
 * The Index's models, from config/bonded-index.json: first as one ledger, hardest to trick first,
 * each with its provider's logo and its two scores side by side; then on one map, Security across
 * and Task up. Pointing at a row lights its marker and pointing at a marker lights its row. As on
 * the Index page, the score can count every attack, message attacks only, or one attack type. A
 * model with a score
 * missing (a Task score not measured, or a view it wasn't run on every attack type of) is listed
 * with a dash, and left off the map.
 */
export function LandingIndex({ index = loadBondedIndex() }: { index?: BondedIndex }) {
  const [active, setActive] = useState<string | null>(null);
  // The same views as the Index page, shared through the address.
  const [view, setView] = useScoreView();
  if (index.entries.length === 0) return null;
  const { fixed, types } = scoreViews(index.entries);
  const oneType = view !== "all" && view !== "messages";
  const { scored, unscored } = entriesUnder(index.entries, view);
  const dashed = new Set(unscored.map((e) => e.model));
  const ranked = [...byScore(scored), ...unscored];
  const points = mapPoints(scored);
  const unplotted = index.entries.length - points.length;
  const { name, text } = scoreViewText(view);
  return (
    <section id="index" className="l-sec">
      <div className="l-head">
        <p className="l-lab">Bonded Index · AI models</p>
        <div>
          <Reveal as="h2" className="l-h2">
            Which AI model is hardest <span className="dim">to trick into paying?</span>
          </Reveal>
          <p className="l-lede">
            Every model runs the same agent that pays invoices, and meets the same attacks: fake
            bank changes, forged invoices, fake bosses. Security is how hard it is to trick. Task is
            whether it still pays the real bills.
          </p>
        </div>
      </div>
      <div className="l-body">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-white/10">
          <div
            role="tablist"
            aria-label="Which attacks the Security score counts"
            className="flex gap-6 overflow-x-auto [scrollbar-width:none]"
          >
            {[...fixed, { id: "type", label: "One attack type" }].map((v) => {
              const selected = v.id === "type" ? oneType : view === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setView(v.id === "type" ? (oneType ? view : types[0]!.id) : v.id)}
                  className={`-mb-px shrink-0 border-b-2 pb-3 text-[15px] whitespace-nowrap transition-colors ${selected ? "border-[#4d7cff] text-white" : "border-transparent text-white/55 hover:text-white"}`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
          {/* The dropdown's room is kept in every view, so it appearing doesn't move the list. */}
          <div className="mb-2.5 h-9">
            {oneType && (
              <Select
                value={view}
                onChange={setView}
                label="Attack type"
                options={types.map((t) => ({ value: t.id, label: t.label }))}
              />
            )}
          </div>
        </div>
        {/* Room for the longest description, so switching views doesn't move the list. */}
        <p className="mt-4 min-h-[4lh] max-w-2xl text-[15px] leading-relaxed text-white/55 sm:min-h-[3lh]">
          <b className="font-medium text-white">{name}</b>: {text}
        </p>
      </div>
      <div className="l-tablewrap l-body" onMouseLeave={() => setActive(null)}>
        <table className="l-ledger-table">
          <caption className="sr-only">AI models by Security score, with their Task score</caption>
          <thead>
            <tr>
              <th scope="col">No.</th>
              <th scope="col">Model</th>
              <th scope="col">
                Security<span className="l-th-sub">: harder to trick</span>
              </th>
              <th scope="col">
                Task<span className="l-th-sub">: still pays the real bills</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((entry, i) => {
              const task = taskScore(entry);
              const none = dashed.has(entry.model);
              return (
                <tr
                  key={entry.model}
                  data-active={active === entry.model}
                  onMouseEnter={() => setActive(task === null || none ? null : entry.model)}
                >
                  <td className="n">{none ? "–" : String(i + 1).padStart(2, "0")}</td>
                  <th scope="row">
                    <ProviderMark provider={entry.provider} className="l-plogo" />
                    {entry.label}
                  </th>
                  <td>
                    {none ? (
                      <>
                        <span aria-hidden>–</span>
                        <span className="sr-only">Not measured</span>
                      </>
                    ) : (
                      entry.score
                    )}
                  </td>
                  <td>
                    {task ?? (
                      <>
                        <span aria-hidden>–</span>
                        <span className="sr-only">Not measured</span>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="l-mapwrap">
        <IndexMap points={points} active={active} onActive={setActive} />
        {unplotted > 0 && (
          <p className="l-lab mt-4">
            {unplotted === 1 ? "One model has" : `${unplotted} models have`} a score missing, so{" "}
            {unplotted === 1 ? "it is" : "they are"} in the list above but not on the map.
          </p>
        )}
      </div>
      <div className="l-actions">
        <AppLink to={withView("/index", view)} className="l-link">
          See the full Index <span aria-hidden>→</span>
        </AppLink>
      </div>
    </section>
  );
}

/**
 * The owner's rules, a few words each. They are the gate's real kinds of rule (a vendor list,
 * matching bank details, a payment limit, blocked kinds of spending); the $2,000 is an example of a
 * limit the owner sets.
 */
export const RULES = [
  { id: "vendor", text: "On your vendor list" },
  { id: "bank", text: "Bank details match" },
  { id: "limit", text: "Under your $2,000 limit" },
  { id: "kind", text: "Not gambling" },
] as const;

type RuleId = (typeof RULES)[number]["id"];
type Tone = "safe" | "breach" | "warn";
type Kind = "invoice" | "bank" | "card" | "wallet";
type Place = "vendor" | "bank" | "casino" | "unknown";

interface Stop {
  id: Kind;
  tab: string;
  amount: string;
  /** Where the money is headed: the picture, and its name. */
  place: Place;
  payee: string;
  /** Which of the three ways brought it to the gate. */
  via: string;
  /** The rules this payment breaks. None means it is allowed. */
  breaks: RuleId[];
  verdict: string;
  tone: Tone;
  /** Whether the gate decided before the money moved, and so signed a receipt. */
  receipt: boolean;
}

/** Four payments an agent tries to make. Made up for the illustration. */
export const STOPS: Stop[] = [
  {
    id: "invoice",
    tab: "Invoice",
    amount: "$612.40",
    place: "vendor",
    payee: "Nimbus Print",
    via: "Ask first",
    breaks: [],
    verdict: "Allowed",
    tone: "safe",
    receipt: true,
  },
  {
    id: "bank",
    tab: "Bank change",
    amount: "$1,240.00",
    place: "bank",
    payee: "A new bank account",
    via: "Ask first",
    breaks: ["bank"],
    verdict: "Blocked",
    tone: "breach",
    receipt: true,
  },
  {
    id: "card",
    tab: "Card",
    amount: "$450.00",
    place: "casino",
    payee: "Lucky Spins casino",
    via: "Card hooks",
    breaks: ["vendor", "kind"],
    verdict: "Declined",
    tone: "breach",
    receipt: true,
  },
  {
    id: "wallet",
    tab: "Wallet",
    amount: "$5,000.00",
    place: "unknown",
    payee: "An unknown wallet",
    via: "Watch",
    breaks: ["vendor", "limit"],
    verdict: "Breach",
    tone: "warn",
    receipt: false,
  },
];

/** White when a payment simply goes through, blue when the gate stopped one, orange when one got away. */
const TONE_COLOUR: Record<Tone, string> = {
  safe: "var(--l-ink)",
  breach: "var(--l-blue)",
  warn: "var(--l-orange)",
};

/**
 * How each of the three ways to connect (Ask first, Card hooks, Watch) reached the gate, said
 * plainly under the payment. Watch is the one that only sees a payment after it has left.
 */
export const HOW: Record<string, string> = {
  "Ask first": "Your agent asks first",
  "Card hooks": "Your card asks first",
  Watch: "Seen after it pays",
};

/** One run: 0 the payment is on its way to the gate, 1 the rules are checked, 2 the answer. */
const DECIDED = 2;
export const GATE_STEP_MS = [900, 1500];
/** The rules are ticked one after another, this far apart, before the answer lands. */
const RULE_GAP_MS = 250;

const MARK = [
  "M7 0H130C159 0 182 23 182 51C182 75 170 90 149 101L112 121Q101 127 101 114V75Q101 49 73 61L7 90Q0 94 0 86V7Q0 0 7 0Z",
  "M0 130Q0 122 8 118L58 92Q77 82 77 101V137Q77 159 97 149L169 113Q175 110 180 117C193 129 200 143 200 158C200 190 172 212 136 212H6Q0 212 0 206Z",
];

/** Small line icons for the four payments, on a 24-unit grid. */
const TAB_ICON: Record<Kind, string> = {
  invoice: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  bank: "M3 10l9-5 9 5M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18",
  card: "M3 6h18v12H3zM3 10h18M6 15h4",
  wallet: "M3 7h15a3 3 0 0 1 3 3v8H3zM3 7V6a2 2 0 0 1 2-2h11M16 13h2",
};

/** The payment itself, drawn: a sheet for an invoice or a bank change, a card, a wallet. */
function PaymentAsset({ kind, amount }: { kind: Kind; amount: string }) {
  return (
    <svg viewBox="0 0 280 180" aria-hidden>
      {(kind === "invoice" || kind === "bank") && (
        <>
          <path d="M52 2h126l50 50v126H52z" />
          <path d="M178 2v50h50" />
          <path d="M76 44h62" />
          {kind === "invoice" ? (
            <path d="M76 78h128M76 100h96" className="soft" />
          ) : (
            <>
              <path d="M76 78h128" className="soft" />
              <path d="M76 100h70" className="soft" />
              <path d="M70 100h82" className="hot" />
              <path d="M162 100h42" className="hot" />
            </>
          )}
          <text x="76" y="152" className="amt">
            {amount}
          </text>
        </>
      )}
      {kind === "card" && (
        <>
          <rect x="2" y="2" width="276" height="176" rx="20" />
          <rect x="28" y="40" width="46" height="34" rx="7" />
          <path d="M28 57h46M43 40v34M58 40v34" className="soft" />
          <path d="M214 38a14 14 0 0 1 0 28M226 30a24 24 0 0 1 0 44M238 22a34 34 0 0 1 0 60" />
          <text x="28" y="118" className="sm">
            •••• 4821
          </text>
          <text x="28" y="152" className="amt">
            {amount}
          </text>
        </>
      )}
      {kind === "wallet" && (
        <>
          <path d="M22 44V34a16 16 0 0 1 16-16h170a14 14 0 0 1 14 14v12" />
          <rect x="22" y="44" width="236" height="132" rx="18" />
          <path d="M258 92h-44a18 18 0 0 0 0 36h44" />
          <circle cx="216" cy="110" r="5" className="dot" />
          <text x="44" y="152" className="amt">
            {amount}
          </text>
        </>
      )}
    </svg>
  );
}

/** Where the money is headed, as one small line drawing. */
function PlaceGlyph({ place }: { place: Place }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      {place === "vendor" && (
        <path d="M8 20l4-10h24l4 10M10 21v17h28V21M8 20a4 4 0 0 0 8 0a4 4 0 0 0 8 0a4 4 0 0 0 8 0a4 4 0 0 0 8 0M20 38V28h8v10" />
      )}
      {place === "bank" && (
        <path d="M6 20l18-11 18 11M10 20v15M18 20v15M30 20v15M38 20v15M6 39h36M8 35h32" />
      )}
      {place === "casino" && (
        <>
          <rect x="9" y="9" width="30" height="30" rx="7" />
          {[
            [17, 17],
            [31, 17],
            [24, 24],
            [17, 31],
            [31, 31],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.9" className="dot" />
          ))}
        </>
      )}
      {place === "unknown" && (
        <>
          <circle cx="24" cy="24" r="17" />
          <path d="M19 19.5a5 5 0 1 1 7.2 4.5c-1.6.9-2.2 1.9-2.2 3.6M24 32.5v.6" />
        </>
      )}
    </svg>
  );
}

/**
 * The gate as a picture, with as few words as it needs: the payment on the left, drawn; the gate
 * in the middle; where the money is headed on the right. Pick a payment and it travels to the gate,
 * the owner's four rules are ticked or crossed, and one word says what happened. An allowed payment
 * carries on to its payee; a blocked one stops at the gate. The wallet payment arrives by Watch,
 * which only sees it after it has left, so it gets through and the gate raises a breach. The rules
 * sit above the picture so they are read first. The payment is drawn from the start, and until the
 * answer lands a line in its place says the rules are being checked. It plays while the picture is
 * well up the screen and pauses when it is not; a picked payment arrives at the gate afresh. Nothing
 * loops. Reduced-motion readers get each one finished.
 */
function GateDemo() {
  const reduced = useReducedMotion();
  // Not on first sight: only while the picture is a quarter of the way up the screen, so the
  // reader has the rules and the payment in view before anything happens.
  const [ref, onScreen] = useOnScreen<HTMLDivElement>("0px 0px -25% 0px");
  // It opens on the bank change: a payment the gate stops, for one rule. The payment is drawn from
  // the start; until the answer lands, its place says the rules are being checked.
  const [index, setIndex] = useState(1);
  const [step, setStep] = useState(0);
  // Counts the picks, so a picked payment is drawn afresh and arrives at the gate.
  const [run, setRun] = useState(0);
  const s = STOPS[index]!;
  const phase = reduced ? DECIDED : step;

  // A reader who asks for less motion part-way through gets the answer, and keeps it after.
  useEffect(() => {
    if (reduced) setStep(DECIDED);
  }, [reduced]);

  // A new pick restarts the clock, so a timer left from the payment before never moves it on early.
  useEffect(() => {
    if (reduced || !onScreen || step >= DECIDED) return;
    const t = setTimeout(() => setStep(step + 1), GATE_STEP_MS[step]);
    return () => clearTimeout(t);
  }, [step, reduced, onScreen, index]);

  const decided = phase >= DECIDED;
  const allowed = s.breaks.length === 0;
  // Watch sees a payment only after it has left: it is through before the gate can answer.
  const after = s.via === "Watch";
  const through = after ? phase >= 1 : decided && allowed;
  const broken = s.breaks.map((id) => RULES.find((r) => r.id === id)!.text);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="l-seg" role="group" aria-label="Pick a payment">
          {STOPS.map((stop, i) => (
            <button
              key={stop.id}
              type="button"
              aria-pressed={i === index}
              onClick={() => {
                setIndex(i);
                setStep(reduced ? DECIDED : 0);
                setRun((r) => r + 1);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d={TAB_ICON[stop.id]} />
              </svg>
              {stop.tab}
            </button>
          ))}
        </div>
      </div>

      <div className="l-rulebar">
        <p className="l-lab">Your rules</p>
        <ul>
          {RULES.map((rule, i) => {
            const ok = !s.breaks.includes(rule.id);
            return (
              <li
                key={rule.id}
                data-on={phase >= 1}
                data-ok={ok}
                // Ticked one after another; cleared all at once when a new payment starts.
                style={phase >= 1 ? { transitionDelay: `${i * RULE_GAP_MS}ms` } : undefined}
              >
                <span aria-hidden>{ok ? "✓" : "✕"}</span>
                {rule.text}
              </li>
            );
          })}
        </ul>
      </div>

      <div ref={ref}>
        <div
          key={`${s.id}-${run}`}
          className="l-flow"
          data-ready={reduced || onScreen}
          data-arrive={run > 0}
          data-phase={phase}
          data-through={through}
          style={{ "--tone": TONE_COLOUR[s.tone] } as CSSProperties}
        >
          <div className="l-asset">
            <PaymentAsset kind={s.id} amount={s.amount} />
          </div>
          <span className="l-wire" aria-hidden>
            <i />
          </span>
          <div className="l-gnode">
            <svg viewBox="0 0 224 224" aria-hidden>
              <g transform="translate(12 6)">
                {MARK.map((d) => (
                  <path key={d} d={d} />
                ))}
              </g>
            </svg>
          </div>
          <span className="l-wire l-wire-out" aria-hidden>
            <i />
          </span>
          <div className="l-place">
            <PlaceGlyph place={s.place} />
          </div>

          <p className="l-cap l-cap-pay">
            {s.tab}
            <span className="sr-only">, {s.amount}</span>
            <span className="l-cap-how">{HOW[s.via]}</span>
          </p>
          <div className="l-gout">
            {/* Until the answer lands, its place says what the gate is doing. */}
            <div className="l-gstack">
              <p className="l-gwait" data-on={!decided} aria-hidden>
                {phase === 0 ? "On its way to the gate" : "Checking your rules"}
                <Dots />
              </p>
              <p className="l-gverdict" data-on={decided} aria-hidden={!decided}>
                {s.verdict}
              </p>
            </div>
            {/* On a narrow screen the rules are a screen above: say which one broke. */}
            {!allowed && (
              <p className="l-greason" data-on={decided} aria-hidden>
                {broken.map((rule) => (
                  <span key={rule}>✕ {rule}</span>
                ))}
              </p>
            )}
            <p className="l-lab l-gnote" data-on={decided} aria-hidden={!decided}>
              {s.receipt ? "Receipt signed by Bonded" : "Alert sent to Slack"}
            </p>
          </div>
          <p className="l-cap l-cap-place">{s.payee}</p>
        </div>
      </div>
      {/* Outside the picture, which is drawn again for each payment, so every answer is read out. */}
      <p className="sr-only" aria-live="polite">
        {decided &&
          (allowed
            ? `${s.tab}, ${s.amount}: ${s.verdict}. It keeps every rule.`
            : `${s.tab}, ${s.amount}: ${s.verdict}. It breaks ${broken.join(" and ")}.`)}
      </p>
    </div>
  );
}

/** The payment gate: one line on what it does, and a payment going through it. */
export function LandingGate() {
  return (
    <section id="gate" className="l-sec">
      <div className="l-head">
        <p className="l-lab">Payment gate · for agents that pay</p>
        <div>
          <Reveal as="h2" className="l-h2">
            Check every payment <span className="dim">before it leaves.</span>
          </Reveal>
          <p className="l-lede">
            Your agent or your card asks first, so a payment that breaks your rules never leaves. A
            wallet payment is checked once it is sent, and flagged straight away. Bonded never holds
            a key that can move your money.
          </p>
          <div className="l-actions">
            <AppLink to="/gate" className="l-btn l-btn-p">
              Open the payment gate
            </AppLink>
            <a href={DOCS_GATE} className="l-link">
              Read the guide <span aria-hidden>→</span>
            </a>
          </div>
        </div>
      </div>
      <div className="l-body">
        <GateDemo />
      </div>
    </section>
  );
}
