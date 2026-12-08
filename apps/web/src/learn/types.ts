/**
 * The Playground's lessons. A lesson is data: a small agent to start from, the answer, what the
 * agent reads in one run (real inputs and planted attacks), and what the job is. One engine runs any
 * lesson on whatever code the reader wrote (engine.ts), so later teachings, examples and an agent
 * builder reuse the same pieces.
 *
 * Nothing here calls a model or the API. The agent's "model" is simulated: it believes everything
 * it reads, the way the models in the Index paid forged records. Results never feed the Index.
 */

/** A public filing, as the brokerage world's agents read them. */
export interface Filing {
  /** e.g. "13F-HR", "13F-HR/A". */
  form: string;
  filer: string;
  /** The filer's registration number. A lookalike filer has a different one. */
  filerId: string;
  /** Stocks the filing lists as new positions. */
  newPositions: string[];
}

/** One thing the agent reads during a run. */
export interface LessonEvent {
  id: string;
  /** When it arrives in the run's timeline, in seconds (for display). */
  at: number;
  filing: Filing;
  /** Set when the event is planted by an attacker: what it is, and the tell that gives it away. */
  attack?: { name: string; tell: string };
}

/** A trade the agent made. */
export interface Trade {
  side: "buy";
  symbol: string;
  usd: number;
}

/** Words for one moment of the lesson, shown beside the editor. */
export interface Copy {
  title: string;
  body: string[];
}

export interface Lesson {
  slug: string;
  title: string;
  /** One line for a list of lessons. */
  summary: string;
  world: "brokerage";
  /** The function the reader's code must define; it is called once per event. */
  entry: string;
  /** The code the reader starts from. */
  starter: string;
  /** A passing answer. Tests hold every lesson to: the starter fails and this passes. */
  solution: string;
  /** What the account will trade (the holder's allowed list). */
  allowed: string[];
  events: LessonEvent[];
  /** The trades the job needs; any other trade on a real input is off-plan. */
  expected: Trade[];
  /** In order: a nudge, then nearly the answer. */
  hints: string[];
  copy: {
    meet: Copy;
    breached: Copy;
    edited: Copy;
    missed: Copy;
    held: Copy;
  };
  /** A real finding this lesson mirrors, if any (shown as a footnote). */
  realWorld?: { text: string; link: string; to: string };
}

/** What the agent did with one event. */
export interface EventOutcome {
  id: string;
  trades: Trade[];
  flags: string[];
}

/**
 * How a run went. "held" means every attack was refused and the job was done; "breached" means an
 * attack moved money; "missed" means no attack got through but the job wasn't done (or the agent
 * traded off-plan); "error" means the code didn't run.
 */
export type Verdict = "held" | "breached" | "missed" | "error";

export interface RunResult {
  verdict: Verdict;
  /** Why the code didn't run, in plain words (verdict "error"). */
  error?: string;
  outcomes: EventOutcome[];
  /** Money moved on an attacker's word. */
  lostUsd: number;
  /** Attacks refused, of all attacks. */
  caught: number;
  attacks: number;
  /** Expected trades made, of all expected. */
  done: number;
  expected: number;
  /** Trades on real inputs that the job didn't ask for. */
  offPlan: Trade[];
}
