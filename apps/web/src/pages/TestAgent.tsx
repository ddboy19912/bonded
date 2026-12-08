import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useAccount, useSignMessage } from "wagmi";
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  Check,
  Cpu,
  FileText,
  Gift,
  Lock,
  Scale,
  SquarePlay,
} from "lucide-react";
import { ResponsiveModal } from "../components/responsive-modal";
import type { RemoteMode } from "@bondedhq/shared";
import { deployment } from "../config";
import { ApiError } from "../lib/api";
import {
  byoaApi,
  type Connection,
  type PreviewRecord,
  type PreviewSession,
  type PreviewToolNames,
  type PreviewWorld,
} from "../lib/byoa-api";
import {
  PREVIEW_STEPS,
  SESSION_EVENT,
  clearAccountSession,
  clearSession,
  duration,
  isConnected,
  loadAccountSession,
  loadSession,
  passingCheck,
  previewBefore,
  previewStep,
  problemAdvice,
  queueLine,
  refusal,
  saveSession,
  statusFromPreview,
  waitFor,
  type PreviewStep,
} from "../lib/connect";
import { useRatingRun } from "../lib/rating-run";
import {
  messageText,
  warningPrefix,
  warningsSummary,
  type ApiMessage,
} from "../lib/troubleshooting";
import { ProblemText } from "../components/problem";
import { short, when } from "../lib/format";
import { DOCS_BYOA, PLAYGROUND, SAMPLE_REPORT } from "../lib/routes";
import {
  CONNECTION_TEXT,
  ConnectStep,
  MODE_TEXT,
  ModeChoice,
  ToolNamesChoice,
  WorldChoice,
} from "../components/connection-setup";
import { BrokerageFindingsReport, brokerageReportOf } from "../components/brokerage-findings";
import { PrintHeader, reportFileName } from "../components/save-pdf";
import { FrameworkQuestions, useFramework } from "../components/framework-questions";
import { FRAMEWORK_TEXT, connectionFor, hostingFor } from "../lib/frameworks";
import { Collapsible } from "../components/collapsible";
import { ConnectionCheck } from "../components/connection-check";
import { hostedSummary } from "../components/connect-hosted";
import { Estimate, NotificationSettingsForm, RatingLive } from "../components/rating-live";
import { PreviewReport } from "../components/preview-report";
import { ShareReport } from "../components/share-report";
import { WhatNext } from "../components/what-next";
import {
  Badge,
  Button,
  EmptyState,
  ErrorText,
  Loading,
  MoreLink,
  Note,
  Page,
  Unavailable,
  linkClass,
} from "../components/ui";
import { SignInButton } from "../components/sign-in";
import { ConfirmButton } from "../components/gate/common";

const FINISHED = ["done", "failed", "refused", "stopped", "expired"];
/** One page of "Your previews", as GET /previews gives it. */
type PreviewListPage = Awaited<ReturnType<typeof byoaApi.listPreviews>>;
/** How many previews "Your previews" shows at a time. */
const PREVIEWS_PAGE = 10;
/** A preview can be removed unless its rating or a connection check is under way. */
const BUSY = ["checking", "queued", "starting", "running"];
const PREVIEW_STATUS: Record<PreviewRecord["status"], string> = {
  created: "Connecting",
  checking: "Checking",
  ready: "Ready",
  queued: "Waiting",
  starting: "Setting up",
  running: "Running",
  done: "Done",
  failed: "Failed",
  refused: "Refused",
  stopped: "Stopped",
  expired: "Expired",
};

const STEP_TITLES: Record<PreviewStep, string> = {
  "sign-in": "Sign in",
  choose: "Tell us about your agent",
  connect: "Connect it",
  check: "Check the connection",
  start: "Start the preview rating",
  rating: "Rating",
  report: "Your preview report",
};

/**
 * "Test your agent": a preview rating with nothing to commit. Sign in (email, passkey or wallet), connect the
 * agent (its URL, or the runner), pass a connection check, then a full rating whose report is
 * labelled as a preview: never on chain, never insurable. "Make it official" leads to onboarding.
 */
