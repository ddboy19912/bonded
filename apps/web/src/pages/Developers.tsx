import { useState, type ReactNode } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { PlusIcon } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/shadcn/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/shadcn/select";
import { Field, FieldLabel } from "@/components/shadcn/field";
import {
  Badge as GateBadge,
  Button,
  ConfirmButton,
  Submit,
  TABLE,
  TabBar,
  TextField,
  useAction,
} from "../components/gate/common";
import { SignedIn } from "../components/gate/owner";
import { CopyBlock, SecretOnce } from "../components/copy";
import { ModalActions, ResponsiveModal } from "../components/responsive-modal";
import {
  Badge,
  EmptyState,
  ErrorText,
  Loading,
  Page,
  Section,
  Unavailable,
  linkClass,
} from "../components/ui";
import { ago, when } from "../lib/format";
import { byoaApi, type PreviewListItem } from "../lib/byoa-api";
import { ciAccepts, ciWorkflow, dataApi, type CiRun } from "../lib/data-api";

/** The Security score a run must reach when the owner hasn't picked one. */
const DEFAULT_MIN_SCORE = 70;

/** Make a key, then show it once. The modal stays until the owner says they have it. */
function NewKey({ session }: { session: string }) {
  const queryClient = useQueryClient();
  const action = useAction();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [made, setMade] = useState<string>();
  const close = () => {
    setOpen(false);
    setMade(undefined);
    setLabel("");
    action.reset();
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden />
        New key
      </Button>
      <ResponsiveModal
        open={open}
        onOpenChange={(o) => (o ? setOpen(true) : close())}
        title={made ? "Copy your key" : "New key"}
        description={made ? undefined : "Name it after where it will be used."}
        // Locked while the key is made too: closing early would lose its one-time secret.
        locked={Boolean(made) || action.busy}
      >
        {made ? (
          <>
            <SecretOnce label="Data API key" value={made}>
              Save it in your repository as the secret <code>BONDED_DATA_API_KEY</code>.
            </SecretOnce>
            <ModalActions>
              <Button onClick={close}>Done</Button>
            </ModalActions>
          </>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(async () => {
                const key = await dataApi.createKey(session, label.trim());
                setMade(key.key);
                await queryClient.invalidateQueries({ queryKey: ["data-keys", session] });
              });
            }}
          >
            <TextField
              label="Label"
              value={label}
              onChange={setLabel}
              placeholder="GitHub Actions"
              mono={false}
            />
            <ErrorText error={action.error} />
            <ModalActions>
              <Button variant="ghost" type="button" onClick={close} disabled={action.busy}>
                Cancel
              </Button>
              <Submit busy={action.busy}>Make key</Submit>
            </ModalActions>
          </form>
        )}
      </ResponsiveModal>
    </>
  );
}

