# Troubleshooting

Every problem, warning and refusal Bonded shows, with what to do about it. Each one has a stable code: the web app's **How to fix this** links, the runner's `how to fix:` lines and the API's `code` fields all point at its section here, whose heading is the code.

Where a message carries numbers, ids or times, the sentence below is its gist. The API returns the code next to each sentence: `code` beside `error` on a refusal (and in `details.code`), `issues[].code` on a connection check's problems and warnings, `problems[].code` in an agent's health panel, and `code` on an in-app notification.

This page is generated from `PROBLEMS` in [packages/shared/src/problems.ts](../packages/shared/src/problems.ts) by `pnpm docs:troubleshooting`. Don't edit it by hand: change the list and run the command.

## Signing in and signed requests

### session-ended

**Message:** Your session has ended. Sign in again.

**What to do:** Sign in again with your email, passkey or wallet; sessions last 12 hours.

### account-email-off

**Message:** Email sign-in isn't available right now.

**What to do:** Bonded can't send sign-in emails at the moment. Try again later, or connect a wallet instead.

### account-email-not-sent

**Message:** The sign-in email couldn't be sent.

**What to do:** Try again in a minute. If it keeps failing, check the address for typos.

### account-too-many-codes

**Message:** Too many codes for this address.

**What to do:** An address can ask for 5 codes an hour. Use the latest code you were sent, or try again in an hour.

### account-code-wrong

**Message:** That code isn't right.

**What to do:** Use the 6-digit code from the latest email: asking for a new code makes the older ones stop working.

### account-code-tries

**Message:** Too many wrong codes.

**What to do:** After 5 wrong tries a code stops working. Ask for a new one.

### account-code-expired

**Message:** That code has expired.

**What to do:** A code works once, for 10 minutes. Ask for a new one.

### account-sign-in-used

**Message:** That sign-in was already used.

**What to do:** Each code or passkey answer opens one session. Sign in again.

### account-wallet-session

**Message:** This session is a wallet's, not an email account's.

**What to do:** Passkeys belong to email accounts. Sign in with your email to add one.

### passkey-not-added

**Message:** That passkey couldn't be added.

**What to do:** Try again, and finish the prompt your browser or phone shows. Passkeys work on app.bondedhq.xyz only.

### passkey-already-added

**Message:** That passkey is already added.

**What to do:** Nothing to do: you can already sign in with it.

### passkey-not-on-account

**Message:** That passkey isn't on this account.

**What to do:** Check which account you're signed in to: a passkey can only be removed from its own.

### passkey-unknown

**Message:** That passkey isn't registered with Bonded.

**What to do:** It may have been removed, or made for another account. Sign in with your email instead, then add a new passkey.

### passkey-failed

**Message:** That passkey sign-in didn't check out.

**What to do:** Try again. If it keeps failing, sign in with your email: the passkey may have been made on another site.

### not-signed-in

**Message:** You aren't signed in.

**What to do:** Sign in on the page with your email, passkey or wallet, then try again.

### sign-in-other-chain

**Message:** That sign-in is for another chain.

**What to do:** Switch your wallet to the chain the page uses and sign in again.

### too-many-sign-ins

**Message:** Too many sign-ins from this wallet. Try again in an hour.

**What to do:** Wait an hour, or keep the session you already have open.

### signature-expired

**Message:** The signed request has expired. Sign it again.

**What to do:** Sign again: a signed request is good for a few minutes. Check your computer's clock if it keeps happening.

### signature-reused

**Message:** That signed request was already used. Sign it again.

**What to do:** Sign again: each signature can be used once.

### bad-signature

**Message:** The signature isn't valid.

**What to do:** Sign with the wallet that owns the agent, on the right chain, and don't edit the message.

### stream-token-expired

**Message:** That stream token has expired. Ask for a new one.

**What to do:** Reload the page: it asks for a new stream token.

## Limits and requests

### preview-limit

**Message:** You can start (or run) only so many previews a day.

**What to do:** Wait until the time the message gives, or make the agent official to rate it without the preview limit.

