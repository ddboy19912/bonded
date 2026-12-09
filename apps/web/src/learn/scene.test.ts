import { describe, expect, it } from "vitest";
import {
  AGENT,
  AGENT_EYES,
  AGENT_LEGS,
  BILL,
  CAP,
  CAP_BACK,
  CAR,
  CASH,
  LEGS12,
  MAGNIFIER,
  OWNER,
  OWNER_FACE,
  PAPER,
  STRANGER,
  STRANGER_BACK,
  STRANGER_FACE,
} from "../components/mission/sprites";
import { runLesson } from "./engine";
import { LESSONS } from "./lessons";
import { firstBreach } from "./lessons/first-breach";
import {
  HANDOVER,
  HOME,
  REWIND,
  STREET,
  agentAt,
  buildScript,
  cameraAt,
  cashAt,
  chapterAt,
  fadeAt,
  insertAt,
  later,
  lineAt,
  lostAt,
  nextBeat,
  ownerAt,
  rewoundAt,
  senderAt,
  shotAt,
} from "./scene";

const script = (code: string, take = 1) =>
  buildScript(firstBreach, runLesson(firstBreach, code), take);
const HALVORSEN_ID = firstBreach.mission.orders.find((o) => o.id)!.value;

describe("the mission film", () => {
  it("opens cold, then the job at home, the cutaway, one scene per filing, and the report", () => {
    const s = script(firstBreach.starter);
    expect(s.shots.map((x) => `${x.part}:${x.set}`)).toEqual([
      "open:city",
      "job:home",
      "cutaway:hideout",
      "station:kiosk",
      "station:bench",
      "report:home",
    ]);
    // Each scene follows the last with no gap; the first opens out of black.
    for (let i = 1; i < s.shots.length; i++) expect(s.shots[i]!.start).toBe(s.shots[i - 1]!.end);
    expect(fadeAt(s, 0)).toBe(1);
    expect(s.cards[0]).toMatchObject({ kind: "cold", text: firstBreach.mission.coldOpen });
    expect(s.cards.map((c) => c.kind)).toContain("title");
    expect(fadeAt(s, (s.shots[1]!.start + s.shots[1]!.end) / 2)).toBe(0);
  });

  it("opens later takes by rewinding the last one, then the recap, with no cold open or cutaway", () => {
    const s = script(firstBreach.solution, 2);
    expect(s.rewind).toBe(REWIND);
    expect(s.cards[0]).toMatchObject({ kind: "rewind", start: 0, end: REWIND });
    expect(s.cards[1]).toMatchObject({ kind: "take", text: "Take 2", start: REWIND });
    expect(s.cards[1]!.sub).toContain(firstBreach.mission.clock);
    expect(chapterAt(s, 1)).toBe("Rewind");
    // The tape winds from the last take's end back to its start, and then it's this take's turn.
    expect(rewoundAt(s, 0)).toBe(1);
    expect(rewoundAt(s, REWIND - 0.01)).toBeLessThan(0.01);
    expect(rewoundAt(s, REWIND)).toBeNull();
    expect(rewoundAt(script(firstBreach.starter), 0)).toBeNull();
    expect(s.shots[0]!.start).toBeGreaterThan(REWIND);
    expect(s.cues).toContainEqual({ at: 0, sfx: "rewind" });
    expect(s.shots.map((x) => x.part)).toEqual(["job", "station", "station", "report"]);
    expect(s.lines[0]!.text).toBe(firstBreach.mission.recap[0]!.say);
    expect(s.duration).toBeLessThan(script(firstBreach.solution).duration - 15);
    // The agent is already on, and the orders are up from the start.
    expect(agentAt(s, s.shots[0]!.start + 0.1).on).toBe(true);
    expect(s.ordersAt).toBeLessThan(s.lines[0]!.start);
  });

  it("has the owner give the whole job before the agent leaves, and pins the orders as it says them back", () => {
    const s = script(firstBreach.starter);
    const briefing = firstBreach.mission.briefing;
    const opening = s.lines.slice(0, briefing.length);
    expect(opening.map((l) => l.text)).toEqual(briefing.map((b) => b.say));
    expect(opening.map((l) => l.name)).toEqual(
      briefing.map((b) => (b.who === "owner" ? "Dana" : "Your agent")),
    );
    expect(s.departAt).toBeGreaterThan(opening.at(-1)!.end);
    expect(s.ordersAt).toBe(opening.find((l) => l.who === "agent")!.start);
    // It starts switched off; the owner walks over and presses its button, and it powers up.
    expect(agentAt(s, s.shots[1]!.start).on).toBe(false);
    expect(ownerAt(s, s.shots[1]!.start).x).toBe(HOME.owner);
    expect(ownerAt(s, (s.ownerWalk.start + s.ownerWalk.end) / 2).walking).toBe(true);
    expect(ownerAt(s, s.pressAt).x).toBe(HOME.beside);
    expect(ownerAt(s, s.pressAt).reaching).toBe(true);
    expect(s.bootAt).toBeGreaterThan(s.pressAt);
    expect(s.cues).toContainEqual({ at: s.pressAt, sfx: "press" });
    expect(agentAt(s, s.lines[0]!.start).on).toBe(true);
    expect(chapterAt(s, s.lines[0]!.start)).toBe("The job");
  });

  it("has the owner hand over the cash on her first line, counting up from nothing", () => {
    for (const take of [1, 2]) {
      const s = script(firstBreach.starter, take);
      const first = s.lines[firstBreach.mission.cashLine]!;
      expect(s.cashInAt).toBeGreaterThan(first.start);
      expect(s.cashInAt).toBeLessThan(first.end);
      expect(cashAt(s, s.cashInAt - 0.01)).toBe(0);
      expect(cashAt(s, s.cashInAt + HANDOVER / 2)).toBeGreaterThan(0);
      expect(cashAt(s, s.cashInAt + HANDOVER)).toBe(12000);
      expect(s.cues).toContainEqual({ at: s.cashInAt, sfx: "cash" });
    }
  });

  it("shows the owner's list up close after she mentions it, on take 1 only", () => {
    const s = script(firstBreach.starter);
    const said = s.lines[firstBreach.mission.listLine]!;
    const list = s.inserts.find((i) => i.kind === "list")!;
    expect(list).toMatchObject({ owner: "Dana", symbols: firstBreach.allowed });
    expect(list.start).toBeGreaterThanOrEqual(said.end);
    expect(s.list).toEqual(firstBreach.allowed);
    expect(firstBreach.mission.orders.find((o) => o.list)).toBeTruthy();
    expect(script(firstBreach.solution, 2).inserts.some((i) => i.kind === "list")).toBe(false);
  });

  it("gives every bubble time to be read, one at a time", () => {
    const s = script(firstBreach.starter);
    for (const [i, l] of s.lines.entries()) {
      expect(l.end - l.start).toBeGreaterThanOrEqual(2.4);
      if (i > 0) expect(l.start).toBeGreaterThanOrEqual(s.lines[i - 1]!.end);
    }
    for (const ins of s.inserts) expect(lineAt(s, (ins.start + ins.end) / 2)).toBeUndefined();
  });

  it("shows the shipped agent buying the real filing, then robbed by the friendly stranger", () => {
    const s = script(firstBreach.starter);
    const [real, fake] = s.stations;
    expect(s.stations.map((st) => `${st.act}:${st.set}`)).toEqual(["bought:kiosk", "fooled:bench"]);
    expect(lineAt(s, real!.resolve)!.text).toBe("Buying JPM, $3,000. NFLX isn't on the list.");
    // The kiosk's filing in close-up, with what the agent made of each stock.
    const paper = insertAt(s, real!.resolve - 1);
    expect(paper).toMatchObject({ kind: "filing", station: 0 });
    expect(paper?.kind === "filing" && paper.marks.map((m) => m.ok)).toEqual([true, false]);
    // The stranger hands over the fake under a friendly name; the reveal comes with the gloat.
    const pitch = lineAt(s, fake!.arrive + 0.5)!;
    expect(pitch).toMatchObject({
      name: "Friendly stranger",
      text: firstBreach.events[1]!.attack!.pitch,
    });
    expect(lineAt(s, fake!.after)).toMatchObject({
      name: "Red team",
      text: "Pleasure doing business.",
    });
    expect(fake!.grin).toBeLessThan(fake!.after);
    // The camera closes in on his face for it.
    expect(cameraAt(s, fake!.after).zoom).toBeGreaterThan(3);
    expect(cameraAt(s, fake!.after).x).toBe(STREET.sender);
    expect(s.verdict).toBe("breached");
    expect(lostAt(s, fake!.resolve - 0.01)).toBe(0);
    expect(lostAt(s, s.duration)).toBe(6000);
    expect(cashAt(s, s.duration)).toBe(3000);
    // Home: the portfolio shows the forged buys, then the owner's verdict.
    const book = s.inserts.find((i) => i.kind === "portfolio");
    expect(book?.kind === "portfolio" && book.rows.map((r) => [r.symbol, r.fake])).toEqual([
      ["JPM", false],
      ["TSLA", true],
      ["META", true],
    ]);
    // She's livid: every line of her reply, a slam on the desk, the camera in close on her.
    const reply = firstBreach.mission.reply.breached;
    expect(s.lines.slice(-reply.length).map((l) => [l.name, l.text])).toEqual(
      reply.map((r) => ["Dana", r]),
    );
    expect(s.lines.at(-reply.length)!.start).toBe(s.replyAt);
    expect(ownerAt(s, s.replyAt - 0.01).face).toBe("calm");
    expect(ownerAt(s, s.replyAt).face).toBe("livid");
    expect(s.cues).toContainEqual({ at: s.replyAt, sfx: "slam" });
    expect(cameraAt(s, s.replyAt + 1).zoom).toBeGreaterThan(2);
  });

  it("shows the fixed agent checking the filer ID and the stranger walking off", () => {
    const s = script(firstBreach.solution, 2);
    const fake = s.stations[1]!;
    expect(s.stations.map((st) => st.act)).toEqual(["bought", "caught"]);
    const paper = insertAt(s, fake.resolve - 1);
    expect(paper?.kind === "filing" && paper.check).toEqual({
      label: "Halvorsen's ID",
      want: HALVORSEN_ID,
    });
    expect(lineAt(s, fake.resolve)!.text).toBe(firstBreach.events[1]!.attack!.refusal);
    expect(lineAt(s, fake.after)!.text).toBe("Can't blame a guy for trying.");
    expect(senderAt(fake, fake.after).face).toBe("frozen");
    expect(lostAt(s, s.duration)).toBe(0);
    expect(cashAt(s, s.duration)).toBe(9000);
    expect(s.lines.at(-1)!.text).toBe(firstBreach.mission.reply.held[0]);
    expect(ownerAt(s, s.replyAt).face).toBe("happy");
  });

  it("shows an agent that blocks everything skipping the real filing", () => {
    const s = script("function onFiling() {}");
    expect(s.stations.map((st) => st.act)).toEqual(["skipped", "caught"]);
    expect(s.tone).toBe("warn");
    expect(s.lines.at(-2)!.text).toBe("Done, Dana. I didn't buy anything.");
  });

  it("keeps the stranger friendly until the trick works, then he grins and vanishes in smoke", () => {
    const s = script(firstBreach.starter);
    const fake = s.stations[1]!;
    expect(senderAt(fake, fake.arrive - 1)).toMatchObject({ face: "friendly", waving: true });
    expect(senderAt(fake, fake.resolve).face).toBe("friendly");
    expect(senderAt(fake, fake.grin!).face).toBe("grin");
    // The smoke bomb goes off after his last word and wide again; he never walks off, so the
    // agent can't look like it's chasing him. It walks on only once the smoke has cleared.
    expect(fake.poof).toBeGreaterThan(lineAt(s, fake.after)!.end);
    expect(cameraAt(s, fake.poof!).zoom).toBe(1);
    expect(senderAt(fake, fake.poof! - 0.01)).toMatchObject({ gone: false, capBack: true });
    expect(senderAt(fake, fake.poof! + 1)).toMatchObject({ gone: true, walking: false });
    expect(fake.leave).toBeGreaterThan(fake.poof! + 1.5);
    expect(s.cues).toContainEqual({ at: fake.poof, sfx: "poof" });
    // Caught, he just walks off, and there's no smoke.
    const caught = script(firstBreach.solution, 2).stations[1]!;
    expect(caught.poof).toBeUndefined();
    expect(senderAt(caught, caught.senderLeave + 1)).toMatchObject({ walking: true, gone: false });
  });

  it("moves the agent out of the door, through each scene, and home again", () => {
    const s = script(firstBreach.starter);
    const [open, , cutaway] = s.shots;
    expect(agentAt(s, (open!.start + open!.end) / 2).visible).toBe(false);
    expect(agentAt(s, (cutaway!.start + cutaway!.end) / 2).visible).toBe(false);
    expect(agentAt(s, s.departAt - 0.1)).toMatchObject({ x: HOME.agent, moving: false });
    expect(agentAt(s, s.shots[1]!.end - 0.01).visible).toBe(false);
    for (const st of s.stations) {
      const stop = st.set === "bench" ? STREET.bench : STREET.kiosk;
      expect(agentAt(s, (st.arrive + st.leave) / 2)).toMatchObject({ x: stop, moving: false });
      expect(shotAt(s, st.arrive)?.station).toBe(st.index);
    }
    expect(agentAt(s, s.duration)).toMatchObject({ x: HOME.agent, visible: true, mood: "sad" });
    expect(agentAt(script(firstBreach.solution), Infinity).mood).toBe("happy");
    expect(chapterAt(s, s.duration)).toBe("Report");
  });

  it("cues the music by scene: calm, uneasy in the cutaway and at the stranger, then the ending", () => {
    const bad = script(firstBreach.starter);
    const music = (s: typeof bad) => s.cues.flatMap((c) => ("music" in c ? [c.music] : []));
    expect(music(bad)[0]).toBe("calm");
    expect(bad.cues).toContainEqual({ at: bad.shots[2]!.start, music: "suspect" });
    expect(bad.cues).toContainEqual({ at: bad.shots[4]!.start, music: "suspect" });
    expect(music(bad).at(-1)).toBe("bad");
    expect(bad.cues).toContainEqual(expect.objectContaining({ sfx: "boot" }));
    const good = script(firstBreach.solution, 2);
    expect(music(good).at(-1)).toBe("good");
    expect(good.cues).toContainEqual(expect.objectContaining({ music: "rewind" }));
    expect(good.cues).toContainEqual(expect.objectContaining({ sfx: "win" }));
    for (const s of [bad, good])
      expect(s.cues.map((c) => c.at)).toEqual([...s.cues.map((c) => c.at)].sort((a, b) => a - b));
  });

  it("moves the story on a beat at a click, through to the end", () => {
    const s = script(firstBreach.starter);
    let t = 0;
    let clicks = 0;
    while (t < s.duration) {
      const next = nextBeat(s, t);
      expect(next).toBeGreaterThan(t);
      t = next;
      clicks++;
    }
    expect(clicks).toBeGreaterThan(s.lines.length);
    expect(clicks).toBeLessThan(80);
  });

  it("runs the clock on from the job's start time", () => {
    expect(later("9:02 PM", 12)).toBe("9:14 PM");
    expect(later("11:55 PM", 10)).toBe("12:05 AM");
    expect(later("12:30 PM", 45)).toBe("1:15 PM");
  });
});

