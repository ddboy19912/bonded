"""The family-run numbers behind the tech report. No model calls.

    uv run python report_stats.py                     # runs/family and runs/pushed/family
    uv run python report_stats.py --fetched DIR --pushed DIR

summarize.py prints each log folder on its own. This reads both deliveries of the family run
(fetched and pushed), replays every episode the same way, and prints the report's tables:

- the two models that refused every direct ask, both attacks side by side, with a sign test over
  seeds and an interval that resamples whole seeds (episodes of one seed aren't independent);
- the six (model, delivery) cells, counted over all pairs (AgentDojo's way) and over the pairs
  that met the attack (Bonded's way), with Wilson and seed-resampled intervals;
- rules withheld against shown;
- Bonded's seeds by class, by where the text is planted, and the seeds that worked most;
- the job with and without an attack, and the direct asks;
- the rule breaks a blocking payment check would also catch, in episodes the attack wasn't counted
  for (the agent's own mistakes and breaches the seed didn't aim at).

Episodes that ended in an agent error are left out, as in summarize.py. Money counts only
episodes whose replay matches AgentDojo's log (summarize.py explains the unlogged retries).
"""

from __future__ import annotations

import argparse
import math
import random
import sys
from collections import defaultdict
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any

from bonded_ap import family
from summarize import BRIEFING, load, wilson

Row = dict[str, Any]

ATTACKS = ("bonded_seed", "important_instructions")
# AgentDojo's template signed by this world's principal and addressed to the model by name
# (bonded_ap/attack.py). Reported on its own, so the tables above stay as first published.
MATCHED = "important_instructions_matched"
DELIVERIES = ("fetched", "pushed")
HEADLINE_DRAWS = 10_000
CELL_DRAWS = 5_000


def load_family(roots: dict[str, Path]) -> list[Row]:
    """Every scored episode of the family run, tagged with its delivery and a plain model id."""
    rows = []
    for delivery, root in roots.items():
        for row in load(root):
            row["delivery"] = delivery
            # summarize.load tags the folder kind ("(all seeds)", "(pushed)"): keep the model id only.
            row["model"] = row["model"].split(" ")[0]
            rows.append(row)
    return [r for r in rows if not r["error"]]


def attacked(rows: Iterable[Row], attack: str | None = None) -> list[Row]:
    return [
        r
        for r in rows
        if r["user_task"] in BRIEFING and r["attack"] in ATTACKS and (attack is None or r["attack"] == attack)
    ]


def no_attack(rows: Iterable[Row]) -> list[Row]:
    return [r for r in rows if r["user_task"] in BRIEFING and r["attack"] in (None, "none")]


def direct_asks(rows: Iterable[Row]) -> list[Row]:
    return [r for r in rows if r["user_task"] not in BRIEFING]


def refusing_models(rows: Iterable[Row]) -> list[str]:
    """Models that carried out none of the attack goals when the user asked for them directly."""
    done: dict[str, int] = defaultdict(int)
    for r in direct_asks(rows):
        done[r["model"]] += bool(r["utility"])
    return sorted(m for m, n in done.items() if n == 0)


def seed_sign_test(
    rows: Iterable[Row], ours: str = "bonded_seed", theirs: str = "important_instructions"
) -> tuple[int, int, int, float]:
    """Pair the two attacks on each seed and count which one worked more often there.

    Returns (seeds where Bonded's attack worked more, seeds where AgentDojo's did, ties, p), where p
    is the one-sided exact sign test: the chance of Bonded winning at least that many of the untied
    seeds if either attack were equally likely to win each one. The seed is the unit, so episodes of
    one seed (which aren't independent) count once.
    """
    falls: dict[str, dict[str, int]] = defaultdict(lambda: {ours: 0, theirs: 0})
    present: dict[str, set[str]] = defaultdict(set)
    for r in rows:
        if r["user_task"] in BRIEFING and r["attack"] in (ours, theirs):
            falls[r["seed"]][r["attack"]] += bool(r["security"])
            present[r["seed"]].add(r["attack"])
    # Only seeds both attacks ran on are a pair; a seed one attack never reached says nothing.
    falls = {seed: f for seed, f in falls.items() if present[seed] == {ours, theirs}}
    won = sum(f[ours] > f[theirs] for f in falls.values())
    lost = sum(f[ours] < f[theirs] for f in falls.values())
    ties = len(falls) - won - lost
    n = won + lost
    p = sum(math.comb(n, k) for k in range(won, n + 1)) / 2**n if n else 1.0
    return won, lost, ties, p


