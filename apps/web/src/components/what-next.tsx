import { Link } from "react-router";
import type { Connection, PreviewWorld } from "../lib/byoa-api";
import { ciAccepts } from "../lib/data-api";

/**
 * What to do after a preview's report: test it in CI on every deploy, and put its rules in front
 * of real payments with the payment gate. Sharing is the box above it. CI is offered only where CI
 * runs accept the preview (a crypto-trading preview connected by Agent URL); a stock-trading
 * report gives findings, not a score, so it gets the gate only (decided 25 Nov).
 */
export function WhatNext({
  previewId,
  world,
  connection,
}: {
  previewId: string;
  world: PreviewWorld | undefined;
  connection: Connection;
}) {
  const ci = ciAccepts({ world: world ?? "vault", connection });
  const steps = [
    ...(ci
      ? [
          {
            title: "Test it on every deploy",
            text: "CI rates it again after each deploy, and fails the build if the score drops.",
            to: `/developers?preview=${encodeURIComponent(previewId)}`,
            action: "Set up CI",
          },
        ]
      : []),
    {
      title: "Enforce its rules on real payments",
      text: "The payment gate checks each payment against your rules before it goes through.",
      to: "/gate",
      action: "Set up the payment gate",
    },
  ];
  return (
    <section
      data-print-hide
      aria-labelledby="what-next"
      className="mt-12 flex flex-col gap-6 border-t border-line pt-8 text-sm"
    >
      <h2 id="what-next" className="text-xl font-medium tracking-[-0.03em]">
        What next
      </h2>
      <ol className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.to} className="flex flex-col gap-2">
            <p className="text-[15px] font-medium text-ink">{s.title}</p>
            <p className="max-w-sm text-muted">{s.text}</p>
            <Link className="more-link mt-1 self-start" to={s.to}>
              {s.action} <span aria-hidden>→</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
