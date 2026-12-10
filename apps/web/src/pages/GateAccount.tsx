import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useSearchParams } from "react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/shadcn/tabs";
import { Activity } from "../components/gate/activity";
import { OpenBudgets } from "../components/gate/budgets";
import { Alerts } from "../components/gate/alerts";
import { Cards } from "../components/gate/cards";
import { AccountStatus, ConfirmButton, limit } from "../components/gate/common";
import { Connect } from "../components/gate/connect";
import { WaitingRecords } from "../components/gate/confirm-records";
import { Invoices } from "../components/gate/invoices";
import { Keys } from "../components/gate/keys";
import { SignedIn } from "../components/gate/owner";
import { EditRules, Rules } from "../components/gate/rules";
import { useChainRoot } from "../components/gate/verification";
import { Vendors } from "../components/gate/vendors";
import { Watch } from "../components/gate/watch";
import { EmptyState, Loading, Page, Stat, Unavailable } from "../components/ui";
import { short } from "../lib/format";
import { gateApi, type GateAccount as Account } from "../lib/gate";

const TABS = [
  { id: "activity", label: "Activity" },
  { id: "rules", label: "Rules" },
  { id: "vendors", label: "Vendors" },
  { id: "invoices", label: "Invoices" },
  { id: "alerts", label: "Alerts" },
  { id: "integrations", label: "Integrations" },
] as const;

/** The ways an agent or a payment source is wired in, a tab each inside Integrations. */
const INTEGRATIONS = [
  { id: "connect", label: "Connect" },
  { id: "keys", label: "API keys" },
  { id: "cards", label: "Cards" },
  { id: "watch", label: "Watch" },
] as const;

type Integration = (typeof INTEGRATIONS)[number]["id"];

/**
 * The tab a link names. An integration's own name (`?tab=keys`) opens it inside Integrations, so
 * older links still land where they did. Invoices exists only with invoice matching on.
 */
function pick(name: string | null, invoiceMatching: boolean) {
  const integration = INTEGRATIONS.find((t) => t.id === name)?.id;
  if (integration || name === "integrations")
    return { tab: "integrations" as const, integration: integration ?? "connect" };
  const tab = TABS.find((t) => t.id === name)?.id ?? "activity";
  return {
    tab: tab === "invoices" && !invoiceMatching ? ("activity" as const) : tab,
    integration: "connect" as Integration,
  };
}

const LIST =
  "h-auto! w-full justify-start gap-7 overflow-x-auto rounded-none border-b p-0 [scrollbar-width:none]";
const TRIGGER = "h-12 flex-none rounded-md border-0 px-0.5 text-[15px] after:bottom-0!";

const BACK = { to: "/gate", label: "Payment gate" };

/** Said at the top of the account, whichever tab is open: nothing goes through until it's lifted. */
function Frozen({ account, session }: { account: Account; session: string }) {
  const queryClient = useQueryClient();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-l-2 border-breach-solid py-1 pl-5"
    >
      <div className="min-w-0">
        <p className="text-[17px] font-medium text-breach">Frozen</p>
        <p className="mt-1 text-[15px] text-soft">
          A breach froze this account. Every check is refused until you lift it.
        </p>
      </div>
      <ConfirmButton
        label="Lift the freeze"
        variant="outline"
        title="Lift the freeze?"
        description="Checks run again at once."
        confirm="Lift the freeze"
        act={() => gateApi.unfreeze(session, account.id)}
        then={() => queryClient.invalidateQueries({ queryKey: ["gate-accounts"] })}
      />
    </div>
  );
}

/** Scrolls a sideways-scrolling tab strip just far enough to show its selected tab. */
function revealSelected(list: HTMLElement | null) {
  const active = list?.querySelector('[data-state="active"]');
  if (list && active)
    list.scrollLeft += Math.max(
      0,
      active.getBoundingClientRect().right - list.getBoundingClientRect().right,
    );
}