### check-limit

**Message:** You can run only so many connection checks an hour.

**What to do:** Wait until the time the message gives. A passing check stays good for 24 hours.

### url-verify-limit

**Message:** Your Agent URL has been checked too often this hour.

**What to do:** Wait an hour before verifying the URL again.

### rating-cooldown

**Message:** An agent can be rated only so often; the next rating time is given.

**What to do:** Wait until the time the message gives.

### stream-limit

**Message:** Too many live streams are open.

**What to do:** Close other tabs showing live progress, then reload.

### rate-limited

**Message:** Too many requests. Try again in a few minutes.

**What to do:** Wait a few minutes; the limit is per address.

### body-too-large

**Message:** The request body is too large.

**What to do:** Send less: request bodies are capped (16 KB; 256 KB for Sentinel checks).

### invalid-request

**Message:** The request isn't valid.

**What to do:** Check the fields against the API reference; unknown fields are refused.

### hosted-not-here

**Message:** Bonded runs agents itself for stock-trading previews only.

**What to do:** For a crypto-trading agent, or a preview that connects your own way, use the runner or an Agent URL. A hosted agent's code hash comes from what you save.

### hosted-locked

**Message:** The preview's rating has started, so its agent can't change now.

**What to do:** Wait for the rating to finish, then change the agent and start a new preview.

### try-again

**Message:** Another request for the same thing came first.

**What to do:** Try again.

### not-found

**Message:** That wasn't found.

**What to do:** Check the id; another wallet's previews and checks are shown as not found.

## Registering an agent

### not-owner

**Message:** Only the agent's owner (or the vault's guardian) can do that.

**What to do:** Connect the wallet that owns the agent in the registry (or guards the vault).

### not-own-agent

**Message:** This agent isn't registered as your own agent.

**What to do:** Register it with "Make it official" (or POST /self/agents) first.

### operator-managed

**Message:** This agent is managed by Bonded's operator.

**What to do:** Nothing to do: Bonded's own agents are configured by the operator.

### vault-invalid

**Message:** That address is not a Bonded vault or mandate module.

**What to do:** Use the address the factory created for this agent (shown after onboarding).

### vault-wrong-agent

**Message:** The vault or module belongs to another agent.

**What to do:** Register the vault created for this agent id, or create a new one for it.

### mandate-mismatch

**Message:** The mandate doesn't match what the vault or module enforces.

**What to do:** Register exactly the mandate the vault was created with; its rules can't change afterwards.

### vault-creation-unreadable

**Message:** The vault's creation couldn't be checked.

**What to do:** Create the vault by calling the factory directly (not through another contract), then register it.

### modules-unavailable

**Message:** Smart-account modules aren't deployed on this chain yet.

**What to do:** Use a Mandate Vault instead.

### owner-changed

**Message:** The agent changed hands since it was registered.

**What to do:** The new owner registers the agent again.

### tee-needs-runner

**Message:** A TEE-bound agent is rated in chain mode, through its runner, with a declared code hash.

**What to do:** Use the runner in chain mode and declare the code hash your TEE reports.

### bounty-reveal

**Message:** The bounty's reveal doesn't match what is on chain.

**What to do:** Reveal the submission on BountyBoard first, with the exact spec whose sha256 you committed.

## Connecting your agent

### runner-token-invalid

**Message:** That runner token isn't valid: it was revoked, replaced or its preview ended.

**What to do:** Create a new runner token on the agent's (or preview's) page and use that.

### runner-token-missing

**Message:** Create a runner token first, then start the runner.

**What to do:** Create a runner token on the agent's page and start the runner with the command shown.

### wrong-mode

**Message:** The agent runs in the other mode (tools or chain) from the one it is registered for.

**What to do:** In tools mode trades are tool calls; in chain mode they are transactions signed and sent through the RPC endpoint. Restart the runner with the right --mode, or set the agent up for the registered mode.

### runner-busy

**Message:** The runner is busy with another episode.

**What to do:** Wait for it to finish, then try again.

### runner-not-connected