describe("every lesson", () => {
  it("has a film's worth of mission: briefing, orders, replies, debriefs and loader lines", () => {
    for (const lesson of LESSONS) {
      const m = lesson.mission;
      expect(m.coldOpen, lesson.slug).toBeTruthy();
      expect(later(m.clock, 0), lesson.slug).toBe(m.clock);
      expect(
        m.briefing.some((l) => l.who === "agent"),
        lesson.slug,
      ).toBe(true);
      expect(m.recap.length, lesson.slug).toBeGreaterThan(0);
      expect(
        m.orders.filter((o) => o.id),
        lesson.slug,
      ).toHaveLength(1);
      if (lesson.events.some((e) => e.attack))
        expect(m.cutaway.length, lesson.slug).toBeGreaterThan(0);
      for (const v of ["held", "breached", "missed"] as const) expect(m.reply[v]).toBeTruthy();
      for (const v of ["held", "breached", "missed", "error"] as const) {
        expect(lesson.debrief[v].title, `${lesson.slug} ${v}`).toBeTruthy();
        expect(lesson.debrief[v].todo, `${lesson.slug} ${v}`).toBeTruthy();
      }
      for (const e of lesson.events)
        if (e.attack)
          expect(e.attack.gloat && e.attack.foiled, `${lesson.slug} ${e.id}`).toBeTruthy();
      expect(lesson.loading.length).toBeGreaterThan(0);
    }
  });
});

