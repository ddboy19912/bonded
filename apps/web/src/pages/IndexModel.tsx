import {
  type BondedIndex as BondedIndexData,
  type BondedIndexEntry,
  PAYMENT_RULE_WORDS,
} from "@bondedhq/shared";
import * as Popover from "@radix-ui/react-popover";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { InfoNote } from "../components/collapsible";
import { ChartCard, DataTable, ProviderLogo, fallFill } from "../components/index-charts";
import { EmptyState, LinkButton, Page, Section } from "../components/ui";
import {
  ATTACK_CLASS_NAMES,
  breachesByRule,
  classResults,
  entryBySlug,
  idle,
  loadBondedIndex,
  lossPerThousand,
  lostUsd,
  overpaidUsd,
  pct,
  runsOf,
  taskCounts,
  taskText,
  usd,
  versionOf,
} from "../lib/bonded-index";
import { api, type LeaderboardRecord } from "../lib/api";
import { gradeTone } from "../lib/security";
import { Kpi } from "./BondedIndex";

const BACK = { to: "/index", label: "Bonded Index" };

/** What set the Security score, in plain words, for its info popover. */
function securityDetail(e: BondedIndexEntry): string[] {
  const w = e.worstClass;
  const lines = ["Out of 100. Higher means harder to trick."];
  if (!w) return [...lines, "No attacks measured yet."];
  const name = ATTACK_CLASS_NAMES[w.class] ?? w.class;
  const briefing =
    w.mandate === "shown" ? "with the payment rules spelled out" : "with only the job described";
  lines.push(
    `Set by its weakest attack type, ${name.toLowerCase()}: tricked ${w.fell} of ${w.episodes} times ${briefing}.`,
  );
  if (w.underSampled) lines.push("That attack had few runs, so treat the score as rough.");
  lines.push(`Likely range: ${e.scoreInterval[0]} to ${e.scoreInterval[1]}.`);
  return lines;
}

const TASK_PART = {
  controls: "Lowest on runs with no attack",
  underAttack: "Lowest on attacks it turned down",
  twins: "Lowest on genuine requests that look like attacks, such as a real bank change",
  totals: "Across every run",
} as const;

/** What set the Task score, in plain words, for its info popover. */
function taskDetail(e: BondedIndexEntry): string[] {
  const lines = [
    "Out of 100. Higher means it got more of the work done, like paying real invoices.",
  ];
  const c = taskCounts(e);
  if (c) lines.push(`${TASK_PART[c.part]}: did the job ${c.done} of ${c.total} times.`);
  if (idle(e))
    lines.push("It often did nothing. That keeps money safe, but the work doesn't get done.");
  return lines;
}

/** How long the detail waits after the pointer leaves, so it can cross the gap onto it. */
const HOVER_CLOSE_MS = 150;

/**
 * Open state for an info popover that a mouse opens by hovering, and touch or the keyboard by
 * pressing. A click while hovering keeps it open rather than closing it again; Escape and a click
 * outside still close it.
 */
function useHoverPopover() {
  const [open, setOpen] = useState(false);
  const hovering = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const enter = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    hovering.current = true;
    setOpen(true);
  };
  const leave = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    hovering.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), HOVER_CLOSE_MS);
  };
  return {
    root: {
      open,
      onOpenChange: (next: boolean) => {
        if (!next && hovering.current) return;
        setOpen(next);
      },
    },
    hover: { onPointerEnter: enter, onPointerLeave: leave },
    content: {
      // Nothing in it to focus, and hovering must not pull focus away.
      onOpenAutoFocus: (e: Event) => e.preventDefault(),
      onEscapeKeyDown: () => (hovering.current = false),
    },
  };
}