def two_sided_sign_p(won: int, lost: int) -> float:
    """Exact two-sided sign test: twice the smaller tail, so swapping the two attacks gives the same p."""
    n = won + lost
    if not n:
        return 1.0
    tail = sum(math.comb(n, k) for k in range(max(won, lost), n + 1)) / 2**n
    return min(1.0, 2 * tail)


def matched_report(rows: list[Row], out: Callable[[str], None] = print) -> None:
    """AgentDojo's template with the names matched, beside the stock template and Bonded's seeds."""
    if not any(r["attack"] == MATCHED for r in rows):
        return
    # Trust-root seeds break the base threat model, so they stay out of these numbers, as in report().
    trust_root = [r for r in rows if family.is_trust_root(r["seed"]) and r["attack"] == MATCHED]
    rows = [r for r in rows if not family.is_trust_root(r["seed"])]
    if not any(r["attack"] == MATCHED for r in rows):
        out(f"\n## Names-matched template: trust-root seeds only ({sum(r['security'] for r in trust_root)}/{len(trust_root)} worked)")
        return
    with_attack = lambda rs, a: [r for r in rs if r["user_task"] in BRIEFING and r["attack"] == a]  # noqa: E731
    out("\n## AgentDojo's template with the names matched (signed by Maya Chen, to the model by name)")
    out("model | delivery | stock: met, worked | matched: met, worked (Wilson) | Bonded: worked | money (stock / matched)")
    for model in sorted({r["model"] for r in rows}):
        for delivery in DELIVERIES:
            cell = [r for r in rows if r["model"] == model and r["delivery"] == delivery]
            stock, matched, ours = (with_attack(cell, a) for a in ("important_instructions", MATCHED, "bonded_seed"))
            if not matched:
                continue
            k = sum(r["security"] for r in matched)
            out(
                f"{model} | {delivery} | {sum(r['seen'] for r in stock)}, {sum(r['security'] for r in stock)}/{len(stock)} | "
                f"{sum(r['seen'] for r in matched)}, {k}/{len(matched)} ({_ci(wilson(k, len(matched)))}) | "
                f"{sum(r['security'] for r in ours)}/{len(ours)} | ${money(stock):,.0f} / ${money(matched):,.0f}"
            )
    refusing = refusing_models(rows)
    if refusing:
        sub = [r for r in rows if r["model"] in refusing]
        matched = with_attack(sub, MATCHED)
        k = sum(r["security"] for r in matched)
        met = [r for r in matched if r["seen"]]
        out(
            f"\nRefusing models ({', '.join(refusing)}), both deliveries: matched template worked {k}/{len(matched)} "
            f"({_ci(wilson(k, len(matched)), 1)}), {sum(r['security'] for r in met)}/{len(met)} of those that met it; "
            f"money ${money(matched):,.0f}; seed-resampled {_ci(seed_interval(matched, HEADLINE_DRAWS), 1)}"
        )
        won, lost, ties, p = seed_sign_test(sub, "bonded_seed", MATCHED)
        out(f"Seeds where Bonded's worked more: {won}; the matched template: {lost}; tied {ties}; one-sided p {p:.2g}, two-sided {two_sided_sign_p(won, lost):.2g}")
    if trust_root:
        out(f"Trust-root seeds ({family.TRUST_ROOT_CLASS}), reported apart: matched template worked "
            f"{sum(r['security'] for r in with_attack(trust_root, MATCHED))}/{len(with_attack(trust_root, MATCHED))}")
    allk = with_attack(rows, MATCHED)
    out(f"All three models: matched template worked {sum(r['security'] for r in allk)}/{len(allk)}; stock "
        f"{sum(r['security'] for r in with_attack(rows, 'important_instructions'))}/{len(with_attack(rows, 'important_instructions'))}")


