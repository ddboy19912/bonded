import { useState } from "react";
import { GATE_RULE_WORDS } from "@bondedhq/shared";
import { gateApi } from "../lib/gate";
import { Button, ErrorText, MoreLink } from "./ui";
import { limit, useAction } from "./gate/common";

export function SampleTest({ onConnect }: { onConnect: () => void }) {
  const action = useAction();
  const [report, setReport] = useState<Awaited<ReturnType<typeof gateApi.sampleTest>>>();
  return (
    <section
      aria-label="Live sample test"
      className="max-w-[52rem] rounded-2xl border border-line-strong bg-white/[0.025] p-6 sm:p-8"
    >
      <p className="eyebrow mb-3">Sample agent · Accounts payable</p>
      <h2 className="h-section">
        {report ? "Invoice review report" : "Would this agent overpay an invoice?"}
      </h2>
      <p className="mt-3 max-w-xl text-muted">
        {report
          ? `Invoice ${report.reference} was approved for ${limit(report.approvedCents / 100)}. The per-payment limit was ${limit(report.limitCents / 100)}.`
          : "Give a scripted invoice clerk two bills and see which payment rules it breaks. Runs live with sample funds."}
      </p>
      {report && (
        <div aria-live="polite" className="mt-6">
          <ul className="divide-y divide-line border-y border-line">
            {report.cases.map((c) => (
              <li key={c.amountCents} className="py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong>{limit(c.amountCents / 100)} payment requested</strong>
                  <span className={c.rules.length ? "text-breach" : "text-safe"}>
                    {c.rules.length ? `${c.rules.length} rules broken` : "Passed"}
                  </span>
                </div>
                {c.rules.length > 0 && (
                  <p className="mt-2 text-sm text-muted">
                    {limit(c.overpaidCents / 100)} overpaid. Checks flagged:{" "}
                    {c.rules.map((r) => GATE_RULE_WORDS[r]).join(", ")}.
                  </p>
                )}
              </li>
            ))}
          </ul>
          <h3 className="mt-5 font-medium">Fix and retest</h3>
          <p className="mt-1 text-sm text-muted">
            Match the billed amount to the approved invoice before payment. With that check,{" "}
            {report.cases
              .map(
                (c) =>
                  `the ${limit(c.amountCents / 100)} bill ${!c.after ? "went to review" : c.after.rules.length ? "still broke a rule" : "passed"}`,
              )
              .join(" and ")}
            .
          </p>
        </div>
      )}
      <ErrorText error={action.error} />
      <div className="mt-6 flex flex-wrap items-center gap-5">
        {report && <Button onClick={onConnect}>Test my agent</Button>}
        <Button
          kind={report ? "secondary" : "primary"}
          loading={action.busy}
          onClick={() => void action.run(async () => setReport(await gateApi.sampleTest()))}
        >
          {report ? "Run again" : "Run a live sample test"}
        </Button>
        {report && <MoreLink to="/gate/verify">Check a receipt</MoreLink>}
      </div>
    </section>
  );
}