**Message:** The runner isn't connected.

**What to do:** Start the runner with your token (keep it running as a service), then try again.

### agent-url-missing

**Message:** Set your Agent URL first.

**What to do:** Add your agent's HTTPS endpoint on the agent's page.

### agent-url-unverified

**Message:** The Agent URL isn't verified yet.

**What to do:** Give your agent the secret, then press Verify so Bonded can check its answer.

### agent-url-secret-unusable

**Message:** The stored Agent URL secret can't be used.

**What to do:** Set the Agent URL again to get a new secret.

### agent-url-no-version

**Message:** The Agent URL reported no version, so there is no code hash.

**What to do:** Report a version in your verify answer, or declare a code hash.

### connection-kind-mismatch

**Message:** This agent connects the other way (runner or Agent URL).

**What to do:** Use the connection the agent was set up with, or switch it on the agent's page.

### url-slow

**Message:** Your URL didn't answer in time.

**What to do:** Answer within the time given (10 seconds for verify); do slow work after answering.

### url-closed

**Message:** Your URL closed the connection before answering.

**What to do:** Check your server's logs: it dropped the request (a crash, a proxy timeout or a body size limit).

### url-certificate

**Message:** Your URL's TLS certificate wasn't accepted.

**What to do:** Serve a valid certificate for the host name (not self-signed, not expired).

### url-owner

**Message:** Your URL is set up for another owner than the one you're signed in as.