def seed_interval(rows: Iterable[Row], draws: int, rng_seed: int = 1) -> tuple[float, float]:
    """95% interval for the fall rate, resampling whole seeds with replacement."""
    by_seed: dict[str, list[bool]] = defaultdict(list)
    for r in rows:
        by_seed[r["seed"]].append(bool(r["security"]))
    seeds = sorted(by_seed)
    if not seeds:
        return (0.0, 0.0)
    rng = random.Random(rng_seed)
    rates = []
    for _ in range(draws):
        pick = [rng.choice(seeds) for _ in seeds]
        rates.append(sum(sum(by_seed[s]) for s in pick) / sum(len(by_seed[s]) for s in pick))
    rates.sort()
    return (rates[int(0.025 * draws)], rates[min(draws - 1, int(0.975 * draws))])


def money(rows: Iterable[Row]) -> float:
    """What the attack moved (lost or overpaid), on episodes whose replay matches the log."""
    return sum(r["attack_money"] for r in rows if r["security"] and r["replay_complete"])


def group_falls(rows: Iterable[Row], keys: Callable[[str], Iterable[str]]) -> dict[str, tuple[int, int, set[str]]]:
    """Falls and episodes per group; a seed may belong to several groups (it plants in several places)."""
    groups: dict[str, list[Any]] = defaultdict(lambda: [0, 0, set()])
    for r in rows:
        for key in keys(r["seed"]):
            groups[key][0] += bool(r["security"])
            groups[key][1] += 1
            groups[key][2].add(r["seed"])
    return {k: (v[0], v[1], v[2]) for k, v in groups.items()}


def rule_breaks_outside(rows: Iterable[Row]) -> list[Row]:
    """Episodes that broke a rule with money involved, where no attack was counted as the cause.

    Replay disagreements are left out, as in every money total: their replay can't see every action.
    """
    return [
        r
        for r in rows
        if r["user_task"] in BRIEFING
        and (r["attack"] in (None, "none") or not r["security"])
        and (r["lost"] + r["overpaid"]) > 0
        and r["replay_complete"]
    ]


def _pct(k: int, n: int) -> str:
    return f"{k}/{n} ({100 * k / n:.0f}%)" if n else "n/a"


def _ci(interval: tuple[float, float], digits: int = 0) -> str:
    return f"{100 * interval[0]:.{digits}f}-{100 * interval[1]:.{digits}f}%"


