import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { gateApi, parseUsd, type GateAccount } from "../lib/gate";
import { useOwnerSession } from "../lib/owner-session";
import { SignInButton } from "../components/sign-in";
import {
  Page,
  Button,
  LinkButton,
  Loading,
  Unavailable,
  ErrorText,
  MoreLink,
} from "../components/ui";
import { TextField, SelectField, ChainLogo, useAction, limit } from "../components/gate/common";

type WatchChain = Awaited<ReturnType<typeof gateApi.watchChains>>["items"][number];

type SavedWatch = { account: GateAccount; session: string; chain: WatchChain; address: string };

export function GateWatchStart() {
  const chains = useQuery({
    queryKey: ["gate-watch-chains"],
    queryFn: gateApi.watchChains,
    retry: false,
  });
  const owner = useOwnerSession();
  const [made, setMade] = useState<SavedWatch>();
  if (made && made.session === owner.session?.session) {
    const { chain, address } = made;
    return (
      <Page
        back={{ to: "/gate", label: "Payment gate" }}
        title="Watching for new transfers"
        intro={`Bonded will check new outgoing ${chain.tokens.join(" and ")} payments on ${chain.name} after confirmation.`}
      >
        <section className="max-w-xl space-y-5">
          <p className="break-all font-mono text-sm text-soft">{address.trim()}</p>
          <p className="text-muted">
            Your limits are {limit(made.account.maxPaymentUsd)} per payment and{" "}
            {limit(made.account.maxDailyUsd)} per day. Breaches appear in your inbox.
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <LinkButton to={`/gate/${made.account.id}?tab=alerts`}>
              Set up Slack or email alerts
            </LinkButton>
            <MoreLink to={`/gate/${made.account.id}?tab=watch`}>View watched wallet</MoreLink>
          </div>
        </section>
      </Page>
    );
  }
  return (
    <Page
      back={{ to: "/gate", label: "Payment gate" }}
      title="Watch an agent wallet"
      intro="Use a public address to monitor outgoing stablecoin payments. Set your limits and get an alert when a transfer breaks a rule."
    >
      {chains.error ? (
        <Unavailable error={chains.error} onRetry={() => void chains.refetch()} />
      ) : chains.isPending ? (
        <Loading what="supported networks" />
      ) : !chains.data.items.length ? (
        <p>Wallet monitoring is unavailable on this service.</p>
      ) : (
        <WatchForm chains={chains.data.items} owner={owner} onSaved={setMade} />
      )}
    </Page>
  );
}

function WatchForm({
  chains,
  owner,
  onSaved,
}: {
  chains: WatchChain[];
  owner: ReturnType<typeof useOwnerSession>;
  onSaved: (watch: SavedWatch) => void;
}) {
  const session = owner.session?.session;
  const cache = useQueryClient();
  const action = useAction();
  const [network, setNetwork] = useState("");
  const chain = chains.find((c) => String(c.chainId) === network) ?? chains[0]!;
  const [address, setAddress] = useState("");
  const [perPayment, setPerPayment] = useState("500");
  const [perDay, setPerDay] = useState("2000");
  const submission = useRef<{ draft: string; id: string } | null>(null);
  const [touched, setTouched] = useState(false);
  const validAddress = /^0x[0-9a-f]{40}$/i.test(address.trim());
  const maxPaymentUsd = parseUsd(perPayment);
  const maxDailyUsd = parseUsd(perDay);
  const valid = validAddress && maxPaymentUsd !== null && maxDailyUsd !== null;

  function edit(setValue: (value: string) => void) {
    return (value: string) => {
      action.reset();
      setValue(value);
    };
  }

  return (
    <form
      className="max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (!valid || !session || action.busy) return;
        void action.run(async () => {
          const draft = JSON.stringify([
            session,
            chain.chainId,
            address.trim().toLowerCase(),
            maxPaymentUsd,
            maxDailyUsd,
          ]);
          if (submission.current?.draft !== draft)
            submission.current = { draft, id: crypto.randomUUID() };
          const { account } = await gateApi.startWatch(session, {
            requestId: submission.current.id,
            chainId: chain.chainId,
            address: address.trim(),
            maxPaymentUsd,
            maxDailyUsd,
          });
          void cache.invalidateQueries({ queryKey: ["gate-accounts", session] });
          onSaved({ account, session, chain, address: address.trim() });
        });
      }}
    >
      <fieldset disabled={action.busy} className="flex flex-col gap-5">
        <TextField
          label="Public wallet address"
          value={address}
          onChange={edit(setAddress)}
          placeholder="0x…"
          error={touched && !validAddress ? "Enter the full 42-character wallet address." : null}
        />
        <SelectField
          label="Network"
          value={String(chain.chainId)}
          onChange={edit(setNetwork)}
          options={chains.map((c) => ({
            value: String(c.chainId),
            label: c.name,
            icon: <ChainLogo chainId={c.chainId} />,
          }))}
        />
        <p className="text-sm text-muted">
          {chain.tokens.join(" and ")} on {chain.name}. Monitoring starts with new transfers.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Per-payment limit"
            prefix="$"
            inputMode="decimal"
            value={perPayment}
            onChange={edit(setPerPayment)}
            error={touched && maxPaymentUsd === null ? "Enter a positive dollar amount." : null}
          />
          <TextField
            label="Daily limit"
            prefix="$"
            inputMode="decimal"
            value={perDay}
            onChange={edit(setPerDay)}
            error={touched && maxDailyUsd === null ? "Enter a positive dollar amount." : null}
          />
        </div>
        <ErrorText error={action.error} />
        <div>
          {!session && valid ? (
            <SignInButton
              label="Sign in to save watch"
              wallet={{
                signIn: () => void owner.signIn(),
                signingIn: owner.signingIn,
                error: owner.error,
              }}
            />
          ) : (
            <Button type="submit" loading={action.busy}>
              {session ? "Start watching" : "Continue"}
            </Button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