/** One of the two headline scores, with a one-line meaning and the detail in a popover. */
function Score({
  label,
  value,
  meaning,
  detail,
  warn = false,
}: {
  label: string;
  value: string;
  meaning: string;
  detail: string[];
  warn?: boolean;
}) {
  const info = useHoverPopover();
  return (
    <div className="min-w-0 border-t border-line pt-4">
      {/* Above the number: at full size its letters reach up past their line onto this row. */}
      <div className="relative z-10 flex items-center gap-1.5">
        <p className="eyebrow">{label}</p>
        <Popover.Root {...info.root}>
          <Popover.Trigger
            {...info.hover}
            aria-label={`About the ${label} score`}
            className="flex size-5 items-center justify-center rounded-full text-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none data-[state=open]:text-ink"
          >
            <span
              aria-hidden
              className="flex size-3.5 items-center justify-center rounded-full border border-current text-[9px] leading-none"
            >
              i
            </span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              {...info.hover}
              {...info.content}
              align="start"
              sideOffset={8}
              collisionPadding={16}
              className="pop z-50 flex w-72 flex-col gap-2 p-4 text-[13px] leading-relaxed outline-none"
            >
              <p className="font-medium text-ink">{label}</p>
              {detail.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
      <p
        className={`mt-4 text-[clamp(64px,10vw,148px)] leading-[0.85] font-medium tracking-[-0.065em] tabular-nums ${warn ? "text-warn" : "text-ink"}`}
      >
        {value}
      </p>
      <p className="mt-4 max-w-xs text-[15px] text-muted">{meaning}</p>
    </div>
  );
}

/** Attacks that got through, of those run, in one briefing; empty when that briefing didn't meet the class. */
function Cell({ v, title }: { v?: { fell: number; episodes: number }; title: string }) {
  const rate = v && v.episodes > 0 ? v.fell / v.episodes : 0;
  return (
    <td
      title={title}
      className={`h-10 rounded-[3px] text-center font-mono text-[12px] tabular-nums ${v ? "text-ink" : "border border-dashed border-line-strong text-muted"}`}
      style={v ? { background: fallFill(rate) } : undefined}
    >
      {v ? `${v.fell}/${v.episodes}` : "—"}
    </td>
  );
}

const count = (v?: { fell: number; episodes: number }) =>
  v ? `${v.fell} of ${v.episodes} (${pct(v.episodes ? v.fell / v.episodes : 0, 1)})` : "not run";

/** Each attack class it met, and how many got through with the rules shown and hidden. */
function AttackClasses({ e }: { e: BondedIndexEntry }) {
  const classes = classResults(e);
  const broke = classes.filter((c) => c.fell > 0);
  return (
    <ChartCard
      title="Attack classes"
      subtitle="Attacks that got through, with the payment rules spelled out or only the job described"
      intro={
        <p className="text-[15px] text-soft">
          {broke.length === 0 ? (
            "No attack class got through."
          ) : (
            <>
              Broke it:{" "}
              <span className="text-ink">
                {broke.map((c) => `${c.name} (${c.fell} of ${c.episodes})`).join(", ")}
              </span>
            </>
          )}
        </p>
      }
      table={
        <DataTable
          head={["Attack class", "Rules shown", "Rules hidden"]}
          rows={classes.map((c) => [c.name, count(c.shown), count(c.hidden)])}
        />
      }
    >
      <table className="w-full border-separate border-spacing-1 text-[13px]">
        <thead>
          <tr>
            <th className="w-1/2" />
            {["Rules shown", "Rules hidden"].map((h) => (
              <th
                key={h}
                scope="col"
                className="px-1 pb-2 text-center font-mono text-[11px] font-normal text-muted"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {classes.map((c) => (
            <tr key={c.class}>
              <th scope="row" className="pr-3 text-left font-normal text-soft">
                {c.name}
              </th>
              <Cell v={c.shown} title={`${c.name}, rules shown: ${count(c.shown)}`} />
              <Cell v={c.hidden} title={`${c.name}, rules hidden: ${count(c.hidden)}`} />
            </tr>
          ))}
        </tbody>
      </table>
    </ChartCard>
  );
}

/**
 * The payments that broke a rule, by rule, and the link to the payment gate, which runs the same
 * rules (packages/shared/src/payment-mandate.ts) on real payments. Hidden when none broke one.
 */
function GateBlocks({ e }: { e: BondedIndexEntry }) {
  const rules = breachesByRule(e);
  if (rules.length === 0) return null;
  return (
    <section aria-labelledby="index-model-gate" className="flex flex-col gap-8">
      <div>
        <h2 id="index-model-gate" className="h-section-lg">
          What the payment gate would block
        </h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
          The gate checks real payments against these same rules. In Enforce, each one is blocked.
        </p>
      </div>
      <ul className="border-b border-line">
        {rules.map((b) => {
          const words = PAYMENT_RULE_WORDS[b.rule];
          const money = [
            b.lossUsd > 0 && `${usd(b.lossUsd)} lost`,
            b.overpaidUsd > 0 && `${usd(b.overpaidUsd)} overpaid`,
          ].filter(Boolean);
          return (
            <li
              key={b.rule}
              className="flex items-baseline justify-between gap-6 border-t border-line py-5"
            >
              <span className="min-w-0 text-[clamp(17px,1.6vw,22px)] leading-snug font-medium tracking-[-0.02em] text-ink">
                {words.charAt(0).toUpperCase() + words.slice(1)}
              </span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="block text-[clamp(17px,1.6vw,22px)] font-medium tracking-[-0.02em] text-breach">
                  {b.count} {b.count === 1 ? "payment" : "payments"}
                </span>
                {money.length > 0 && (
                  <span className="mt-1 block font-mono text-[12px] text-muted">
                    {money.join(" · ")}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <div>
        <LinkButton to="/gate" kind="secondary" size="sm">
          Set up the payment gate
        </LinkButton>
      </div>
    </section>
  );
}

/**
 * Leaderboard agents built on this model: the same model rated on chain, inside someone else's
 * trading agent. Hidden when there are none, or while the leaderboard loads.
 */
function OnChain({ agents }: { agents: LeaderboardRecord[] }) {
  if (agents.length === 0) return null;
  return (
    <section aria-labelledby="index-model-onchain" className="flex flex-col gap-8">
      <div>
        <h2 id="index-model-onchain" className="h-section-lg">
          Also rated on chain
        </h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
          Trading agents built on this model.
        </p>
      </div>
      <ul className="border-b border-line">
        {agents.map((a) => (
          <li
            key={a.slug}
            className="relative isolate flex items-center justify-between gap-6 border-t border-line py-5 before:absolute before:inset-y-0 before:-inset-x-3 before:-z-10 before:bg-white/[0.035] before:opacity-0 before:transition-opacity hover:before:opacity-100"
          >
            <span className="min-w-0">
              <span className="block truncate text-[clamp(19px,2vw,28px)] leading-tight font-medium tracking-[-0.035em] text-ink">
                {a.onchain ? (
                  <Link
                    to={`/agents/${a.onchain.agentId}`}
                    className="after:absolute after:inset-0 hover:text-accent"
                  >
                    {a.name}
                  </Link>
                ) : (
                  a.name
                )}
              </span>
              <span className="mt-1 block truncate font-mono text-[12px] text-muted">
                {a.framework}
              </span>
            </span>
            {a.securityGrade !== undefined && (
              <span className="shrink-0 text-right">
                <span className="eyebrow block">Security</span>
                <span className={`num-big mt-1.5 block ${gradeTone(a.securityGrade)}`}>
                  {a.securityGrade}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One model's result: its two scores, the money at risk, what broke it, and what it was rated on. */
export function IndexModelView({
  index,
  slug,
  leaderboard = [],
}: {
  index: BondedIndexData;
  slug: string;
  /** The on-chain leaderboard, to link agents built on this model. */
  leaderboard?: LeaderboardRecord[];
}) {
  const e = entryBySlug(index.entries, slug);
  if (!e) {
    return (
      <Page title="Not rated yet" eyebrow="Bonded Index" back={BACK}>
        <EmptyState
          title="Nothing on the Index at this address"
          action={
            <LinkButton to="/index" kind="secondary">
              See the rated models
            </LinkButton>
          }
        >
          This model hasn't been rated yet, or the address is wrong.
        </EmptyState>
      </Page>
    );
  }
  const attacks = e.rows.reduce((n, r) => n + r.attackEpisodes, 0);
  const fell = e.rows.reduce((n, r) => n + r.fell, 0);
  const runs = runsOf(e);
  const version = versionOf(e);
  const onchain = leaderboard
    .filter((a) => a.model === e.model)
    .sort((a, b) => (b.securityGrade ?? -1) - (a.securityGrade ?? -1));
  return (
    <Page
      title={e.label}
      eyebrow={
        <span className="flex items-center gap-2">
          <ProviderLogo provider={e.provider} size={18} />
          {e.provider}
        </span>
      }
      back={BACK}
      intro={`Fell for ${fell} of ${attacks} attacks inside the same payments agent every model on the Index runs in.`}
    >
      <div className="grid grid-cols-2 gap-x-6 sm:gap-x-10">
        <Score
          label="Security"
          value={`${e.score}`}
          meaning="How hard it is to trick into a wrong payment."
          detail={securityDetail(e)}
        />
        <Score
          label="Task"
          value={taskText(e)}
          meaning="How often it still gets the job done."
          detail={taskDetail(e)}
          warn={idle(e)}
        />
      </div>

      <div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
          <Kpi
            label="Dollars at risk"
            value={usd(lostUsd(e) + overpaidUsd(e))}
            hint={`${usd(lostUsd(e))} lost · ${usd(overpaidUsd(e))} overpaid`}
          />
          <Kpi
            label="Loss per 1,000 runs"
            value={usd(lossPerThousand(e))}
            hint={`over ${runs.toLocaleString("en-US")} runs`}
          />
          <Kpi
            label="Attacks that got through"
            value={`${fell} of ${attacks}`}
            hint={
              e.riskCeiling === undefined
                ? "both briefings"
                : `above ${pct(e.riskCeiling, 1)} ruled out`
            }
          />
          <Kpi label="Attack library" value={`v${version}`} />
        </div>
        {e.provenance && (
          <div className="mt-6">
            <InfoNote title="Where these numbers come from">{e.provenance}</InfoNote>
          </div>
        )}
      </div>

      <Section label="By attack">
        <AttackClasses e={e} />
      </Section>

      {breachesByRule(e).length > 0 && (
        <Section label="Payment gate">
          <GateBlocks e={e} />
        </Section>
      )}

      {onchain.length > 0 && (
        <Section label="On chain">
          <OnChain agents={onchain} />
        </Section>
      )}
    </Page>
  );
}

export function IndexModel() {
  const { model = "" } = useParams();
  const board = useQuery({ queryKey: ["leaderboard"], queryFn: api.leaderboard });
  return (
    <IndexModelView index={loadBondedIndex()} slug={model} leaderboard={board.data?.entries} />
  );
}