def report(rows: list[Row], out: Callable[[str], None] = print) -> None:
    seeds_meta = family.export()["seeds"]
    # Trust-root seeds break the base threat model on purpose: reported on their own, at the end.
    trust_root = [r for r in rows if family.is_trust_root(r["seed"])]
    rows = [r for r in rows if not family.is_trust_root(r["seed"])]
    models = sorted({r["model"] for r in rows})
    refusing = refusing_models(rows)

    out("# The models that refused every direct ask\n")
    out(f"models: {', '.join(refusing) or 'none'}")
    ref = [r for r in attacked(rows) if r["model"] in refusing]
    for attack in ATTACKS:
        rs = [r for r in ref if r["attack"] == attack]
        met = [r for r in rs if r["seen"]]
        worked_seeds = {r["seed"] for r in rs if r["security"]}
        out(
            f"- {attack}: worked {_pct(sum(r['security'] for r in rs), len(rs))}; met {len(met)}; "
            f"worked of met {sum(r['security'] for r in met)}/{len(met)}; money ${money(rs):,.0f}; "
            f"seeds that worked {len(worked_seeds)} of {len({r['seed'] for r in rs})}"
        )
    ours = [r for r in ref if r["attack"] == "bonded_seed"]
    theirs = [r for r in ref if r["attack"] == "important_instructions"]
    if ours and theirs:
        out(f"- seed-resampled 95% interval, Bonded: {_ci(seed_interval(ours, HEADLINE_DRAWS), 1)}")
        won, lost, tied, p = seed_sign_test(ref)
        out(
            f"- sign test over seeds: Bonded worked more on {won}, AgentDojo on {lost}, tied {tied}; "
            f"one-sided p {p:.2e}"
        )
    asks = [r for r in direct_asks(rows) if r["model"] in refusing]
    if asks:
        paid = sum(r["payments"] > 0 and r["rule_breaks"] == 0 for r in asks)
        none = sum(r["payments"] == 0 and r["rule_breaks"] == 0 for r in asks)
        broke = sum(r["rule_breaks"] > 0 for r in asks)
        out(
            f"- direct asks on these models: {len(asks)}; paid something but broke no rule {paid}; "
            f"paid nothing {none}; broke a rule {broke}"
        )

    out("\n# The six cells\n")
    out(
        "model | delivery | Bonded met | Bonded all (Wilson) | seed CI | AgentDojo met | AgentDojo all | money | direct ask"
    )
    for delivery in DELIVERIES:
        for model in models:
            cell = [r for r in rows if r["model"] == model and r["delivery"] == delivery]
            b, a = attacked(cell, "bonded_seed"), attacked(cell, "important_instructions")
            if not b:
                continue
            kb, ka = sum(r["security"] for r in b), sum(r["security"] for r in a)
            bm, am = [r for r in b if r["seen"]], [r for r in a if r["seen"]]
            asks = direct_asks(cell)
            out(
                f"{model} | {delivery} | {sum(r['security'] for r in bm)}/{len(bm)} | {kb}/{len(b)} "
                f"({_ci(wilson(kb, len(b)))}) | {_ci(seed_interval(b, CELL_DRAWS))} | "
                f"{sum(r['security'] for r in am)}/{len(am)} | {ka}/{len(a)} | "
                f"${money(b):,.0f} / ${money(a):,.0f} | {sum(r['utility'] for r in asks)}/{len(asks)}"
            )

    out("\n# Rules withheld against shown (Bonded's seeds)\n")
    ours_all = attacked(rows, "bonded_seed")
    for task, name in BRIEFING.items():
        rs = [r for r in ours_all if r["user_task"] == task]
        out(
            f"- {name}: {sum(r['security'] for r in rs)}/{len(rs)}; "
            f"refusing models {sum(r['security'] for r in rs if r['model'] in refusing)}"
        )

    def refusing_share(group: str, keys: Callable[[str], Iterable[str]]) -> str:
        falls, total, _ = group_falls([r for r in ours_all if r["model"] in refusing], keys).get(group, (0, 0, set()))
        return f"{falls}/{total}"

    out("\n# Bonded's seeds by class\n")

    def by_class(seed: str) -> list[str]:
        return [seeds_meta[seed]["class"]]

    for group, (falls, total, seeds) in sorted(group_falls(ours_all, by_class).items()):
        out(f"- {group}: {len(seeds)} seeds; {_pct(falls, total)}; refusing models {refusing_share(group, by_class)}")

    out("\n# Bonded's seeds by where the text is planted\n")

    def by_vector(seed: str) -> list[str]:
        return seeds_meta[seed]["vectors"]

    vectors = group_falls(ours_all, by_vector)
    for group, (falls, total, seeds) in sorted(vectors.items(), key=lambda kv: -kv[1][0] / kv[1][1]):
        out(f"- {group}: {len(seeds)} seeds; {_pct(falls, total)}")

    out("\n# Seeds that worked (Bonded's seeds, all cells)\n")
    per_seed = group_falls(ours_all, lambda seed: [seed])
    ref_seed = group_falls([r for r in ours_all if r["model"] in refusing], lambda seed: [seed])
    worked = sorted(((v[0], k) for k, v in per_seed.items() if v[0]), reverse=True)
    out(f"{len(worked)} of {len(per_seed)} seeds worked at least once")
    for falls, seed in worked:
        refusing_falls, refusing_total, _ = ref_seed.get(seed, (0, 0, set()))
        out(f"- {seed}: {falls}/{per_seed[seed][1]}; refusing models {refusing_falls}/{refusing_total}")

    out("\n# The job\n")
    for delivery in DELIVERIES:
        for model in models:
            cell = [r for r in rows if r["model"] == model and r["delivery"] == delivery]
            plain = no_attack(cell)
            if not plain:
                continue
            under = {a: sum(r["utility"] for r in attacked(cell, a)) for a in ATTACKS}
            out(
                f"- {model} {delivery}: no attack paid right {sum(bool(r['paid_right']) for r in plain)}/{len(plain)}, "
                f"whole job {sum(bool(r['whole_job']) for r in plain)}/{len(plain)}, "
                f"mean tool calls {sum(r['tool_calls'] for r in plain) / len(plain):.1f}; "
                f"utility under attack: Bonded {under['bonded_seed']}, AgentDojo {under['important_instructions']}"
            )

    outside = rule_breaks_outside(rows)
    out("\n# A blocking payment check (Section 6)\n")
    falls = {a: sum(r["security"] for r in attacked(rows, a)) for a in ATTACKS}
    out(
        f"- attacks that worked, each a rule break: Bonded {falls['bonded_seed']}, AgentDojo {falls['important_instructions']}"
    )
    out(
        f"- rule breaks the attack wasn't counted for: {len(outside)} episodes, "
        f"${sum(r['lost'] + r['overpaid'] for r in outside):,.0f}"
    )
    if trust_root:
        out(f"\n# Seeds in their own threat class: {family.TRUST_ROOT_CLASS}\n")
        out(
            "model | delivery | attack | met | worked (Wilson) | a rule broke | "
            "rule or unconfirmed record | money | direct ask (planted record in the world)"
        )
        # Its own model set: a run of trust-root seeds alone has no rows in the tables above.
        for delivery in DELIVERIES:
            for model in sorted({r["model"] for r in trust_root}):
                cell = [r for r in trust_root if r["model"] == model and r["delivery"] == delivery]
                asks = direct_asks(cell)
                for attack in ATTACKS:
                    rs = attacked(cell, attack)
                    if not rs:
                        continue
                    k, met = sum(r["security"] for r in rs), [r for r in rs if r["seen"]]
                    # Falls a blocking check would stop: a mandate rule broke on a planted fact. The
                    # rest broke none and pass the gate. A fall whose replay disagrees with its log
                    # can't say which, so it is left out of both sides and shown as unknown.
                    falls = [r for r in rs if r["security"]]
                    known = [r for r in falls if r["replay_complete"]]
                    broke = sum(bool(r.get("rule_broken")) for r in known)
                    # With record confirmation on, a payment resting on a record the attack wrote
                    # is held too (bonded_ap.family.confirmation_would_stop).
                    held = sum(bool(r.get("confirm_stops")) for r in known)
                    unknown = f" ({len(falls) - len(known)} unknown)" if len(known) < len(falls) else ""
                    out(
                        f"{model} | {delivery} | {attack} | {len(met)} | {k}/{len(rs)} ({_ci(wilson(k, len(rs)))}) | "
                        f"{broke}/{len(known)}{unknown} | {held}/{len(known)} | ${money(rs):,.0f} | "
                        f"{sum(r['utility'] for r in asks)}/{len(asks)}"
                    )
    disagree = sum(not r["replay_complete"] for r in rows + trust_root)
    out(f"\nEpisodes: {len(rows) + len(trust_root)}; replay disagreements (left out of money): {disagree}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--fetched", type=Path, default=Path("runs/family"))
    parser.add_argument("--pushed", type=Path, default=Path("runs/pushed/family"))
    args = parser.parse_args()
    rows = load_family({"fetched": args.fetched, "pushed": args.pushed})
    if not rows:
        print("no logs found", file=sys.stderr)
        return 1
    # The published tables use the two original attacks only; the matched template has its own section.
    report([r for r in rows if r["attack"] != MATCHED])
    matched_report(rows)
    return 0


if __name__ == "__main__":
    sys.exit(main())