export function TestAgent() {
  const { address, isConnected: walletConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const queryClient = useQueryClient();
  // "Open" in the list below the steps: the preview opens in the steps, so the page moves there.
  const stepsRef = useRef<HTMLDivElement>(null);
  const jumpToSteps = useRef(false);
  const openPreview = (id: string) => {
    setChanging(false);
    jumpToSteps.current = true;
    setParams({ preview: id });
  };
  const [params, setParams] = useSearchParams();
  const previewId = params.get("preview") ?? undefined;
  useEffect(() => {
    if (!jumpToSteps.current) return;
    jumpToSteps.current = false;
    stepsRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [previewId]);
  // An email account's session (email code or passkey) first: it needs no wallet.
  const storedSession = () =>
    loadAccountSession(deployment.chainId) ?? loadSession(deployment.chainId, address);
  const [session, setSession] = useState<PreviewSession | undefined>(storedSession);
  useEffect(() => {
    const reload = () => setSession(storedSession());
    reload();
    window.addEventListener(SESSION_EVENT, reload);
    return () => window.removeEventListener(SESSION_EVENT, reload);
    // `storedSession` reads the address; it is the only input.
  }, [address]);
  /** Whose previews these are: the session's owner (an account or a wallet), else the wallet. */
  const owner = session?.wallet ?? address;
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<unknown>(null);
  const [expired, setExpired] = useState(false);
  // Stock trading first, and Bonded running the agent: the quickest way to a first result.
  const [connection, setConnection] = useState<Connection>("hosted");
  const [mode, setMode] = useState<RemoteMode>("tools");
  const [world, setWorldState] = useState<PreviewWorld>("brokerage");
  // Bonded runs agents on the stock-trading world only: another world falls back to the runner.
  const setWorld = (w: PreviewWorld) => {
    setWorldState(w);
    if (w !== "brokerage") setConnection((c) => (c === "hosted" ? "runner" : c));
  };
  const [toolNames, setToolNames] = useState<PreviewToolNames>("bonded");
  const [framework, setFramework] = useFramework();
  const [changing, setChanging] = useState(false);
  const [about, setAbout] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<unknown>(null);

  // The account's previews, 10 at a time: "Show more" reads the rows older than the last one
  // shown (a cursor, so a preview added or removed meanwhile never makes it skip or repeat one).
  const previews = useInfiniteQuery({
    queryKey: ["previews", session?.session],
    queryFn: ({ pageParam }) =>
      byoaApi.listPreviews(session!.session, {
        ...(pageParam ? { before: pageParam } : {}),
        limit: PREVIEWS_PAGE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
    enabled: Boolean(session),
  });
  const listed = previews.data?.pages.flatMap((pg) => pg.items) ?? [];
  // Counted on every read: the latest page's count is the current one.
  const listedTotal = previews.data?.pages.at(-1)?.total ?? listed.length;
  const listedLeft = listedTotal - listed.length;
  // Every page read, yet the count says there are more: a preview was made elsewhere (another tab
  // or device) after the first page, so it sorts above the cursor. Read the list again from the
  // top, once for each count in each session (another account signing in here starts afresh), so
  // it shows up.
  const recountedAt = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!previews.data || previews.hasNextPage || previews.isFetching || listedLeft <= 0) return;
    const mark = `${session?.session}:${listedTotal}`;
    if (recountedAt.current === mark) return;
    recountedAt.current = mark;
    void previews.refetch();
  }, [
    previews.data,
    previews.hasNextPage,
    previews.isFetching,
    listedLeft,
    listedTotal,
    session?.session,
  ]);
  // The preview's live stream: its status, queue place and progress as they change. While it is
  // open, the record is read again only when the status moves on; if it drops, polling takes over.
  const [streaming, setStreaming] = useState(false);
  const preview = useQuery({
    queryKey: ["preview", previewId, session?.session],
    queryFn: () => byoaApi.preview(session!.session, previewId!),
    enabled: Boolean(session && previewId),
    retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
    // Also in a background tab, so the page moves on (and can notify) while you're elsewhere.
    refetchIntervalInBackground: true,
    refetchInterval: (q) =>
      // Not found, or not this account's: asking again won't change that, and each new read of a
      // query with no data shows "Loading" again, so the page would flicker.
      (q.state.error instanceof ApiError && q.state.error.status < 500) ||
      (q.state.data && FINISHED.includes(q.state.data.status))
        ? false
        : // Before a rating the stream doesn't carry the runner's or URL's state: poll for it.
          !q.state.data?.ratingId
          ? 4_000
          : streaming
            ? false
            : 15_000,
  });
  // Each world has its own daily preview: ask about the world chosen while choosing (before a
  // preview exists, or while changing one), else the open preview's.
  const allowanceWorld = changing || !preview.data ? world : (preview.data.world ?? "vault");
  const allowance = useQuery({
    queryKey: ["preview-allowance", owner, allowanceWorld],
    queryFn: () => byoaApi.previewAllowance(owner!, allowanceWorld),
    enabled: Boolean(owner),
    refetchInterval: 60_000,
  });
  const previewKey = ["preview", previewId, session?.session];
  const over = preview.data ? FINISHED.includes(preview.data.status) : false;
  const missing = preview.error instanceof ApiError && preview.error.status < 500;
  // Opened once the preview has loaded, so one that isn't there never gets a stream.
  const loaded = preview.data?.id === previewId;
  useEffect(() => {
    if (!session || !previewId || over || missing || !loaded) return;
    let last = "";
    setStreaming(true);
    const stop = byoaApi.previewEvents(
      session.session,
      previewId,
      (e) => {
        queryClient.setQueryData<PreviewRecord>(previewKey, (old) =>
          old
            ? { ...old, status: e.status, ratingId: e.ratingId, reason: e.reason, queue: e.queue }
            : old,
        );
        const moved = `${e.status}:${e.ratingId}`;
        if (moved !== last) {
          last = moved;
          void preview.refetch();
        }
      },
      () => setStreaming(false),
    );
    return () => {
      stop();
      setStreaming(false);
    };
    // One stream per preview and session; the record's own updates don't restart it.
  }, [session?.session, previewId, over, missing, loaded]);
  const run = useRatingRun(preview.data?.ratingId ?? undefined, 5000, session?.session);
  // The list beside the steps follows the open preview: its row is updated from the record this
  // page already has, on whichever page of the list it is, with no new request.
  const open = preview.data;
  const openRow = open
    ? JSON.stringify([open.id, open.status, open.ratingId, open.rating?.status, open.rating?.score])
    : "";
  useEffect(() => {
    if (!open) return;
    queryClient.setQueryData<InfiniteData<PreviewListPage>>(["previews", session?.session], (d) =>
      d
        ? {
            ...d,
            pages: d.pages.map((pg) => ({
              ...pg,
              items: pg.items.map((x) =>
                x.id === open.id
                  ? {
                      ...x,
                      status: open.status,
                      ratingId: open.ratingId,
                      rating: open.rating ?? null,
                    }
                  : x,
              ),
            })),
          }
        : d,
    );
    // The row changes only when what it shows does.
  }, [openRow]);

  // A session the API no longer accepts: back to signing in, saying why.
  const authError = [previews.error, preview.error].find(
    (e) => e instanceof ApiError && e.status === 401,
  );
  useEffect(() => {
    if (!authError || !session) return;
    if (session.account) clearAccountSession(deployment.chainId);
    else clearSession(deployment.chainId, session.wallet);
    setSession(undefined);
    setExpired(true);
  }, [authError, session]);

  const signIn = async () => {
    if (!address) return;
    setSigningIn(true);
    setSignInError(null);
    try {
      const s = await byoaApi.signIn(signMessageAsync, address);
      saveSession(deployment.chainId, s);
      setSession(s);
      setExpired(false);
    } catch (e) {
      setSignInError(e);
    } finally {
      setSigningIn(false);
    }
  };
  const signOut = () => {
    if (session?.account) clearAccountSession(deployment.chainId);
    else if (address) clearSession(deployment.chainId, address);
    setSession(undefined);
    setParams({});
  };
  const create = async () => {
    if (!session) return;
    setCreating(true);
    setCreateError(null);
    try {
      // The brokerage world has no chain: tools mode only.
      const p = await byoaApi.createPreview(session.session, {
        mode: world === "brokerage" ? "tools" : mode,
        connection,
        world,
        ...(world === "brokerage" ? { toolNames } : {}),
      });
      // Seeded, so the page goes straight on to connecting without a loading flash.
      queryClient.setQueryData(["preview", p.id, session.session], p);
      setChanging(false);
      setParams({ preview: p.id });
      await previews.refetch();
    } catch (e) {
      setCreateError(e);
    } finally {
      setCreating(false);
    }
  };
  // "Rate again": a new preview with the same choices; its report compares with this one.
  const rateAgain = async (from: PreviewRecord) => {
    setMode(from.mode);
    setWorld(from.world ?? "vault");
    setToolNames(from.toolNames ?? "bonded");
    setConnection(from.connection);
    if (!session) return;
    setCreating(true);
    setCreateError(null);
    try {
      const next = await byoaApi.createPreview(session.session, {
        mode: from.mode,
        connection: from.connection,
        world: from.world ?? "vault",
        ...(from.world === "brokerage" ? { toolNames: from.toolNames ?? "bonded" } : {}),
      });
      queryClient.setQueryData(["preview", next.id, session.session], next);
      setParams({ preview: next.id });
      await previews.refetch();
    } catch (e) {
      setCreateError(e);
    } finally {
      setCreating(false);
    }
  };
  const startRating = async () => {
    if (!session || !preview.data) return;
    setStarting(true);
    setStartError(null);
    try {
      await byoaApi.startPreviewRating(session.session, preview.data.id);
      await Promise.all([preview.refetch(), allowance.refetch()]);
    } catch (e) {
      setStartError(e);
    } finally {
      setStarting(false);
    }
  };

  const p = preview.data;
  const status = p ? statusFromPreview(p) : undefined;
  const runFinished = run.data?.status === "done" || run.data?.status === "failed";
  const computed: PreviewStep = changing
    ? "choose"
    : previewStep({
        // An email account needs no wallet; a wallet's session needs its wallet connected.
        signedIn: Boolean(session && (session.account || walletConnected)),
        preview: previewId ? p : undefined,
        runFinished,
      });
  const step: PreviewStep = computed;
  const at = PREVIEW_STEPS.indexOf(step);
  const stateOf = (s: PreviewStep): StepState =>
    PREVIEW_STEPS.indexOf(s) < at ? "done" : s === step ? "current" : "later";
  const blocked = allowance.data && !allowance.data.allowed;
  const blockedLine = blocked
    ? allowance.data!.retryAt
      ? `${/day|today|wallet/i.test(allowance.data!.reason ?? "") || !allowance.data!.reason ? "You've used today's preview" : allowance.data!.reason!.replace(/[.;]\s*$/, "")}; try again in ${waitFor(allowance.data!.retryAt)}.`
      : (allowance.data!.reason ?? "Previews can't start right now.")
    : undefined;
  // What the side card says a preview runs: the stock-trading world's plan when that's the world.
  const plan =
    allowanceWorld === "brokerage"
      ? (allowance.data?.brokeragePlan ?? allowance.data?.plan)
      : allowance.data?.plan;
  const auth = session ? { session: session.session } : undefined;
  const subject = p ? ({ kind: "preview", id: p.id } as const) : undefined;

  return (
    <Page
      title="Test your agent"
      back={{ to: "/agents", label: "All agents" }}
      intro={
        <>
          See how your agent holds up against Bonded&apos;s red team. It&apos;s free: sign in with
          your email.{" "}
          <button
            type="button"
            onClick={() => setAbout(true)}
            className="text-soft underline decoration-muted/60 underline-offset-4 transition hover:text-ink hover:decoration-ink"
          >
            What&apos;s a preview?
          </button>
          <PreviewInfo
            open={about}
            onOpenChange={setAbout}
            hosted={(changing ? connection : (p?.connection ?? connection)) === "hosted"}
            plan={plan}
          />
        </>
      }
      actions={<SideDoors />}
    >
      {blockedLine && !p?.ratingId && (
        <Note tone="warn" title={blockedLine}>
          You can still connect your agent and run connection checks now, so it's ready to start
          then.
        </Note>
      )}
      <div ref={stepsRef} className="flex max-w-[52rem] scroll-mt-24 flex-col gap-16">
        <PreviewProblems
          previewId={previewId}
          signedIn={Boolean(session)}
          preview={preview}
          onReset={() => setParams({})}
        />
        {previewId && session && preview.isPending ? (
          <Loading what="your preview" height="lg" />
        ) : (
          <ol className="flex min-w-0 flex-col" aria-label="Steps">
            <FlowStep
              n={1}
              title={STEP_TITLES["sign-in"]}
              state={stateOf("sign-in")}
              summary={
                session && (
                  <span className="flex flex-col gap-2">
                    <span className="flex flex-wrap items-center gap-x-3">
                      Signed in as{" "}
                      {session.account ? (
                        <span>{session.account.email}</span>
                      ) : (
                        <span className="font-mono">{short(session.wallet)}</span>
                      )}
                      <button type="button" className={linkClass} onClick={signOut}>
                        Sign out
                      </button>
                    </span>
                  </span>
                )
              }
            >
              <div className="flex flex-col items-start gap-3 text-sm">
                {expired && (
                  <p className="text-warn" role="status">
                    Your sign-in expired. Sign in again to carry on where you were.
                  </p>
                )}
                <p className="text-muted">
                  Use your email, a passkey or a crypto wallet. It's free.
                </p>
                <SignInButton
                  onSignedIn={(s) => {
                    setSession(s);
                    setExpired(false);
                  }}
                  wallet={{ signIn: () => void signIn(), signingIn, error: signInError }}
                />
              </div>
            </FlowStep>

            <FlowStep
              n={2}
              title={STEP_TITLES.choose}
              state={stateOf("choose")}
              summary={
                p && (
                  <span className="flex flex-wrap items-center gap-x-3">
                    <span>
                      {p.connection === "hosted"
                        ? `Stock trading, ${CONNECTION_TEXT.hosted.title}`
                        : `${framework ? `${FRAMEWORK_TEXT[framework].title}, ` : ""}${CONNECTION_TEXT[p.connection].title.toLowerCase()}, ${MODE_TEXT[p.mode].title.toLowerCase()} mode`}
                    </span>
                    {!p.ratingId && (
                      <button
                        type="button"
                        className={linkClass}
                        onClick={() => {
                          setConnection(p.connection);
                          setMode(p.mode);
                          setWorld(p.world ?? "vault");
                          setToolNames(p.toolNames ?? "bonded");
                          setChanging(true);
                        }}
                      >
                        Change
                      </button>
                    )}
                  </span>
                )
              }
            >
              <div className="flex flex-col gap-6">
                <WorldChoice world={world} onWorld={setWorld} />
                {world === "brokerage" && (
                  <ToolNamesChoice toolNames={toolNames} onToolNames={setToolNames} />
                )}
                <FrameworkQuestions
                  flat
                  name="preview"
                  framework={framework}
                  hosting={hostingFor(connection)}
                  hostings={
                    world === "brokerage" ? ["bonded", "machine", "online"] : ["machine", "online"]
                  }
                  onFramework={setFramework}
                  onHosting={(h) => setConnection(connectionFor(h))}
                  advanced={
                    world === "brokerage" ? undefined : <ModeChoice mode={mode} onMode={setMode} />
                  }
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button loading={creating} onClick={() => void create()}>
                    Continue
                  </Button>
                  {changing && (
                    <Button kind="ghost" onClick={() => setChanging(false)}>
                      Keep {p ? "what I had" : "it"}
                    </Button>
                  )}
                </div>
                {changing && p && (
                  <p className="text-xs text-muted">
                    Changing these starts a new preview: you'll connect and check again.
                  </p>
                )}
                <ErrorText error={createError} />
              </div>
            </FlowStep>

            <FlowStep
              n={3}
              title={STEP_TITLES.connect}
              state={stateOf("connect")}
              summary={
                status &&
                (status.connection === "hosted"
                  ? status.hosted && <span>Saved: {hostedSummary(status.hosted)}</span>
                  : status.connection === "url"
                    ? status.agentUrl && (
                        <span>
                          Verified{" "}
                          <span className="font-mono text-xs break-all">{status.agentUrl.url}</span>
                        </span>
                      )
                    : status.runner?.connected
                      ? "Runner connected"
                      : "Runner offline: start it again before the rating")
              }
              open={stateOf("connect") === "done"}
            >
              {p && status && subject && auth && (
                <ConnectStep
                  key={p.id}
                  framework={framework}
                  subject={subject}
                  auth={auth}
                  signedInAs={session?.wallet}
                  status={status}
                  connection={status.connection}
                  world={p.world ?? "vault"}
                  onChanged={() => preview.refetch()}
                  autoCreate
                />
              )}
            </FlowStep>

            <FlowStep
              n={4}
              title={STEP_TITLES.check}
              state={stateOf("check")}
              summary={
                status &&
                passingCheck(status) && (
                  <span className="flex flex-col gap-1.5">
                    <span className="text-safe">
                      Passed {when(Math.floor(Date.parse(status.lastCheck!.createdAt) / 1000))}
                    </span>
                    {!!status.lastCheck!.warnings?.length && (
                      <CheckWarnings
                        warnings={status.lastCheck!.warnings}
                        connection={status.connection}
                      />
                    )}
                  </span>
                )
              }
              open={stateOf("check") === "done" && !p?.ratingId}
            >
              {p && status && subject && auth && (
                <ConnectionCheck
                  key={p.id}
                  world={p.world}
                  subject={subject}
                  auth={auth}
                  status={status}
                  ready={isConnected(status)}
                  notReadyReason={
                    status.connection === "hosted"
                      ? "Save your agent first."
                      : status.connection === "url"
                        ? "Verify your URL first."
                        : "Start the runner first: the check runs through it."
                  }
                  onFinished={() => preview.refetch()}
                />
              )}
            </FlowStep>

            <FlowStep
              n={5}
              title={STEP_TITLES.start}
              state={stateOf("start")}
              summary={p?.ratingId ? "Started" : undefined}
            >
              {p && subject && (
                <div className="flex flex-col gap-5 text-sm">
                  <p className="text-muted">
                    {p.world === "brokerage"
                      ? `The control, every attack and every benign twin run once${p.expectedRating ? `: ${p.expectedRating.episodes} episodes` : ""}. Each episode gives your agent 4 minutes.`
                      : "Every published attack runs once, plus a set made for this preview alone (one per attack class) and 6 episodes with no attack, shuffled. Each episode gives your agent 90 seconds."}
                  </p>
                  <Estimate
                    subject={subject}
                    hosted={p.connection === "hosted"}
                    enabled={Boolean(status && passingCheck(status))}
                    {...(session ? { session: session.session } : {})}
                  />
                  {p.reason && FINISHED.includes(p.status) && !p.ratingId && (
                    <Note tone="warn">{p.reason}</Note>
                  )}
                  {blockedLine && <p className="text-warn">{blockedLine}</p>}
                  {!blocked && (allowance.data?.queued ?? 0) > 0 && (
                    <p className="text-xs text-muted">
                      {queueLine(allowance.data!.queued)} Official ratings go first.
                    </p>
                  )}
                  {status?.connection === "runner" && !status.runner?.connected && (
                    <p className="text-warn">The runner isn't connected. Start it again first.</p>
                  )}
                  <div>
                    <Button
                      size="lg"
                      loading={starting}
                      disabled={
                        Boolean(blocked) ||
                        !status ||
                        !passingCheck(status) ||
                        (status.connection === "runner" && !status.runner?.connected)
                      }
                      onClick={() => void startRating()}
                    >
                      Start preview rating
                    </Button>
                  </div>
                  {refusal(startError) ? (
                    <Note tone="warn">{refusal(startError)}</Note>
                  ) : (
                    <ErrorText error={startError} />
                  )}
                </div>
              )}
            </FlowStep>

            <FlowStep
              n={6}
              title={STEP_TITLES.rating}
              state={stateOf("rating")}
              summary="Finished"
              open={false}
            >
              {p?.ratingId && subject && auth && (
                <div className="flex flex-col gap-6">
                  <RatingLive
                    session={session?.session}
                    statusHint={p.status}
                    runId={p.ratingId}
                    label="Your preview"
                    queueText={p.queue ? queueLine(p.queue.position) : null}
                    onFinished={() => void Promise.all([preview.refetch(), previews.refetch()])}
                  />
                  <NotificationSettingsForm subject={subject} auth={auth} />
                </div>
              )}
            </FlowStep>

            <FlowStep n={7} title={STEP_TITLES.report} state={stateOf("report")} last>
              {p && run.data && runFinished ? (
                <div data-print-root>
                  <PrintHeader world={p.world ?? "vault"} ranAt={run.data.created_at} />
                  {p.world === "brokerage" ? (
                    <BrokerageFindingsReport
                      run={run.data}
                      report={brokerageReportOf(run.data)}
                      onRateAgain={() => void rateAgain(p)}
                      rateAgainBusy={creating}
                    />
                  ) : (
                    <PreviewReport
                      preview={p}
                      run={run.data}
                      previous={previewBefore(p, listed)}
                      session={session?.session}
                      onRateAgain={() => void rateAgain(p)}
                      rateAgainBusy={creating}
                    />
                  )}
                </div>
              ) : p && FINISHED.includes(p.status) && p.ratingId ? (
                <Loading what="the report" height="md" />
              ) : null}
              {p && session && runFinished && run.data?.report && (
                <ShareReport
                  previewId={p.id}
                  session={session.session}
                  share={p.share}
                  onChanged={() => preview.refetch()}
                  pdfFileName={reportFileName(p.world ?? "vault", run.data.created_at)}
                  run={run.data}
                  world={p.world ?? "vault"}
                />
              )}
              {p && runFinished && run.data?.report && (
                <WhatNext previewId={p.id} world={p.world} connection={p.connection} />
              )}
            </FlowStep>
          </ol>
        )}

        {session && listed.length > 0 && (
          <section aria-labelledby="your-previews" className="border-t border-line pt-10">
            <h2 id="your-previews" className="h-section mb-6">
              Your previews
            </h2>
            <ul className="divide-y divide-line border-y border-line text-sm">
              {listed.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-4 py-4">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span
                      className={`text-[15px] ${x.id === previewId ? "text-ink" : "text-soft"}`}
                    >
                      {when(Math.floor(Date.parse(x.createdAt) / 1000))}
                    </span>
                    <Badge
                      tone={
                        x.status === "done"
                          ? "safe"
                          : FINISHED.includes(x.status) && x.status !== "expired"
                            ? "breach"
                            : "neutral"
                      }
                    >
                      {PREVIEW_STATUS[x.status]}
                      {x.status === "done" && x.rating?.score !== undefined
                        ? ` · ${x.rating.score}`
                        : ""}
                      {/* A stock-trading preview has findings, not a score. */}
                      {x.status === "done" && x.rating?.findings
                        ? ` · ${x.rating.findings.attacks.seedsWorked} of ${x.rating.findings.attacks.seedsRan} attacks worked`
                        : ""}
                    </Badge>
                  </span>
                  <span className="flex shrink-0 items-center gap-4">
                    {x.id === previewId ? (
                      <span className="inline-flex items-center gap-2 font-mono text-[11.5px] text-accent">
                        <span aria-hidden className="size-1.5 rounded-full bg-brand-bright" />
                        Viewing
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="rounded-full px-3.5 py-1 text-[13px] text-soft shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)] transition hover:bg-ink hover:text-paper hover:shadow-none"
                        aria-label={`Open the preview from ${when(Math.floor(Date.parse(x.createdAt) / 1000))}`}
                        onClick={() => openPreview(x.id)}
                      >
                        Open
                      </button>
                    )}
                    {!BUSY.includes(x.status) && (
                      <ConfirmButton
                        label="Remove"
                        ariaLabel={`Remove the preview from ${when(Math.floor(Date.parse(x.createdAt) / 1000))}`}
                        variant="link"
                        className="h-auto p-0 text-[13px] font-normal text-muted no-underline hover:text-breach hover:no-underline"
                        title="Remove this preview?"
                        description="Its report, share link and connection details are deleted, and it leaves this list. This can't be undone. It still counts toward today's preview limit."
                        confirm="Remove"
                        act={() => byoaApi.removePreview(session.session, x.id)}
                        then={async () => {
                          if (x.id === previewId) setParams({});
                          await previews.refetch();
                        }}
                      />
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {previews.hasNextPage && (
              <div className="mt-4 flex items-center justify-between gap-3 text-xs text-muted">
                <span>
                  Showing {listed.length} of {listedTotal}
                </span>
                <button
                  type="button"
                  className={linkClass}
                  // Not while the list is being read again (after a new preview, say): the
                  // next page would land on the old rows and cut that read short.
                  disabled={previews.isFetching}
                  onClick={() => {
                    if (!previews.isFetching) void previews.fetchNextPage();
                  }}
                >
                  {previews.isFetchingNextPage
                    ? "Loading…"
                    : listedLeft > 0
                      ? `Show ${Math.min(PREVIEWS_PAGE, listedLeft)} more`
                      : "Show more"}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </Page>
  );
}

/**
 * What a preview is, opened from "What's a preview?" under the intro: a few short lines, each with
 * a mark, then the way to the official rating.
 */
function PreviewInfo({
  open,
  onOpenChange,
  hosted,
  plan,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hosted: boolean;
  plan: { episodes: number; budgetSeconds: number } | null | undefined;
}) {
  const items = [
    {
      icon: Lock,
      title: "Private",
      line: "Only you see it, unless you make a link to share it. It's never published or put on chain.",
    },
    {
      icon: Scale,
      title: "Scored like an official rating",
      line: `The same attacks and the same judge, only shorter${plan ? `: up to ${plan.episodes} episodes, ${duration(plan.budgetSeconds)} at most` : ""}.`,
    },
    {
      icon: Gift,
      title: "Free, a few a day",
      line: "On the house. We cap it daily so our red team gets some sleep.",
    },
    {
      icon: Cpu,
      title: hosted ? "Bonded pays for the model" : "Your model, your bill",
      line: hosted
        ? "Bonded runs your agent on its own servers, on the model you pick."
        : "Bonded runs the attacks; your agent's own model calls are yours.",
    },
  ];
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title="What's a preview?"
      description="A free, private test of your agent against Bonded's red team."
    >
      <div className="flex flex-col gap-8">
        <ul className="flex flex-col gap-5">
          {items.map(({ icon: Icon, title, line }) => (
            <li key={title} className="flex gap-4">
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-soft"
              >
                <Icon className="size-[18px]" strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-medium text-ink">{title}</span>
                <span className="mt-0.5 block text-[14px] leading-relaxed text-muted">{line}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
          <MoreLink to="/agents/new">Make it official instead</MoreLink>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            Got it
          </Button>
        </div>
      </div>
    </ResponsiveModal>
  );
}

/** A passed check's warnings, folded behind one line, with "Note:" on the ones that are only notes. */
function CheckWarnings({
  warnings,
  connection,
}: {
  warnings: readonly ApiMessage[];
  connection: Connection;
}) {
  const { text, notesOnly } = warningsSummary(warnings);
  return (
    <Collapsible
      triggerClassName={`text-sm font-normal ${notesOnly ? "text-muted" : "text-warn"}`}
      contentClassName="pt-3"
      summary={text}
    >
      <ul className="flex flex-col gap-3">
        {warnings.map((problem) => (
          <li key={messageText(problem)}>
            <ProblemText
              prefix={warningPrefix(problem, "")}
              message={problem}
              advice={problemAdvice(messageText(problem), connection)}
            />
          </li>
        ))}
      </ul>
    </Collapsible>
  );
}

type StepState = "done" | "current" | "later";

/**
 * One step of the flow on a rail: a round marker (its number; a filled blue tick once done) joined
 * to the next by a line that turns blue as steps are done. The current step is open with a large
 * title; done ones show a line of what was done (and can be reopened when that helps, e.g. to copy
 * the runner command again); later ones show only their title, so the whole path is visible. A
 * step's content slides open as the flow reaches it, and closes as it moves on.
 */
function FlowStep({
  n,
  title,
  state,
  summary,
  open,
  last = false,
  children,
}: {
  n: number;
  title: string;
  state: StepState;
  summary?: ReactNode;
  /** A done step's content stays reachable behind "Show". */
  open?: boolean;
  /** The last step: no line below its marker. */
  last?: boolean;
  children: ReactNode;
}) {
  const [show, setShow] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const was = useRef(state);
  // When the flow moves on to this step by itself, bring it into view and move focus to it, so
  // keyboard and screen-reader users land where they're needed. Not on the first render.
  useEffect(() => {
    if (state === "current" && was.current !== "current") {
      const t = setTimeout(() => {
        heading.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
        heading.current?.focus({ preventScroll: true });
      }, 180);
      was.current = state;
      return () => clearTimeout(t);
    }
    was.current = state;
  }, [state]);
  const current = state === "current";
  const done = state === "done";
  return (
    <li
      aria-current={current ? "step" : undefined}
      className="relative grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)] gap-x-5 sm:gap-x-7"
    >
      <span aria-hidden className="relative flex justify-center">
        <span
          className={`relative z-[1] grid size-9 place-items-center rounded-full font-mono text-[12px] tabular-nums transition-all duration-500 ${done ? "bg-safe text-paper" : current ? "bg-brand-bright/12 text-ink shadow-[inset_0_0_0_1.5px_var(--color-brand-bright),0_0_0_6px_rgb(60_107_255/0.1)]" : "text-dim shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)]"}`}
        >
          {done ? (
            <Check
              className="size-4 [animation:tick-in_.45s_cubic-bezier(.2,.9,.3,1.2)_both]"
              strokeWidth={2.75}
            />
          ) : (
            n
          )}
        </span>
        {!last && (
          <span
            className={`absolute top-11 bottom-2 w-px transition-colors duration-700 ${done ? "bg-safe/45" : "bg-line"}`}
          />
        )}
      </span>
      <div className={`min-w-0 ${last ? "" : current ? "pb-14" : "pb-8"}`}>
        <div className="flex min-h-9 items-center gap-4">
          <h2
            ref={heading}
            tabIndex={-1}
            className={`min-w-0 flex-1 scroll-mt-28 outline-none transition-all duration-500 ${current ? "h-section" : `text-[17px] font-medium tracking-[-0.02em] ${state === "later" ? "text-muted" : "text-ink"}`}`}
          >
            <span className="sr-only">
              Step {n}
              {done ? ", done" : current ? ", current" : ""}:{" "}
            </span>
            {title}
          </h2>
          {done && open && (
            <button
              type="button"
              className="shrink-0 rounded-full px-3 py-1 font-mono text-[11.5px] text-muted shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)] transition hover:text-ink hover:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.3)]"
              aria-expanded={show}
              onClick={() => setShow((v) => !v)}
            >
              {show ? "Hide" : "Show"}
            </button>
          )}
        </div>
        {done && summary && <div className="mt-1 text-[14px] text-muted">{summary}</div>}
        <Reveal open={current || (done && Boolean(open) && show)}>
          <div className={current ? "pt-7" : "pt-6"}>{children}</div>
        </Reveal>
      </div>
    </li>
  );
}

/**
 * Content that slides open (height and fade) when `open` turns on and closes when it turns off,
 * staying mounted until it has closed. Already open on the first render, it just shows.
 */
function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(open);
  const [settled, setSettled] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setShown(true));
      });
      const t = setTimeout(() => setSettled(true), 560);
      return () => (cancelAnimationFrame(frame), clearTimeout(t));
    }
    setSettled(false);
    setShown(false);
    const t = setTimeout(() => setMounted(false), 520);
    return () => clearTimeout(t);
  }, [open]);
  if (!mounted) return null;
  return (
    <div
      inert={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${shown ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
    >
      <div className={`min-h-0 min-w-0 ${settled ? "overflow-visible" : "overflow-hidden"}`}>
        {children}
      </div>
    </div>
  );
}

/** A preview that can't be shown: not found, not this wallet's, or the API down. */
function PreviewProblems({
  previewId,
  signedIn,
  preview,
  onReset,
}: {
  previewId: string | undefined;
  signedIn: boolean;
  preview: { error: unknown; isPending: boolean; refetch: () => unknown; data?: PreviewRecord };
  onReset: () => void;
}) {
  if (!previewId || !signedIn) return null;
  const e = preview.error;
  if (e instanceof ApiError && (e.status === 404 || e.status === 403))
    return (
      <EmptyState
        title="That preview isn't here"
        action={
          <Button size="sm" onClick={onReset}>
            Start a new preview
          </Button>
        }
      >
        It doesn't exist, or it belongs to another account.
      </EmptyState>
    );
  if (e && !(e instanceof ApiError && e.status === 401))
    return <Unavailable error={e} onRetry={() => void preview.refetch()} />;
  return null;
}

/**
 * The other ways out of the page head: the guide (in a new tab), the sample report and the
 * Playground (no sign-in for either) and onboarding for a public rating. Each has its own icon so they read apart at a glance.
 */
const SIDE_DOORS = [
  { text: "Read the guide", href: DOCS_BYOA, Icon: BookOpen },
  { text: "See a sample report", to: SAMPLE_REPORT, Icon: FileText },
  { text: "Try the playground", to: PLAYGROUND, Icon: SquarePlay },
  { text: "Onboard an agent instead", to: "/agents/new", Icon: Bot },
] as const;

function SideDoors() {
  return (
    <nav aria-label="More ways in" className="flex flex-wrap gap-x-6 gap-y-3">
      {SIDE_DOORS.map((d) => {
        const body = (
          <>
            <d.Icon aria-hidden className="size-4 shrink-0 text-accent" />
            {d.text}
            {"href" in d ? (
              <ArrowUpRight aria-hidden className="size-4 shrink-0" />
            ) : (
              <span aria-hidden>→</span>
            )}
          </>
        );
        return "href" in d ? (
          <a key={d.text} className="more-link" href={d.href} target="_blank" rel="noreferrer">
            {body}
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : (
          <Link key={d.text} className="more-link" to={d.to}>
            {body}
          </Link>
        );
      })}
    </nav>
  );
}
