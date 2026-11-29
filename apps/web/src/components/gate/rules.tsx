import { useId, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon, Eye, ShieldCheck } from "lucide-react";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/shadcn/field";
import { Switch } from "@/components/shadcn/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/shadcn/table";
import { deployment, explorerUrl } from "../../config";
import { ago, txUrl } from "../../lib/format";
import { gateApi, parseUsd, type AnchorPost, type GateAccount } from "../../lib/gate";
import { ModalActions } from "../responsive-modal";
import { ErrorText, Loading, Unavailable, linkClass } from "../ui";
import {
  Badge,
  Button,
  Facts,
  HashText,
  limit,
  ModalButton,
  Submit,
  TextField,
  useAction,
  TABLE,
} from "./common";

const MODES: { mode: GateAccount["mode"]; title: string; words: string }[] = [
  {
    mode: "monitor",
    title: "Monitor",
    words: "Payments that break a rule go through and are logged.",
  },
  { mode: "enforce", title: "Enforce", words: "Payments that break a rule are blocked." },
];

/**
 * Monitor or enforce, as one segmented switch: a white thumb slides to the chosen side, and what it
 * does reads under it. Each side is a real radio, named "Monitor" or "Enforce".
 */
export function ModeChoice({
  mode,
  onChange,
}: {
  mode: GateAccount["mode"];
  onChange: (mode: GateAccount["mode"]) => void;
}) {
  const id = useId();
  const chosen = MODES.find((m) => m.mode === mode) ?? MODES[0]!;
  return (
    <fieldset>
      <legend className="mb-3 font-mono text-[12px] text-muted">
        When a payment breaks a rule
      </legend>
      <div className="relative grid grid-cols-2 rounded-full p-1 shadow-[inset_0_0_0_1px_var(--color-line-strong)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-paper">
        <span
          aria-hidden
          className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-ink shadow-[0_6px_20px_-8px_rgb(255_255_255/0.45)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${mode === "enforce" ? "translate-x-full" : ""}`}
        />
        {MODES.map((m) => (
          <label
            key={m.mode}
            className={`relative z-[1] flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full text-[14.5px] font-medium transition-colors duration-300 ${mode === m.mode ? "text-paper" : "text-muted hover:text-ink"}`}
          >
            <input
              type="radio"
              name={`${id}-mode`}
              value={m.mode}
              checked={mode === m.mode}
              onChange={() => onChange(m.mode)}
              className="sr-only"
            />
            {m.title}
            <span aria-hidden className="[&_svg]:size-4">
              {MODE_ICON[m.mode]}
            </span>
          </label>
        ))}
      </div>
      <p aria-live="polite" className="mt-3 text-[13.5px] text-muted">
        {chosen.words}
      </p>
    </fieldset>
  );
}

const MODE_ICON: Record<GateAccount["mode"], ReactNode> = {
  monitor: <Eye strokeWidth={1.75} />,
  enforce: <ShieldCheck strokeWidth={1.75} />,
};

/** The freeze setting, on or off: a row under a hairline, its switch at the right. */
export function FreezeSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6 border-t border-line pt-5">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-[15px] font-medium text-ink">
          Freeze after a breach
        </label>
        <p id={`${id}-note`} className="mt-1 text-[13.5px] leading-relaxed text-muted">
          Refuse every check after a rule is broken, until you lift it.
        </p>
      </div>
      <Switch
        id={id}
        aria-describedby={`${id}-note`}
        checked={checked}
        onCheckedChange={onChange}
      />
    </div>
  );
}

/** Whether every payment needs an approved invoice, on or off. */
function InvoiceSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>Match invoices</FieldLabel>
        <FieldDescription className="text-xs">
          Every payment needs an approved invoice. Turn off if yours have none.
        </FieldDescription>
      </FieldContent>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </Field>
  );
}

/** A whole number above zero, or null; empty is "no limit". */
const parseCount = (value: string) => (/^[1-9]\d{0,6}$/.test(value.trim()) ? Number(value) : null);

/** Change the mode, limits and freeze together: one save is one new version of the rules. */
function RulesForm({
  account,
  session,
  close,
}: {
  account: GateAccount;
  session: string;
  close: () => void;
}) {
  const queryClient = useQueryClient();
  const action = useAction();
  const [mode, setMode] = useState(account.mode);
  const [perPayment, setPerPayment] = useState(String(account.maxPaymentUsd));
  const [perDay, setPerDay] = useState(String(account.maxDailyUsd));
  const [freeze, setFreeze] = useState(account.freezeOnBreach);
  const [matching, setMatching] = useState(account.invoiceMatching);
  const [perHour, setPerHour] = useState(account.maxPaymentsPerHour?.toString() ?? "");
  const maxPaymentUsd = parseUsd(perPayment);
  const maxDailyUsd = parseUsd(perDay);
  const noHourLimit = perHour.trim() === "";
  const maxPaymentsPerHour = noHourLimit ? null : parseCount(perHour);
  // The hourly field shows only with invoice matching off: while it's hidden, what's typed in it
  // neither blocks saving nor gets saved.
  const hourOk = matching || noHourLimit || maxPaymentsPerHour !== null;
  const patch = {
    ...(mode !== account.mode ? { mode } : {}),
    ...(maxPaymentUsd !== null && maxPaymentUsd !== account.maxPaymentUsd ? { maxPaymentUsd } : {}),
    ...(maxDailyUsd !== null && maxDailyUsd !== account.maxDailyUsd ? { maxDailyUsd } : {}),
    ...(freeze !== account.freezeOnBreach ? { freezeOnBreach: freeze } : {}),
    ...(matching !== account.invoiceMatching ? { invoiceMatching: matching } : {}),
    ...(!matching && hourOk && maxPaymentsPerHour !== account.maxPaymentsPerHour
      ? { maxPaymentsPerHour }
      : {}),
  };
  const ready =
    maxPaymentUsd !== null && maxDailyUsd !== null && hourOk && Object.keys(patch).length > 0;
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        void action.run(async () => {
          await gateApi.updateAccount(session, account.id, patch);
          await queryClient.invalidateQueries({ queryKey: ["gate-accounts"] });
          close();
        });
      }}
    >
      <ModeChoice mode={mode} onChange={setMode} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Most for one payment"
          value={perPayment}
          onChange={setPerPayment}
          inputMode="decimal"
          suffix="USD"
          error={maxPaymentUsd === null ? "Enter an amount in dollars." : null}
        />
        <TextField
          label="Most in one day"
          value={perDay}
          onChange={setPerDay}
          inputMode="decimal"
          suffix="USD"
          error={maxDailyUsd === null ? "Enter an amount in dollars." : null}
        />
      </div>
      <InvoiceSwitch checked={matching} onChange={setMatching} />
      {!matching && (
        <TextField
          label="Most payments in one hour"
          value={perHour}
          onChange={setPerHour}
          inputMode="numeric"
          hint="Leave empty for no limit."
          error={hourOk ? null : "Enter a whole number."}
        />
      )}
      <FreezeSwitch checked={freeze} onChange={setFreeze} />
      <ErrorText error={action.error} />
      <ModalActions>
        <Button variant="ghost" onClick={close} type="button">
          Cancel
        </Button>
        <Submit busy={action.busy} disabled={!ready}>
          Save changes
        </Submit>
      </ModalActions>
    </form>
  );
}

/** The button in the account's header that opens the rules form. */
export function EditRules({ account, session }: { account: GateAccount; session: string }) {
  return (
    <ModalButton
      label="Edit rules"
      variant="outline"
      title="Edit rules"
      description="Each save is a new version of the rules."
    >
      {(close) => <RulesForm account={account} session={session} close={close} />}
    </ModalButton>
  );
}

/** Where a hash is on chain: its transaction, "Posted", or "Not yet". */
function OnChain({ posted }: { posted: AnchorPost | null }) {
  if (!posted) return <span className="text-muted">Not yet</span>;
  if (posted.txHash && posted.chainId === deployment.chainId && explorerUrl)
    return (
      <a className={linkClass} href={txUrl(posted.txHash)} target="_blank" rel="noreferrer">
        Posted
      </a>
    );
  return <Badge variant="safe">Posted</Badge>;
}

/** Each version of the rules, with its hash and where it's posted. */
function Versions({ account, session }: { account: GateAccount; session: string }) {
  const versions = useQuery({
    queryKey: ["gate-mandates", session, account.id, account.mandate.version],
    queryFn: () => gateApi.mandates(session, account.id),
    retry: false,
  });
  if (versions.error)
    return <Unavailable error={versions.error} onRetry={() => void versions.refetch()} />;
  if (!versions.data) return <Loading what="the history" />;
  return (
    <Table className={TABLE}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Version</TableHead>
          <TableHead className="hidden sm:table-cell">When</TableHead>
          <TableHead>Hash</TableHead>
          <TableHead>On chain</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {versions.data.items.map((v) => (
          <TableRow key={v.version}>
            <TableCell>{v.version}</TableCell>
            <TableCell className="hidden text-muted sm:table-cell">{ago(v.createdAt)}</TableCell>
            <TableCell>
              <HashText hash={v.hash} />
            </TableCell>
            <TableCell>
              <OnChain posted={v.posted} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** The rules in plain words, then the setup they come from. */
export function Rules({ account, session }: { account: GateAccount; session: string }) {
  const hourly: [string, number | string][] = account.invoiceMatching
    ? []
    : [["Most payments in one hour", account.maxPaymentsPerHour ?? "No limit"]];
  return (
    <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-label="Rules">
        <h2 className="h-section">Every payment is checked against these.</h2>
        <ul className="mt-8 flex flex-col divide-y divide-line border-y border-line">
          {account.rules.map((r) => (
            <li
              key={r}
              className="flex items-start gap-4 py-4 text-[clamp(17px,1.5vw,20px)] leading-snug tracking-[-0.015em]"
            >
              <CheckIcon className="mt-1 size-4 shrink-0 text-accent" aria-hidden />
              {r}
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Setup" className="flex flex-col gap-4">
        <p className="eyebrow">Setup</p>
        <Facts
          items={[
            ["Mode", account.mode === "enforce" ? "Enforce" : "Monitor"],
            ["Most for one payment", limit(account.maxPaymentUsd)],
            ["Most in one day", limit(account.maxDailyUsd)],
            ["Match invoices", account.invoiceMatching ? "On" : "Off"],
            ...hourly,
            ["Freeze after a breach", account.freezeOnBreach ? "On" : "Off"],
            ["Version", account.mandate.version],
            ["Hash", <HashText hash={account.mandate.hash} />],
          ]}
        />
        <div>
          <ModalButton
            label="Version history"
            variant="link"
            size="sm"
            className="px-0"
            title="Version history"
            description="Each version of the rules, with its hash."
            wide
          >
            {() => <Versions account={account} session={session} />}
          </ModalButton>
        </div>
      </section>
    </div>
  );
}