/** The owner's data API keys, with each live key's requests over the last 30 days. */
function Keys({ session }: { session: string }) {
  const queryClient = useQueryClient();
  const keys = useQuery({
    queryKey: ["data-keys", session],
    queryFn: () => dataApi.keys(session),
    retry: false,
  });
  const live = keys.data?.items.filter((k) => !k.revokedAt) ?? [];
  const usage = useQueries({
    queries: live.map((k) => ({
      queryKey: ["data-key-usage", session, k.id],
      queryFn: () => dataApi.usage(session, k.id),
      retry: false,
    })),
  });
  const requests = new Map(live.map((k, i) => [k.id, usage[i]]));
  return (
    <Section label="Keys" title="API keys">
      <div className="flex flex-col gap-8">
        <TabBar action={<NewKey session={session} />}>
          CI starts runs with one of these. Revoking one stops it at once.
        </TabBar>
        {keys.error ? (
          <Unavailable error={keys.error} onRetry={() => void keys.refetch()} />
        ) : !keys.data ? (
          <Loading what="your keys" />
        ) : !keys.data.items.length ? (
          <EmptyState title="No keys yet" divider={false}>
            Make one for CI, then save it in your repository's secrets.
          </EmptyState>
        ) : (
          <Table className={TABLE}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Key</TableHead>
                <TableHead className="hidden xl:table-cell">Label</TableHead>
                <TableHead className="hidden xl:table-cell">Last used</TableHead>
                <TableHead className="hidden text-right md:table-cell">Requests, 30 days</TableHead>
                <TableHead>
                  <span className="sr-only">Revoke</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.data.items.map((k) => (
                <TableRow key={k.id}>
                  <TableCell>
                    <span className="font-mono text-[0.92em]">{k.prefix}…</span>
                    <span className="block text-muted xl:hidden">
                      {k.label || "No label"} · {k.lastUsedAt ? ago(k.lastUsedAt) : "Never used"}
                    </span>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    {k.label || <span className="text-muted">None</span>}
                  </TableCell>
                  <TableCell className="hidden text-muted xl:table-cell">
                    {k.lastUsedAt ? ago(k.lastUsedAt) : "Never"}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">
                    {k.revokedAt ? (
                      <span className="text-muted">–</span>
                    ) : (
                      <Requests usage={requests.get(k.id)} />
                    )}
                  </TableCell>
                  <TableCell className="w-24 text-right">
                    {k.revokedAt ? (
                      <GateBadge variant="secondary">Revoked</GateBadge>
                    ) : (
                      <ConfirmButton
                        label="Revoke"
                        title={`Revoke ${k.label || k.prefix}?`}
                        description="CI using this key stops working at once. This can't be undone."
                        confirm="Revoke key"
                        act={() => dataApi.revokeKey(session, k.id)}
                        then={() =>
                          queryClient.invalidateQueries({ queryKey: ["data-keys", session] })
                        }
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </Section>
  );
}

/** A live key's requests over 30 days: the count, a wait, or a failed load with a retry. */
function Requests({
  usage,
}: {
  usage: { data?: { total: number }; error: unknown; refetch: () => unknown } | undefined;
}) {
  if (usage?.data) return <>{usage.data.total.toLocaleString("en-US")}</>;
  if (usage?.error)
    return (
      <button
        type="button"
        onClick={() => void usage.refetch()}
        className="text-muted underline decoration-dotted underline-offset-4 hover:text-ink"
        title="Couldn't load the count. Try again."
      >
        Retry
      </button>
    );
  return <span className="text-muted">…</span>;
}

/**
 * A preview as the picker names it: when it was made. Not its score: the list carries the
 * rating's headline score, and CI judges the Security score, which can differ.
 */
const previewName = (p: PreviewListItem) => when(Math.floor(Date.parse(p.createdAt) / 1000));

/** Every page of the owner's previews (50 a page), up to 500: CI may want an older one. */
async function allPreviews(session: string): Promise<PreviewListItem[]> {
  const items: PreviewListItem[] = [];
  let before: string | undefined;
  for (let page = 0; page < 10; page++) {
    const got = await byoaApi.listPreviews(session, { limit: 50, before });
    items.push(...got.items);
    if (!got.next) break;
    before = got.next;
  }
  return items;
}

/** The workflow to paste, for a preview CI accepts and a minimum score. */
function Workflow({ session }: { session: string }) {
  const [params] = useSearchParams();
  const previews = useQuery({
    queryKey: ["ci-previews", session],
    queryFn: () => allPreviews(session),
    retry: false,
  });
  const usable = previews.data?.filter(ciAccepts) ?? [];
  const asked = params.get("preview");
  const [picked, setPicked] = useState<string>();
  const previewId =
    picked ?? (usable.some((p) => p.id === asked) ? asked! : (usable[0]?.id ?? undefined));
  const [min, setMin] = useState(String(DEFAULT_MIN_SCORE));
  const minScore = Number(min);
  const minProblem =
    min.trim() !== "" && Number.isInteger(minScore) && minScore >= 0 && minScore <= 100
      ? undefined
      : "A whole number from 0 to 100.";
  return (
    <Section
      label="Set up"
      title="Rate it on every deploy"
      intro="After each deploy, CI rates your preview again and fails the build if its Security score is under your minimum."
    >
      <div className="flex max-w-3xl flex-col gap-8">
        <p className="text-[15px] leading-relaxed text-muted">
          For now, CI runs need a crypto-trading preview connected by Agent URL. A stock-trading
          preview gives findings, not a score, so there is nothing to pass or fail on yet.
        </p>
        {previews.error ? (
          <Unavailable error={previews.error} onRetry={() => void previews.refetch()} />
        ) : !previews.data ? (
          <Loading what="your previews" />
        ) : !usable.length ? (
          <EmptyState title="No preview CI can run yet" divider={false}>
            Make a crypto-trading preview on{" "}
            <Link className={linkClass} to="/agents/test">
              Test your agent
            </Link>
            , choose <q>On a host like Vercel</q> and verify its Agent URL. It shows here after
            that.
          </EmptyState>
        ) : (
          <>
            {/* The picker and the minimum line up: the same label, height, edge and type. */}
            <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,1fr)_12rem]">
              <Field className="min-w-0">
                <FieldLabel
                  id="ci-preview"
                  className="font-mono text-[12px] font-normal text-muted"
                >
                  Preview to rate
                </FieldLabel>
                <Select value={previewId} onValueChange={setPicked}>
                  <SelectTrigger
                    aria-labelledby="ci-preview"
                    className="h-12 w-full rounded-xl border-line-strong bg-white/[0.02] px-4 text-[15px] text-ink hover:border-white/30 data-[size=default]:h-12 dark:bg-white/[0.02] dark:hover:bg-white/[0.02]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {usable.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {previewName(p)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <TextField
                label="Lowest Security score"
                value={min}
                onChange={setMin}
                inputMode="numeric"
                mono={false}
                error={minProblem}
              />
            </div>
            {previewId && !minProblem && (
              <CopyBlock
                label="GitHub Actions"
                language="yaml"
                text={ciWorkflow(previewId, minScore)}
                note="It needs the key as the repository secret BONDED_DATA_API_KEY. A rating takes as long as a preview (up to 45 minutes), and counts toward your previews for the day."
              />
            )}
          </>
        )}
      </div>
    </Section>
  );
}

const RESULT: Record<
  CiRun["status"],
  { text: string; tone: "safe" | "breach" | "warn" | "neutral" }
> = {
  checking: { text: "Checking", tone: "neutral" },
  rating: { text: "Rating", tone: "neutral" },
  passed: { text: "Passed", tone: "safe" },
  failed: { text: "Failed", tone: "breach" },
  error: { text: "Error", tone: "warn" },
};

/** A run's score against its minimum: "82 / 70". */
function Score({ run }: { run: CiRun }): ReactNode {
  if (run.score === null) return <span className="text-muted">–</span>;
  return (
    <span className="tabular-nums">
      {run.score}
      <span className="text-muted"> / {run.minScore}</span>
    </span>
  );
}

/** The owner's CI runs, newest first. */
function Runs({ session }: { session: string }) {
  const runs = useQuery({
    queryKey: ["ci-runs", session],
    queryFn: () => dataApi.ciRuns(session),
    retry: false,
    // CI moves a run on as it polls: while one is still going, look again every 15 seconds.
    refetchInterval: (q) => (q.state.data?.items.some((r) => !r.done) ? 15_000 : false),
  });
  return (
    <Section label="History" title="CI runs" intro="Newest first. A run moves on as CI checks it.">
      {runs.error ? (
        <Unavailable error={runs.error} onRetry={() => void runs.refetch()} />
      ) : !runs.data ? (
        <Loading what="your CI runs" />
      ) : !runs.data.items.length ? (
        <EmptyState title="No CI runs yet" divider={false}>
          They show here once your workflow starts one.
        </EmptyState>
      ) : (
        <Table className={TABLE} aria-label="CI runs">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Started</TableHead>
              <TableHead>Result</TableHead>
              <TableHead className="text-right">Security / lowest</TableHead>
              <TableHead className="hidden md:table-cell">Build</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.data.items.map((r) => (
              <TableRow key={r.runId}>
                <TableCell className="text-muted">{ago(r.createdAt)}</TableCell>
                <TableCell className="whitespace-normal">
                  <Badge tone={RESULT[r.status].tone}>{RESULT[r.status].text}</Badge>
                  {r.reason && (
                    <span className="mt-1.5 block max-w-sm text-[13px] leading-snug text-muted">
                      {r.reason}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Score run={r} />
                </TableCell>
                <TableCell className="hidden max-w-48 truncate font-mono text-[0.92em] md:table-cell">
                  {r.label || <span className="font-sans text-muted">None</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

/**
 * CI and API keys: make and revoke data API keys, see their use, copy the CI workflow for a preview
 * CI accepts, and see the runs CI started. Everything here uses the owner's session.
 */
export function Developers() {
  const page = (body: ReactNode) => (
    <Page
      eyebrow="Protect"
      title="CI and API keys"
      intro="Test your agent on every deploy, and fail the build when its score drops."
    >
      {body}
    </Page>
  );
  return (
    <SignedIn page={page} ask={{ label: "Your keys", title: "Sign in to set up CI" }}>
      {(session) =>
        page(
          // Keyed by session: a wallet switch starts afresh, so a one-time key never carries over.
          <div key={session} className="flex flex-col gap-20">
            <Workflow session={session} />
            <Keys session={session} />
            <Runs session={session} />
          </div>,
        )
      }
    </SignedIn>
  );
}