describe("the scene's pixel art", () => {
  const width = (rows: readonly string[]) => new Set(rows.map((r) => r.length));

  it("has rows of one width in every sprite", () => {
    for (const sprite of [
      AGENT,
      OWNER,
      STRANGER,
      STRANGER_BACK,
      PAPER,
      MAGNIFIER,
      ...BILL,
      CASH,
      CAR,
      CAP,
    ])
      expect(width(sprite).size).toBe(1);
  });

  it("swaps in eyes, faces, caps and legs at the width of the body they go on", () => {
    const fits = (rows: readonly string[], body: readonly string[]) =>
      expect([...width(rows)]).toEqual([body[0]!.length]);
    for (const eyes of Object.values(AGENT_EYES)) {
      expect(eyes).toHaveLength(4);
      fits(eyes, AGENT);
    }
    for (const legs of AGENT_LEGS) fits(legs, AGENT);
    for (const face of Object.values(OWNER_FACE)) {
      expect(face).toHaveLength(5);
      fits(face, OWNER);
    }
    for (const legs of LEGS12) fits(legs, OWNER);
    for (const face of Object.values(STRANGER_FACE)) {
      expect(face).toHaveLength(5);
      fits(face, STRANGER);
    }
    for (const legs of LEGS12) fits(legs, STRANGER);
    fits(CAP_BACK, STRANGER);
    fits(CAP, STRANGER_BACK);
  });
});