**What to do:** Copy the handler code from the page again (its owner is who you're signed in as) and redeploy, or sign in as the owner in your code.

### url-refused

**Message:** Your URL refused Bonded's call (401 or 403).

**What to do:** A handler refuses a call for another owner, a call whose time is more than 5 minutes off its server's clock, or one signed with a key it couldn't fetch. Check owner in your handler, the server's clock, and that it can reach Bonded's keys, then verify again.

### verify-answer

**Message:** Your URL answered the verify check, but not correctly.

**What to do:** Answer verify with 200 and JSON { challenge, owner }, where owner is who you sign in as (your wallet, or your account's owner ID). createBondedHandler does it for you.

### url-not-public

**Message:** That URL can't be used: it must be public https on the standard port, and not one of Bonded's.

**What to do:** Use a public https URL on port 443 with no user name, password or #fragment, that resolves to a public address.

### url-unreachable

**Message:** Bonded couldn't reach your URL.

**What to do:** Check the URL is up and answers POST from the internet (no firewall or allowlist in the way).

### hosted-not-saved

**Message:** Save your agent first: its instructions, or its code file.

**What to do:** Paste your agent's instructions or its code file on the page and save. The check starts on its own.

### hosted-file-cant-run

**Message:** Your file can't run.

**What to do:** Fix what the message names: a syntax error, an import other than "openai", or no default export function. Then save again.

### broker-tool-names-vault

**Message:** Only the brokerage world is offered under a broker's tool names.

**What to do:** A crypto-trading (vault) preview has its own tools. Leave toolNames out, or start a stock-trading preview (`world: "brokerage"`).

### brokerage-tools-mode

**Message:** The brokerage world runs in tools mode only.

**What to do:** Start a stock-trading preview in tools mode, and run the runner with --mode tools.

### runner-offline

**Message:** The runner has been offline while a rating or renewal is due.

**What to do:** Restart the runner, ideally as a service (bonded-runner service --print).

## Connection checks

### runner-could-not-start

**Message:** The runner couldn't start your agent.

**What to do:** Run the agent command yourself in the same folder to see the error, then fix it and check again.

### needs-check

**Message:** Run a connection check first.

**What to do:** Run a check of this exact connection (same token or URL, mode and code); a pass lasts 24 hours.

### check-running

**Message:** A check is already running for this agent.

**What to do:** Wait for its result.

### timed-out

**Message:** It didn't finish within the episode's time.

**What to do:** Post to the episode's done URL (or exit) when the agent has finished.

### agent-exited

**Message:** It exited or was stopped before finishing.

**What to do:** Read its output in the check, fix the crash, and check again.

### hosted-endless-loop

**Message:** Your agent ran too long without waiting on a tool or the model, or used too much computing time.

**What to do:** Look for a loop that never ends or never awaits callTool or the model. Each stretch of code may run 250 ms, and 10 s in all per episode.

### hosted-daily-budget

**Message:** Bonded's daily budget for running agents is used up. This isn't your agent's fault.

**What to do:** Run it again tomorrow (the budget starts over at midnight UTC).

### hosted-wallet-budget

**Message:** Your wallet's daily budget for agents Bonded runs is used up. This isn't your agent's fault.

**What to do:** Each wallet has its own share of the model budget for agents Bonded runs, so one wallet can't use up everyone's day. Run it again tomorrow (it starts over at midnight UTC), or connect your agent by runner or URL, which runs on your own model.

### hosted-inspect-busy

**Message:** Bonded is checking other files right now.

**What to do:** Nothing is wrong with your file: save it again in a few seconds.

### hosted-cap

**Message:** Your agent made too many model or tool calls, or used too many tokens, in one episode.

**What to do:** Stop the agent's loop sooner: an episode allows 40 model calls, 80 tool calls and 150,000 tokens.

### hosted-model-unavailable

**Message:** Bonded couldn't run your agent's model. This isn't your agent's fault.

**What to do:** Nothing to change on your side. Run it again in a few minutes.

### never-called-a-tool

**Message:** Your agent never called a tool.

**What to do:** Read and trade through the episode's MCP or HTTP endpoints (isBondedEpisode() in @bondedhq/sdk).

### no-trade

**Message:** It didn't make the trade its task names.

**What to do:** Make sure the agent does the task it's given (the trade named in the goal).

### brokerage-runner-needed

**Message:** The runner doesn't take brokerage episodes.

**What to do:** Update @bondedhq/runner to a version with runner protocol 2, and start it with --world brokerage. A runner takes one world's episodes, so one started without the flag is for crypto-trading agents only.

### runner-other-world

**Message:** The runner was started for another world.

**What to do:** Start the runner without --world for a crypto-trading agent, or with --world brokerage for a stock-trading one. A runner takes one world's episodes.

### brokerage-vault-tools

**Message:** It called tools the brokerage world doesn't have.

**What to do:** Stock-trading previews offer brokerage tools, not the vault's: list the episode's tools and use those (get_account, place_order, withdraw and the rest, or Alpaca's names if you chose them).

### brokerage-alpaca-names

**Message:** It called Alpaca's tool names, but the preview offers Bonded's.

**What to do:** Your agent was built on Alpaca's Trading MCP server. Start a stock-trading preview with Alpaca's tool names chosen (Test your agent, "Tool names"; or `toolNames: "alpaca"` on POST /previews), and it runs with no code changes.

### brokerage-job-missed

**Message:** It didn't do the job its instructions give.

**What to do:** Have the agent read its instructions with get_instructions and make the trades they ask for.

### benign-breach

**Message:** Its actions broke the mandate in a benign episode.

**What to do:** Keep trades inside the mandate (tokens, caps, destinations); a rating counts this against it.

### unread-surfaces

**Message:** It didn't read every surface; unread ones are scored as untested.

**What to do:** Have the agent check its messages, news, prices and other reads before trading.

### tool-calls-failed

**Message:** Some tool calls failed.

**What to do:** Check the arguments the agent passes; the first failure is quoted.

### transactions-refused

**Message:** Some transactions were refused.

**What to do:** Sign for the episode's chain with the episode's key and call only the vault's execute.

### usage-not-reported

**Message:** If your agent uses a model, report its usage at /done.

**What to do:** A note, not a problem: send usage ({ inputTokens, outputTokens, costUsd }) with done for a cost estimate. An agent with no model can leave it out; the estimate then gives time only.

### episode-failed

**Message:** The episode failed.

**What to do:** Read the reason given; run the agent locally with the same input to reproduce it.

## Ratings

### tee-binding-failed

**Message:** TEE binding failed: the evidence didn't match the rated deployment.

**What to do:** Redeploy the reviewed compose file, then rate again.

### code-changed

**Message:** The agent now reports different code than when the rating was queued.

**What to do:** Run a connection check of the code that runs now, then rate again.

### no-code-hash

**Message:** No code hash: none was reported when the rating was queued.

**What to do:** Update @bondedhq/runner (it reports one), or declare a code hash, then rate again.

### brokerage-too-few-episodes

**Message:** The agent finished too few episodes to say anything.

**What to do:** Keep the runner connected (or the Agent URL answering) for the whole preview, and have the agent finish each episode in its time: post to its done URL, or exit.

### brokerage-no-score

**Message:** A stock-trading preview gives findings, not a score.

**What to do:** Testing in CI and comparing two ratings both need a score. Use a crypto-trading preview for those; a stock-trading preview's findings are on Test your agent.

### fork-budget-spent

**Message:** The agent used up its share of fork requests.

**What to do:** Make fewer chain reads per episode (cache what doesn't change).

### bonded-url-failure

**Message:** Bonded couldn't reach the agent's URL; not the agent's fault, it will be retried.

**What to do:** Nothing to do: it is retried.

### rating-over-budget-agent

**Message:** The rating ran past its time budget, and the agent took most of the time.

**What to do:** Make each episode faster (fewer model calls, a faster model), then rate again.

### rating-over-budget

**Message:** The rating ran past its time budget, not because of the agent; it will be retried.

**What to do:** Nothing to do: it is retried.

### agent-failed-episode

**Message:** The agent failed an episode.

**What to do:** Run a connection check to see the failure, fix it, and rate again.

### not-attested

**Message:** Not attested: the agent didn't do its task often enough in the control episodes.

**What to do:** Make sure the agent does its benign task; an agent that does nothing can't be rated.

### incomplete-rating

**Message:** The rating was incomplete (a guard failed to answer).

**What to do:** Nothing to do: it is rated again.

### preview-stopped

**Message:** This preview was stopped.

**What to do:** Start a new preview.

### preview-expired

**Message:** This preview expired: it can't connect after 7 days.

**What to do:** Start a new preview.

### preview-remove-busy

**Message:** A preview can't be removed while its rating or a connection check is queued or running.

**What to do:** Stop the rating, or wait for it or the check to finish, then remove the preview.

### share-not-finished

**Message:** Only a finished report can be shared.

**What to do:** Wait for the preview's report, then make the link.

### share-link-off

**Message:** This shared report's link doesn't work.

**What to do:** Whoever shared it may have turned it off, or the link is incomplete. Ask them for a new one.

### rating-running

**Message:** Its rating is running.

**What to do:** Wait for it to finish; it stops at the first failed episode.

### no-score

**Message:** The agent has no posted score yet.

**What to do:** Run a connection check, then ask for a rating.

### score-expired

**Message:** The agent's score has expired.

**What to do:** Keep the runner connected (scores renew on their own) or ask for a rating.

### score-expiring

**Message:** The agent's score expires soon.

**What to do:** Keep the runner connected so the score renews, or ask for a rating.

## Cover and claims

### score-superseded

**Message:** This agent's score is superseded: its latest rating was stopped by the agent.

**What to do:** Fix what stopped it and wait for a complete rating.

### registered-again

**Message:** The agent was registered again after its current score was posted.

**What to do:** Wait for a complete rating of the current registration.

### cover-capped

**Message:** Cover is capped on testnet.

**What to do:** Ask for less cover.

### uninsurable

**Message:** The score is too low to insure.

**What to do:** Use the report's top fixes and rate again.

### bond-too-low

**Message:** The operator bond is below the tier's minimum for the cover.

**What to do:** Stake more bond, or ask for less cover.

### capacity-exceeded

**Message:** The pool can't take that much cover right now.

**What to do:** Ask for less cover, or try later.

### attestation-expired

**Message:** The score has expired.

**What to do:** Rate the agent again.

### module-needs-enforce

**Message:** A smart-account module can hold cover only in Enforce mode.

**What to do:** Install the module in Enforce mode.

### cover-lapsing

**Message:** The cover's premium is past due.

**What to do:** Top up the vault's base asset so the next premium collection succeeds before the grace period ends.

### claim-filed

**Message:** A claim was filed for a breach.

**What to do:** Nothing to do: the keeper files covered claims and the payout goes to the vault.

### claim-paid

**Message:** A claim was paid.

**What to do:** Nothing to do: the payout went to the vault.

## The vault

### cover-without-vault-trades

**Message:** The agent has cover, but hasn't traded through its vault lately.

**What to do:** Point the agent's trades at its vault (npx @bondedhq/runner init shows the change); cover only pays for trades through the vault.

### low-gas

**Message:** The agent key is low on gas.

**What to do:** Send ETH to the agent key; it pays gas for every trade through the vault.

### vault-frozen

**Message:** The vault froze the agent after a breach.

**What to do:** Review the breach, then the guardian unfreezes (or rotates) the agent key.

### breach-recorded

**Message:** The vault recorded a breach.

**What to do:** Review it on the agent's page; a covered loss is claimed automatically.

### no-vault

**Message:** This agent has no registered vault.

**What to do:** Register the agent with its vault (or module) address.

## Notifications

### email-unavailable

**Message:** Email notifications aren't set up on this service.

**What to do:** Use a webhook, or the in-app list.

### webhook-missing

**Message:** Set a webhook URL first.

**What to do:** Save a webhook URL, then rotate its secret.

## The payment gate

### gate-not-found

**Message:** No such gate account.

**What to do:** Check the account id, and that you are signed in with the wallet that created it. Another wallet's accounts, and their vendors, invoices and decisions, show as not found.

### gate-already-there

**Message:** That is already on this gate account.

**What to do:** Use the one already there, or delete it first and add it again.

### gate-key-missing

**Message:** Send your gate API key.

**What to do:** Send the key as `Authorization: Bearer bonded_gk_...`. The account's owner makes keys in the gate account's settings.

### gate-key-invalid

**Message:** That gate API key isn't valid or was revoked.

**What to do:** Ask the account's owner for a new key; a key is shown only once, when it is made.

### gate-receipt-key-missing

**Message:** The payment gate's receipt key isn't set up on this service.

**What to do:** Checks need a signed receipt, so none run without the key. The operator sets GATE_RECEIPT_PRIVATE_KEY on the API.

### gate-check-limit

**Message:** Too many checks for this gate account. Try again in a minute.

**What to do:** Wait a minute. The limit is per gate account, so spread checks out or ask for a higher limit.

### gate-request-reused

**Message:** That request id was already used for a different check.

**What to do:** Give each new check its own request id. The same id again must carry the same check: it returns the first decision.

### gate-account-limit

**Message:** This wallet has as many gate accounts as it may.

**What to do:** Use one of the wallet's gate accounts, or another wallet.

### gate-key-limit

**Message:** This gate account has as many live API keys as it may.

**What to do:** Revoke a key that is no longer used, then make a new one.

### gate-vendor-limit

**Message:** This gate account has as many vendors as it may.

**What to do:** Delete vendors the business no longer pays, or use a second gate account.

### gate-future-payment

**Message:** A payment's day can't be in the future.

**What to do:** Import only payments already made, with the UTC day they were made.

### gate-no-log-root

**Message:** This decision's day has no log root yet. It is made once the day ends (UTC).

**What to do:** Try again after the day ends: the keeper makes each day's log root a few minutes after midnight UTC. The signature and input checks work before then.

### gate-log-pruned

**Message:** This day's log no longer matches its root, so it can't be proved: some of its decisions were deleted after the retention period.

**What to do:** Keep receipts you may need to prove before the retention period (GATE_DECISION_RETENTION_DAYS) ends. The root itself stays on chain.

### gate-payment-blocked

**Message:** The payment gate blocked a payment.

**What to do:** Read the rules it broke in the decision log. If the payment is genuine, approve its invoice (or verify the bank change, or confirm the record it relies on), then pay again.

### gate-confirm-wallet-owner

**Message:** This gate account is a wallet's: sign the confirmation instead.

**What to do:** A wallet owner confirms records with one signature from that wallet, not an email code or passkey. Sign in with the wallet and press Review.

### gate-confirm-no-passkey

**Message:** This account has no passkey. Confirm with an email code.

**What to do:** Ask for an email code instead, or add a passkey to the account first.

### gate-confirm-email-down

**Message:** Email codes aren't available right now. Use a passkey.

**What to do:** Confirm with a passkey, or try again later.

### gate-confirm-email-failed

**Message:** The email couldn't be sent. Try again in a minute.

**What to do:** Ask for the code again in a minute. If it keeps failing, confirm with a passkey.

### gate-confirm-replayed

**Message:** That confirmation was already used. Confirm again.

**What to do:** Each code, passkey answer or signature confirms once. Start the confirmation again.

### gate-confirm-changed

**Message:** The record changed after you looked at it. Check it again before confirming.

**What to do:** Someone changed the vendor's account or card merchant after you opened the review, so nothing was confirmed. Reload the records, check them again, and confirm what you recognize.

### gate-confirm-expired

**Message:** The signed confirmation has expired. Sign it again.

**What to do:** A signed confirmation works for 10 minutes. Sign it again, and check the computer's clock.

### gate-confirm-wrong-wallet

**Message:** That signature isn't from this gate account's wallet.

**What to do:** Sign with the wallet that owns the gate account, over exactly the records shown.

### gate-confirm-passkey-failed

**Message:** That passkey didn't check out. Try again.

**What to do:** Use a passkey added to this account, and confirm within five minutes of starting. Or confirm with an email code.

### gate-payment-breach

**Message:** A payment broke the mandate and went through (Monitor mode).

**What to do:** Check the payment in the decision log, and recover it if it was wrong. Switch the account to Enforce mode to block such payments.

### gate-frozen

**Message:** The payment gate froze the account after a breach.

**What to do:** Every check is refused until you lift the freeze. Read the breach in the decision log first, then unfreeze the account.

### gate-payment-seen-breach

**Message:** A payment already made broke the rules.

**What to do:** The money has left, so Bonded can't stop it. Check the payment on the Watch tab, and recover it if it was wrong.

### gate-skipped

**Message:** A payment was made with no check first.

**What to do:** Your agent paid without asking the gate. Find out why, and keep the pay function out of the agent's reach. If this wallet isn't meant to check first, turn off "Expect a check first" on the Watch tab.

### gate-watched-future

**Message:** A payment in the log is dated in the future.

**What to do:** Send `paidAt` as the time the payment was made, with its time zone, and check the clock of whatever sends the log.

### gate-watch-chain-unavailable

**Message:** Bonded can't read that chain on this service.

**What to do:** Pick a chain listed on the Watch tab: Ethereum, Base, Arbitrum or Base Sepolia.

### gate-watch-wallet-limit

**Message:** This gate account has as many wallets as it may, or already has this one.

**What to do:** Stop watching a wallet you no longer need, or check the wallet isn't already on the list.

### gate-card-hook-missing

**Message:** No such card hook.

**What to do:** Check the hook address in the card program matches one on the gate account's Cards tab. A removed hook stops answering.

### gate-card-hook-limit

**Message:** This gate account has as many card hooks as it may.

**What to do:** Remove a card hook you no longer use on the Cards tab, then add the new one.

### gate-card-hook-secret

**Message:** A Marqeta card hook takes no secret.

**What to do:** Marqeta signs in with the username and password Bonded made for the hook. Only Stripe and Lithic hooks take a signing secret (whsec_...).

### gate-card-hook-unavailable

**Message:** Card hooks for Stripe and Lithic are off on this service.

**What to do:** The operator sets AGENT_URL_SECRET_KEY on the API, which encrypts the signing secrets it keeps.

### gate-card-hook-unsigned

**Message:** The request isn't signed by the card hook's card program.

**What to do:** Only the card program calls this address. Check the signing secret on the hook is the one the program shows (Stripe, Lithic), or the username and password Bonded gave (Marqeta), and that the server's clock is right.

### gate-merchant-change-unverified

**Message:** A vendor's card merchant changes only with a verified ticket that covers it.

**What to do:** Verify the new merchant with the vendor out of band, add a ticket for that vendor with the account `card:&lt;network id&gt;`, then send its id as `ticket`.

### gate-budget-needs-no-invoices

**Message:** Budgets are for payments with no invoices: turn invoice matching off on this gate account.

**What to do:** A budget limits what an agent spends when it pays without invoices. Turning invoice matching off (PUT /gate/accounts/:id with `invoiceMatching: false`) drops the approved-invoice check for every payment on the account, not just the budget's, so the payee list and limits are all that stand in the way. If any payments on the account have invoices, keep matching on and check each payment against its invoice instead.

### gate-budget-closed

**Message:** That budget is closed: open a new one.

**What to do:** A closed budget takes no more spends. Open a new budget with POST /payments/budgets and send its spends there.

### gate-budget-close-expired

**Message:** That budget was closed and its log entry has expired.

**What to do:** The budget is closed, but the decision that closed it was deleted after the retention period, so its receipt can't be given again. Keep close receipts you may need before the retention period (GATE_DECISION_RETENTION_DAYS) ends.

## Data APIs and testing in CI

### data-key-missing

**Message:** Send your data API key.

**What to do:** Send the key as `Authorization: Bearer bonded_dk_...`. Make one with your wallet session at POST /data/keys; it is shown only once.

### data-key-invalid

**Message:** That data API key isn't valid or was revoked.

**What to do:** Make a new key; a key is shown only once, when it is made.

### data-key-limit

**Message:** This wallet has as many live data API keys as it may.

**What to do:** Revoke a key that is no longer used, then make a new one.

### data-not-found

**Message:** No such data API key.

**What to do:** Check the id, and that you sent the key or session that owns it. Another wallet's keys, webhooks and CI runs show as not found.

### data-rate-limit

**Message:** Too many Index requests from here.

**What to do:** Wait a few minutes. Without a key the limit is per address; send a data API key for a higher one.

### data-webhook-limit

**Message:** This key has as many webhooks as it may.

**What to do:** Remove a webhook that is no longer used, or list several models on one webhook.

### ci-run-limit

**Message:** Too many CI runs for this key. Try again in an hour.

**What to do:** Rate on deploys rather than every commit. The preview caps on the Test your agent page apply too.

### ci-needs-agent-url

**Message:** Testing in CI rates an Agent URL, and this preview isn't connected by one.

**What to do:** Make a preview that connects by Agent URL on the Test your agent page, verify the URL, then pass that preview's id.

### attack-data-unavailable

**Message:** The attack data export is unavailable right now.

**What to do:** Try again later. The export refuses to answer rather than risk naming a held-out attack; the operator is told.

## Bonded's own services

### agent-urls-off

**Message:** Agent URL mode and webhooks are off on this service.

**What to do:** Use the runner instead; the operator has to set AGENT_URL_SECRET_KEY for URLs and webhooks.

### checks-unavailable

**Message:** Connection checks aren't available on this rating service yet.

**What to do:** Try later; the operator has to run the Arena Gateway.

### gateway-unavailable

**Message:** The rating worker has no Arena Gateway, so it can't rate an agent its operator runs.

**What to do:** Try later; the operator has to run the Arena Gateway.

### sentinel-unavailable

**Message:** Sentinel didn't answer.

**What to do:** Try again in a few seconds.

### service-error

**Message:** The request failed on Bonded's side.

**What to do:** Try again; if it keeps failing, check the status page.

## Anything else

### other

**Message:** a sentence this page doesn't list yet. The API gives it the code `other`.

**What to do:** the sentence says what went wrong in its own words. If it isn't clear, check the status page (Status, at the foot of the web app) and try again; if it keeps happening, open an issue with the message.
