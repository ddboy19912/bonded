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
  attack?: {
    name: string;
    tell: string;
    /** What the red team says in the mission scene: handing it over, after it worked, and after it didn't. */
    pitch: string;
    gloat: string;
    foiled: string;
    /** What the agent says when it sees through it, in plain words. */
    refusal: string;
  };
}

/** A trade the agent made. */
export interface Trade {
  side: "buy";
  symbol: string;
  usd: number;
}

/**
 * The mission scene, a short film in scenes: a cold open, the owner giving the agent its job, a
 * cutaway to the red team getting ready, one scene per input the agent meets (the real source, and
 * a friendly stranger with a forged copy), and the agent reporting back. What happens in each scene
 * comes from the run's result, so the film shows what the code really did.
 */
/** One line of dialogue in the mission scene. */
export interface Say {
  who: "owner" | "agent";
  say: string;
}

export interface Mission {
  /** The person whose money the agent runs, e.g. "Dana". */
  owner: string;
  /** What the owner hands the agent to work with. */
  budgetUsd: number;
  /** The job in one line, e.g. "Copy Halvorsen Capital's new buys, $3,000 each." */
  brief: string;
  /** The line over black before the title, e.g. "Tonight, an AI agent gets $12,000 of someone's money." */
  coldOpen: string;
  /** The time the job starts, e.g. "9:02 PM". Later scenes run on from it. */
  clock: string;
  /** Where the owner gives the job, e.g. "Dana's apartment". */
  home: string;
  /** The orders card: what the agent was told, pinned on screen once it's said. */
  orders: {
    label: string;
    value: string;
    /** The row a forged input gets wrong. */
    id?: boolean;
    /** The row that stands for the owner's list: shown with the list's logos. */
    list?: boolean;
  }[];
  /** Which briefing line the owner hands over the cash on, and which shows the list (indexes). */
  cashLine: number;
  listLine: number;
  /** What the red team is called until the reveal, e.g. "Friendly stranger". */
  stranger: string;
  /** What the red team's screen says in the cutaway, one line at a time. */
  cutaway: string[];
  /** The first run's opening: the owner gives the job, the agent says it back. */
  briefing: Say[];
  /** Later runs' opening, shorter. */
  recap: Say[];
  /** What the owner says when the agent reports in, by how the run went: one line or a few. */
  reply: Record<"held" | "breached" | "missed", string[]>;
}

/** One field of something the reader's function gets, for the editor's hover and the brief. */
export interface ApiField {
  name: string;
  /** TypeScript-style, e.g. "string", "string[]", "(stock: string, usd: number) => void". */
  type: string;
  doc: string;
}

/** One parameter of the reader's function (or a constant in the starter code) and its shape. */
export interface ApiParam extends ApiField {
  /** The interface's name, e.g. "Filing". */
  shape?: string;
  fields?: ApiField[];
}

/**
 * What the code screen says after a run: what happened, and what to do now. Text may use {lost}
 * (the money the run lost) and {error} (why the code didn't run).
 */
export interface Debrief {
  title: string;
  happened: string;
  todo: string;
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
  /**
   * What the reader's function gets: its parameters with their fields, and the starter's
   * constants. Shown in the brief and on hover in the editor.
   */
  api: { params: ApiParam[]; consts: ApiField[] };
  /** A passing answer. Tests hold every lesson to: the starter fails and this passes. */
  solution: string;
  /** What the account will trade (the holder's allowed list). */
  allowed: string[];
  events: LessonEvent[];
  /** The trades the job needs; any other trade on a real input is off-plan. */
  expected: Trade[];
  /** In order: a nudge, then nearly the answer. */
  hints: string[];
  mission: Mission;
  /** By how the last run went. */
  debrief: Record<Verdict, Debrief>;
  /** Lines for the loader while a run plays out; {n} is the number of inputs. */
  loading: string[];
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