function Detail({ account, session }: { account: Account; session: string }) {
  const [params, setParams] = useSearchParams();
  const chainRoot = useChainRoot();
  const { tab, integration } = pick(params.get("tab"), account.invoiceMatching);
  const tabs = TABS.filter((t) => t.id !== "invoices" || account.invoiceMatching);
  // On a phone both strips scroll sideways: a link to a late tab must still show it selected.
  const strip = useRef<HTMLDivElement>(null);
  const integrationStrip = useRef<HTMLDivElement>(null);
  useEffect(() => revealSelected(strip.current), [tab]);
  useEffect(() => revealSelected(integrationStrip.current), [tab, integration]);
  return (
    <Page
      back={BACK}
      title={account.name || short(account.id, 6)}
      intro={
        <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          <AccountStatus account={account} />
          {account.mode === "enforce"
            ? "Payments that break a rule are blocked."
            : "Payments that break a rule go through and are logged."}
        </span>
      }
      actions={<EditRules account={account} session={session} />}
    >
      <div className="grid max-w-3xl grid-cols-2 gap-x-6 sm:gap-x-10">
        <Stat label="Most for one payment" value={limit(account.maxPaymentUsd)} />
        <Stat label="Most in one day" value={limit(account.maxDailyUsd)} />
      </div>
      {account.frozen && <Frozen account={account} session={session} />}
      <WaitingRecords account={account} session={session} />
      <Tabs
        value={tab}
        onValueChange={(t) => setParams(t === "activity" ? {} : { tab: t }, { replace: true })}
        className="gap-10"
      >
        <TabsList ref={strip} variant="line" className={LIST}>
          {tabs.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className={TRIGGER}>
              {/* With no invoices to match, these are payees rather than vendors. */}
              {t.id === "vendors" && !account.invoiceMatching ? "Payees" : t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="activity">
          <OpenBudgets account={account} session={session} />
          <Activity account={account} session={session} chainRoot={chainRoot} />
        </TabsContent>
        <TabsContent value="rules">
          <Rules account={account} session={session} />
        </TabsContent>
        <TabsContent value="vendors">
          <Vendors account={account} session={session} />
        </TabsContent>
        {account.invoiceMatching && (
          <TabsContent value="invoices">
            <Invoices account={account} session={session} />
          </TabsContent>
        )}
        <TabsContent value="alerts">
          <Alerts session={session} />
        </TabsContent>
        {/* Integrations' own tabs are a small switch, close under the main strip, not a second strip. */}
        <TabsContent value="integrations" className="-mt-4">
          <Tabs
            value={integration}
            onValueChange={(t) => setParams({ tab: t }, { replace: true })}
            className="gap-8"
          >
            <TabsList
              ref={integrationStrip}
              aria-label="Integrations"
              className="max-w-full overflow-x-auto [scrollbar-width:none]"
            >
              {INTEGRATIONS.map((t) => (
                <TabsTrigger key={t.id} value={t.id} className="flex-none">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="connect">
              <Connect account={account} session={session} />
            </TabsContent>
            <TabsContent value="keys">
              <Keys account={account} session={session} />
            </TabsContent>
            <TabsContent value="cards">
              <Cards account={account} session={session} />
            </TabsContent>
            <TabsContent value="watch">
              <Watch account={account} session={session} />
            </TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>
    </Page>
  );
}

function Load({ id, session }: { id: string; session: string }) {
  const accounts = useQuery({
    queryKey: ["gate-accounts", session],
    queryFn: () => gateApi.accounts(session),
    retry: false,
  });
  const account = accounts.data?.items.find((a) => a.id === id);
  if (account) return <Detail key={account.id} account={account} session={session} />;
  return (
    <Page back={BACK} title="Gate account">
      {accounts.isPending ? (
        <Loading what="the account" height="md" />
      ) : accounts.error ? (
        <Unavailable error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : (
        <EmptyState title="Account not found">
          This wallet doesn't own a gate account with that link.
        </EmptyState>
      )}
    </Page>
  );
}

/** One gate account: its activity, rules, vendors, invoices and alerts, a tab each, and its integrations. */
export function GateAccount() {
  const { accountId = "" } = useParams();
  return (
    <SignedIn
      page={(body) => (
        <Page back={BACK} title="Gate account">
          {body}
        </Page>
      )}
    >
      {(session) => <Load id={accountId} session={session} />}
    </SignedIn>
  );
}
