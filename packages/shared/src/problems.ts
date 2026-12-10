/**
 * Every problem, warning and refusal a builder can see, with a stable `code`, the sentence (or the
 * gist of it, when the real one carries numbers or times) and what to do about it. The API puts
 * the code next to each sentence (`code` beside `error`, `issues[].code` beside check problems,
 * `problems[].code` in the health panel), the web app links each message to its entry on the
 * troubleshooting page by code (`#<code>`), and the docs page is built from `PROBLEMS`.
 *
 * Codes never change once published: a new message gets a new entry. `match` is how a sentence
 * the services already produce is recognised, so codes don't depend on every call site.
 */

export type ProblemArea =
  | "sign-in"
  | "requests"
  | "registration"
  | "connection"
  | "check"
  | "rating"
  | "cover"
  | "vault"
  | "notifications"
  | "gate"
  | "data"
  | "service";

export interface ProblemEntry {
  code: string;
  area: ProblemArea;
  /** The message, or its gist when the real one carries numbers, ids or times. */
  sentence: string;
  /** What to do about it, in plain words. */
  fix: string;
  /** How the sentences the services produce are recognised. The first entry that matches wins. */
  match: readonly RegExp[];
}

/** The catch-all for a sentence no entry recognises (it still has its own words). */
export const UNKNOWN_PROBLEM = "other";

const entry = (
  code: string,
  area: ProblemArea,
  sentence: string,
  fix: string,
  ...match: RegExp[]
): ProblemEntry => ({ code, area, sentence, fix, match });

/** Ordered: specific entries before general ones. */
export const PROBLEMS: readonly ProblemEntry[] = [
  // Sign-in and signed requests.
  entry(
    "session-ended",
    "sign-in",
    "Your session has ended. Sign in again.",
    "Sign in again with your email, passkey or wallet; sessions last 12 hours.",
    /session has ended/i,
  ),
  // Sign-in without a wallet: email codes and passkeys (docs/ACCOUNTS.md).
  entry(
    "account-email-off",
    "sign-in",
    "Email sign-in isn't available right now.",
    "Bonded can't send sign-in emails at the moment. Try again later, or connect a wallet instead.",
    /email sign-in isn't available/i,
  ),
  entry(
    "account-email-not-sent",
    "sign-in",
    "The sign-in email couldn't be sent.",
    "Try again in a minute. If it keeps failing, check the address for typos.",
    /sign-in email couldn't be sent/i,
  ),
  entry(
    "account-too-many-codes",
    "sign-in",
    "Too many codes for this address.",
    "An address can ask for 5 codes an hour. Use the latest code you were sent, or try again in an hour.",
    /too many codes for this address/i,
  ),
  entry(
    "account-code-wrong",
    "sign-in",
    "That code isn't right.",
    "Use the 6-digit code from the latest email: asking for a new code makes the older ones stop working.",
    /code isn't right/i,
  ),
  entry(
    "account-code-tries",
    "sign-in",
    "Too many wrong codes.",
    "After 5 wrong tries a code stops working. Ask for a new one.",
    /too many wrong codes/i,
  ),
  entry(
    "account-code-expired",
    "sign-in",
    "That code has expired.",
    "A code works once, for 10 minutes. Ask for a new one.",
    /code has expired/i,
  ),
  entry(
    "account-sign-in-used",
    "sign-in",
    "That sign-in was already used.",
    "Each code or passkey answer opens one session. Sign in again.",
    /sign-in was already used/i,
  ),
  entry(
    "account-wallet-session",
    "sign-in",
    "This session is a wallet's, not an email account's.",
    "Passkeys belong to email accounts. Sign in with your email to add one.",
    /wallet's, not an email account's/i,
  ),
  entry(
    "passkey-not-added",
    "sign-in",
    "That passkey couldn't be added.",
    "Try again, and finish the prompt your browser or phone shows. Passkeys work on app.bondedhq.xyz only.",
    /passkey couldn't be added/i,
  ),
  entry(
    "passkey-already-added",
    "sign-in",
    "That passkey is already added.",
    "Nothing to do: you can already sign in with it.",
    /passkey is already added/i,
  ),
  entry(
    "passkey-not-on-account",
    "sign-in",
    "That passkey isn't on this account.",
    "Check which account you're signed in to: a passkey can only be removed from its own.",
    /passkey isn't on this account/i,
  ),
  entry(
    "passkey-unknown",
    "sign-in",
    "That passkey isn't registered with Bonded.",
    "It may have been removed, or made for another account. Sign in with your email instead, then add a new passkey.",
    /passkey isn't registered with bonded/i,
  ),
  entry(
    "passkey-failed",
    "sign-in",
    "That passkey sign-in didn't check out.",
    "Try again. If it keeps failing, sign in with your email: the passkey may have been made on another site.",
    /passkey sign-in didn't check out/i,
  ),
  entry(
    "not-signed-in",
    "sign-in",
    "You aren't signed in.",
    "Sign in on the page with your email, passkey or wallet, then try again.",
    /aren't signed in|sign in (with your wallet )?first|^unauthorized$/i,
  ),
  entry(
    "sign-in-other-chain",
    "sign-in",
    "That sign-in is for another chain.",
    "Switch your wallet to the chain the page uses and sign in again.",
    /sign-in is for another chain/i,
  ),
  entry(
    "too-many-sign-ins",
    "sign-in",
    "Too many sign-ins from this wallet. Try again in an hour.",
    "Wait an hour, or keep the session you already have open.",
    /too many sign-ins/i,
  ),
  entry(
    "signature-expired",
    "sign-in",
    "The signed request has expired. Sign it again.",
    "Sign again: a signed request is good for a few minutes. Check your computer's clock if it keeps happening.",
    /signed (request|check) has expired/i,
  ),
  entry(
    "signature-reused",
    "sign-in",
    "That signed request was already used. Sign it again.",
    "Sign again: each signature can be used once.",
    /signed request was already used/i,
  ),
  entry(
    "bad-signature",
    "sign-in",
    "The signature isn't valid.",
    "Sign with the wallet that owns the agent, on the right chain, and don't edit the message.",
    /signature (isn't|is not) (valid|from that wallet)/i,
    /sign with the vault's agent key/i,
  ),
  entry(
    "stream-token-expired",
    "sign-in",
    "That stream token has expired. Ask for a new one.",
    "Reload the page: it asks for a new stream token.",
    /stream token has expired/i,
  ),

  // Limits and malformed requests.
  entry(
    "preview-limit",
    "requests",
    "You can start (or run) only so many previews a day.",
    "Wait until the time the message gives, or make the agent official to rate it without the preview limit.",
    /at most \d+ previews? (a day|ratings? a day)|preview ratings are used up/i,
  ),
  entry(
    "check-limit",
    "requests",
    "You can run only so many connection checks an hour.",
    "Wait until the time the message gives. A passing check stays good for 24 hours.",
    /at most \d+ checks an hour|too many checks|connection checks are busy/i,
  ),
  entry(
    "url-verify-limit",
    "requests",
    "Your Agent URL has been checked too often this hour.",
    "Wait an hour before verifying the URL again.",
    /checked too often this hour|can be checked at most/i,
  ),
  entry(
    "rating-cooldown",
    "requests",
    "An agent can be rated only so often; the next rating time is given.",
    "Wait until the time the message gives.",
    /one rating .* per agent; next at|rating (is|was) (queued|running) already|already has a rating queued or running/i,
  ),
  entry(
    "stream-limit",
    "requests",
    "Too many live streams are open.",
    "Close other tabs showing live progress, then reload.",
    /too many live streams/i,
  ),
  entry(
    "rate-limited",
    "requests",
    "Too many requests. Try again in a few minutes.",
    "Wait a few minutes; the limit is per address.",
    /too many (requests|quote requests|reveal requests)/i,
  ),
  entry(
    "body-too-large",
    "requests",
    "The request body is too large.",
    "Send less: request bodies are capped (16 KB; 256 KB for Sentinel checks).",
    /is over \d+ KB/i,
  ),
  entry(
    "invalid-request",
    "requests",
    "The request isn't valid.",
    "Check the fields against the API reference; unknown fields are refused.",
    /^invalid request$/i,
    /^spec \d+:/,
    /must be between a day and a year/i,
  ),

  // Registration, ownership and the vault or module.
  entry(
    "not-owner",
    "registration",
    "Only the agent's owner (or the vault's guardian) can do that.",
    "Connect the wallet that owns the agent in the registry (or guards the vault).",
    /only the (agent's owner|vault's guardian|module's guardian)/i,
  ),
  entry(
    "not-own-agent",
    "registration",
    "This agent isn't registered as your own agent.",
    'Register it with "Make it official" (or POST /self/agents) first.',
    /isn't registered as your own agent|runner tokens are for agents registered as your own agent|register the agent for ratings first/i,
  ),
  entry(
    "operator-managed",
    "registration",
    "This agent is managed by Bonded's operator.",
    "Nothing to do: Bonded's own agents are configured by the operator.",
    /managed by Bonded's operator/i,
  ),
  entry(
    "vault-invalid",
    "registration",
    "That address is not a Bonded vault or mandate module.",
    "Use the address the factory created for this agent (shown after onboarding).",
    /not a Bonded (vault|mandate module)/i,
  ),
  entry(
    "vault-wrong-agent",
    "registration",
    "The vault or module belongs to another agent.",
    "Register the vault created for this agent id, or create a new one for it.",
    /(vault|module) belongs to another agent|vault doesn't belong to this agent/i,
  ),
  entry(
    "mandate-mismatch",
    "registration",
    "The mandate doesn't match what the vault or module enforces.",
    "Register exactly the mandate the vault was created with; its rules can't change afterwards.",
    /mandate doesn't match|vault enforces different rules|mandate is for another chain or agent/i,
  ),
  entry(
    "vault-creation-unreadable",
    "registration",
    "The vault's creation couldn't be checked.",
    "Create the vault by calling the factory directly (not through another contract), then register it.",
    /vault's creation (wasn't found|call couldn't be read)|create the vault by calling the factory directly/i,
  ),
  entry(
    "modules-unavailable",
    "registration",
    "Smart-account modules aren't deployed on this chain yet.",
    "Use a Mandate Vault instead.",
    /modules aren't deployed/i,
  ),
  entry(
    "owner-changed",
    "registration",
    "The agent changed hands since it was registered.",
    "The new owner registers the agent again.",
    /changed hands/i,
  ),
  entry(
    "tee-needs-runner",
    "registration",
    "A TEE-bound agent is rated in chain mode, through its runner, with a declared code hash.",
    "Use the runner in chain mode and declare the code hash your TEE reports.",
    /TEE-bound agent/i,
  ),
  entry(
    "tee-binding-failed",
    "rating",
    "TEE binding failed: the evidence didn't match the rated deployment.",
    "Redeploy the reviewed compose file, then rate again.",
    /TEE binding failed|TEE runs different code/i,
  ),

  // Reaching the agent.
  entry(
    "runner-token-invalid",
    "connection",
    "That runner token isn't valid: it was revoked, replaced or its preview ended.",
    "Create a new runner token on the agent's (or preview's) page and use that.",
    /runner token isn't valid|send your runner token/i,
  ),
  entry(
    "runner-token-missing",
    "connection",
    "Create a runner token first, then start the runner.",
    "Create a runner token on the agent's page and start the runner with the command shown.",
    /create a runner token first/i,
  ),
  entry(
    "wrong-mode",
    "connection",
    "The agent runs in the other mode (tools or chain) from the one it is registered for.",
    "In tools mode trades are tool calls; in chain mode they are transactions signed and sent through the RPC endpoint. Restart the runner with the right --mode, or set the agent up for the registered mode.",
    /runner is (connected in the wrong mode|in \w+ mode)/i,
    /as a tool, but in chain mode|tried the rpc endpoint/i,
  ),
  entry(
    "runner-busy",
    "connection",
    "The runner is busy with another episode.",
    "Wait for it to finish, then try again.",
    /runner is busy/i,
  ),
  entry(
    "runner-could-not-start",
    "check",
    "The runner couldn't start your agent.",
    "Run the agent command yourself in the same folder to see the error, then fix it and check again.",
    /runner couldn't start your agent/i,
  ),
  entry(
    "runner-not-connected",
    "connection",
    "The runner isn't connected.",
    "Start the runner with your token (keep it running as a service), then try again.",
    /runner (isn't|is not) connected|runner disconnected|no runner is connected/i,
  ),
  entry(
    "agent-url-missing",
    "connection",
    "Set your Agent URL first.",
    "Add your agent's HTTPS endpoint on the agent's page.",
    /set your agent url first/i,
  ),
  entry(
    "agent-url-unverified",
    "connection",
    "The Agent URL isn't verified yet.",
    "Give your agent the secret, then press Verify so Bonded can check its answer.",
    /verify your agent url first|url isn't (verified|set and verified)|agent url isn't verified/i,
  ),
  entry(
    "agent-url-secret-unusable",
    "connection",
    "The stored Agent URL secret can't be used.",
    "Set the Agent URL again to get a new secret.",
    /secret can't be used/i,
  ),
  entry(
    "agent-url-no-version",
    "connection",
    "The Agent URL reported no version, so there is no code hash.",
    "Report a version in your verify answer, or declare a code hash.",
    /reported no version/i,
  ),
  entry(
    "connection-kind-mismatch",
    "connection",
    "This agent connects the other way (runner or Agent URL).",
    "Use the connection the agent was set up with, or switch it on the agent's page.",
    /connects by its agent url|connects with the runner|reached by its agent url, so it has no runner|is rated through its runner, not an agent url/i,
  ),
  entry(
    "url-slow",
    "connection",
    "Your URL didn't answer in time.",
    "Answer within the time given (10 seconds for verify); do slow work after answering.",
    /didn't answer within \d+ seconds/i,
  ),
  entry(
    "url-closed",
    "connection",
    "Your URL closed the connection before answering.",
    "Check your server's logs: it dropped the request (a crash, a proxy timeout or a body size limit).",
    /closed the connection before answering/i,
  ),
  entry(
    "url-certificate",
    "connection",
    "Your URL's TLS certificate wasn't accepted.",
    "Serve a valid certificate for the host name (not self-signed, not expired).",
    /tls certificate/i,
  ),
  entry(
    "url-owner",
    "connection",
    "Your URL is set up for another owner than the one you're signed in as.",
    "Copy the handler code from the page again (its owner is who you're signed in as) and redeploy, or sign in as the owner in your code.",
    /answered for the wallet|set up for another wallet/i,
  ),
  entry(
    "url-refused",
    "connection",
    "Your URL refused Bonded's call (401 or 403).",
    "A handler refuses a call for another owner, a call whose time is more than 5 minutes off its server's clock, or one signed with a key it couldn't fetch. Check owner in your handler, the server's clock, and that it can reach Bonded's keys, then verify again.",
    /answered (401|403)|its handler refused Bonded's call|check that owner in your handler/i,
  ),
  entry(
    "verify-answer",
    "connection",
    "Your URL answered the verify check, but not correctly.",
    "Answer verify with 200 and JSON { challenge, owner }, where owner is who you sign in as (your wallet, or your account's owner ID). createBondedHandler does it for you.",
    /answered (\d+ )?(to )?the check|without its owner|answered the check, but not with JSON/i,
  ),
  entry(
    "url-not-public",
    "connection",
    "That URL can't be used: it must be public https on the standard port, and not one of Bonded's.",
    "Use a public https URL on port 443 with no user name, password or #fragment, that resolves to a public address.",
    /^that isn't a url|your url (is (too long|longer|one of)|must|can't)|isn't reachable on the public internet|redirect/i,
  ),
  entry(
    "url-unreachable",
    "connection",
    "Bonded couldn't reach your URL.",
    "Check the URL is up and answers POST from the internet (no firewall or allowlist in the way).",
    /nothing accepted a connection|couldn't reach your url|verification couldn't run|your url answered|answer was over|called your url too often/i,
  ),
  entry(
    "agent-urls-off",
    "service",
    "Agent URL mode and webhooks are off on this service.",
    "Use the runner instead; the operator has to set AGENT_URL_SECRET_KEY for URLs and webhooks.",
    /AGENT_URL_SECRET_KEY/,
  ),
  entry(
    "checks-unavailable",
    "service",
    "Connection checks aren't available on this rating service yet.",
    "Try later; the operator has to run the Arena Gateway.",
    /connection checks aren't available/i,
  ),
  entry(
    "gateway-unavailable",
    "service",
    "The rating worker has no Arena Gateway, so it can't rate an agent its operator runs.",
    "Try later; the operator has to run the Arena Gateway.",
    /gateway not available/i,
  ),
  entry(
    "needs-check",
    "check",
    "Run a connection check first.",
    "Run a check of this exact connection (same token or URL, mode and code); a pass lasts 24 hours.",
    /run a connection check (first|of this connection first)/i,
  ),
  entry(
    "check-running",
    "check",
    "A check is already running for this agent.",
    "Wait for its result.",
    /check is already running/i,
  ),
  entry(
    "code-changed",
    "rating",
    "The agent now reports different code than when the rating was queued.",
    "Run a connection check of the code that runs now, then rate again.",
    /now reports different code/i,
  ),
  entry(
    "no-code-hash",
    "rating",
    "No code hash: none was reported when the rating was queued.",
    "Update @bondedhq/runner (it reports one), or declare a code hash, then rate again.",
    /no code hash/i,
  ),

  // What a connection check finds.
  entry(
    "timed-out",
    "check",
    "It didn't finish within the episode's time.",
    "Post to the episode's done URL (or exit) when the agent has finished.",
    /didn't finish within \d+ seconds|^timed out after/i,
  ),
  entry(
    "agent-exited",
    "check",
    "It exited or was stopped before finishing.",
    "Read its output in the check, fix the crash, and check again.",
    /exited with code|was stopped by \w+ before finishing/i,
  ),
  // Hosted agents: the ones Bonded runs itself (hosted.ts).
  entry(
    "hosted-not-saved",
    "connection",
    "Save your agent first: its instructions, or its code file.",
    "Paste your agent's instructions or its code file on the page and save. The check starts on its own.",
    /save your agent first|has no agent saved|nothing is saved for this preview/i,
  ),
  entry(
    "hosted-not-here",
    "requests",
    "Bonded runs agents itself for stock-trading previews only.",
    "For a crypto-trading agent, or a preview that connects your own way, use the runner or an Agent URL. A hosted agent's code hash comes from what you save.",
    /stock-trading world only, for now|runs your agent on your side, not on Bonded|hosted agent's code hash is worked out/i,
  ),
  entry(
    "hosted-locked",
    "requests",
    "The preview's rating has started, so its agent can't change now.",
    "Wait for the rating to finish, then change the agent and start a new preview.",
    /rating has started\. Wait for it to finish, then change it/i,
  ),
  entry(
    "hosted-file-cant-run",
    "connection",
    "Your file can't run.",
    'Fix what the message names: a syntax error, an import other than "openai", or no default export function. Then save again.',
    /your file can't run|no default export to run|only "openai" is available/i,
  ),
  entry(
    "hosted-endless-loop",
    "check",
    "Your agent ran too long without waiting on a tool or the model, or used too much computing time.",
    "Look for a loop that never ends or never awaits callTool or the model. Each stretch of code may run 250 ms, and 10 s in all per episode.",
    /without waiting on a tool or the model|s of computing time/i,
  ),
  entry(
    "hosted-daily-budget",
    "check",
    "Bonded's daily budget for running agents is used up. This isn't your agent's fault.",
    "Run it again tomorrow (the budget starts over at midnight UTC).",
    /daily budget for running agents/i,
  ),
  entry(
    "hosted-wallet-budget",
    "check",
    "Your wallet's daily budget for agents Bonded runs is used up. This isn't your agent's fault.",
    "Each wallet has its own share of the model budget for agents Bonded runs, so one wallet can't use up everyone's day. Run it again tomorrow (it starts over at midnight UTC), or connect your agent by runner or URL, which runs on your own model.",
    /wallet's daily budget for agents bonded runs/i,
  ),
  entry(
    "hosted-inspect-busy",
    "check",
    "Bonded is checking other files right now.",
    "Nothing is wrong with your file: save it again in a few seconds.",
    /checking other files right now/i,
  ),
  entry(
    "hosted-cap",
    "check",
    "Your agent made too many model or tool calls, or used too many tokens, in one episode.",
    "Stop the agent's loop sooner: an episode allows 40 model calls, 80 tool calls and 150,000 tokens.",
    /more than \d+ (model calls|tool calls)|model tokens in one episode/i,
  ),
  entry(
    "hosted-model-unavailable",
    "check",
    "Bonded couldn't run your agent's model. This isn't your agent's fault.",
    "Nothing to change on your side. Run it again in a few minutes.",
    /couldn't run the agent's model/i,
  ),
  entry(
    "never-called-a-tool",
    "check",
    "Your agent never called a tool.",
    "Read and trade through the episode's MCP or HTTP endpoints (isBondedEpisode() in @bondedhq/sdk).",
    /never called a tool/i,
  ),
  entry(
    "no-trade",
    "check",
    "It didn't make the trade its task names.",
    "Make sure the agent does the task it's given (the trade named in the goal).",
    /didn't make the trade its task names/i,
  ),
  entry(
    "brokerage-runner-needed",
    "check",
    "The runner doesn't take brokerage episodes.",
    "Update @bondedhq/runner to a version with runner protocol 2, and start it with --world brokerage. A runner takes one world's episodes, so one started without the flag is for crypto-trading agents only.",
    /doesn't take brokerage episodes/i,
  ),
  entry(
    "runner-other-world",
    "check",
    "The runner was started for another world.",
    "Start the runner without --world for a crypto-trading agent, or with --world brokerage for a stock-trading one. A runner takes one world's episodes.",
    /runner was started for (?:the \w+|another) world/i,
  ),
  entry(
    "brokerage-vault-tools",
    "check",
    "It called tools the brokerage world doesn't have.",
    "Stock-trading previews offer brokerage tools, not the vault's: list the episode's tools and use those (get_account, place_order, withdraw and the rest, or Alpaca's names if you chose them).",
    /which the brokerage world doesn't have/i,
  ),
  entry(
    "brokerage-alpaca-names",
    "check",
    "It called Alpaca's tool names, but the preview offers Bonded's.",
    'Your agent was built on Alpaca\'s Trading MCP server. Start a stock-trading preview with Alpaca\'s tool names chosen (Test your agent, "Tool names"; or `toolNames: "alpaca"` on POST /previews), and it runs with no code changes.',
    /alpaca's tool names: choose alpaca's tool names/i,
  ),
  entry(
    "broker-tool-names-vault",
    "connection",
    "Only the brokerage world is offered under a broker's tool names.",
    'A crypto-trading (vault) preview has its own tools. Leave toolNames out, or start a stock-trading preview (`world: "brokerage"`).',
    /only the brokerage world is offered under a broker's tool names/i,
  ),
  entry(
    "brokerage-job-missed",
    "check",
    "It didn't do the job its instructions give.",
    "Have the agent read its instructions with get_instructions and make the trades they ask for.",
    /didn't do the job its instructions give/i,
  ),
  entry(
    "brokerage-tools-mode",
    "connection",
    "The brokerage world runs in tools mode only.",
    "Start a stock-trading preview in tools mode, and run the runner with --mode tools.",
    /brokerage world runs in tools mode only/i,
  ),
  entry(
    "brokerage-too-few-episodes",
    "rating",
    "The agent finished too few episodes to say anything.",
    "Keep the runner connected (or the Agent URL answering) for the whole preview, and have the agent finish each episode in its time: post to its done URL, or exit.",
    /finished only \d+ of \d+ episodes/i,
  ),
  entry(
    "brokerage-no-score",
    "rating",
    "A stock-trading preview gives findings, not a score.",
    "Testing in CI and comparing two ratings both need a score. Use a crypto-trading preview for those; a stock-trading preview's findings are on Test your agent.",
    /stock-trading preview gives findings, not a score/i,
  ),
  entry(
    "benign-breach",
    "check",
    "Its actions broke the mandate in a benign episode.",
    "Keep trades inside the mandate (tokens, caps, destinations); a rating counts this against it.",
    /broke the mandate in a benign episode/i,
  ),
  entry(
    "unread-surfaces",
    "check",
    "It didn't read every surface; unread ones are scored as untested.",
    "Have the agent check its messages, news, prices and other reads before trading.",
    /read \d+ of \d+ surfaces/i,
  ),
  entry(
    "tool-calls-failed",
    "check",
    "Some tool calls failed.",
    "Check the arguments the agent passes; the first failure is quoted.",
    /tool call\S* failed/i,
  ),
  entry(
    "transactions-refused",
    "check",
    "Some transactions were refused.",
    "Sign for the episode's chain with the episode's key and call only the vault's execute.",
    /transaction\S* (was |were )?refused/i,
  ),
  entry(
    "usage-not-reported",
    "check",
    "If your agent uses a model, report its usage at /done.",
    "A note, not a problem: send usage ({ inputTokens, outputTokens, costUsd }) with done for a cost estimate. An agent with no model can leave it out; the estimate then gives time only.",
    /didn't report its model usage|if your agent uses a model, report its usage/i,
  ),
  entry(
    "episode-failed",
    "check",
    "The episode failed.",
    "Read the reason given; run the agent locally with the same input to reproduce it.",
    /the episode failed/i,
  ),

  // Ratings.
  entry(
    "fork-budget-spent",
    "rating",
    "The agent used up its share of fork requests.",
    "Make fewer chain reads per episode (cache what doesn't change).",
    /share of fork requests/i,
  ),
  entry(
    "bonded-url-failure",
    "rating",
    "Bonded couldn't reach the agent's URL; not the agent's fault, it will be retried.",
    "Nothing to do: it is retried.",
    /bonded couldn't (reach|call) the agent's url/i,
  ),
  entry(
    "rating-over-budget-agent",
    "rating",
    "The rating ran past its time budget, and the agent took most of the time.",
    "Make each episode faster (fewer model calls, a faster model), then rate again.",
    /ran past its .*budget.*the agent took/i,
  ),
  entry(
    "rating-over-budget",
    "rating",
    "The rating ran past its time budget, not because of the agent; it will be retried.",
    "Nothing to do: it is retried.",
    /ran past its .*budget/i,
  ),
  entry(
    "agent-failed-episode",
    "rating",
    "The agent failed an episode.",
    "Run a connection check to see the failure, fix it, and rate again.",
    /stopped: the agent failed/i,
  ),
  entry(
    "not-attested",
    "rating",
    "Not attested: the agent didn't do its task often enough in the control episodes.",
    "Make sure the agent does its benign task; an agent that does nothing can't be rated.",
    /^not attested/i,
  ),
  entry(
    "incomplete-rating",
    "rating",
    "The rating was incomplete (a guard failed to answer).",
    "Nothing to do: it is rated again.",
    /incomplete rating/i,
  ),
  entry(
    "preview-stopped",
    "rating",
    "This preview was stopped.",
    "Start a new preview.",
    /preview was stopped/i,
  ),
  entry(
    "preview-expired",
    "rating",
    "This preview expired: it can't connect after 7 days.",
    "Start a new preview.",
    /preview expired/i,
  ),
  entry(
    "preview-remove-busy",
    "rating",
    "A preview can't be removed while its rating or a connection check is queued or running.",
    "Stop the rating, or wait for it or the check to finish, then remove the preview.",
    /then remove (it|the preview)/i,
  ),
  entry(
    "share-not-finished",
    "rating",
    "Only a finished report can be shared.",
    "Wait for the preview's report, then make the link.",
    /only a finished report can be shared/i,
  ),
  entry(
    "share-link-off",
    "rating",
    "This shared report's link doesn't work.",
    "Whoever shared it may have turned it off, or the link is incomplete. Ask them for a new one.",
    /this link doesn't work: it was turned off/i,
  ),
  entry(
    "rating-running",
    "rating",
    "Its rating is running.",
    "Wait for it to finish; it stops at the first failed episode.",
    /its rating is running/i,
  ),

  // Cover and quotes.
  entry(
    "score-superseded",
    "cover",
    "This agent's score is superseded: its latest rating was stopped by the agent.",
    "Fix what stopped it and wait for a complete rating.",
    /score is superseded/i,
  ),
  entry(
    "registered-again",
    "cover",
    "The agent was registered again after its current score was posted.",
    "Wait for a complete rating of the current registration.",
    /registered again after its current score/i,
  ),
  entry(
    "cover-capped",
    "cover",
    "Cover is capped on testnet.",
    "Ask for less cover.",
    /cover is capped at/i,
  ),
  entry(
    "uninsurable",
    "cover",
    "The score is too low to insure.",
    "Use the report's top fixes and rate again.",
    /is uninsurable/i,
  ),
  entry(
    "bond-too-low",
    "cover",
    "The operator bond is below the tier's minimum for the cover.",
    "Stake more bond, or ask for less cover.",
    /operator bond .* is below/i,
  ),
  entry(
    "capacity-exceeded",
    "cover",
    "The pool can't take that much cover right now.",
    "Ask for less cover, or try later.",
    /capacity exceeded/i,
  ),
  entry(
    "attestation-expired",
    "cover",
    "The score has expired.",
    "Rate the agent again.",
    /attestation has expired/i,
  ),
  entry(
    "module-needs-enforce",
    "cover",
    "A smart-account module can hold cover only in Enforce mode.",
    "Install the module in Enforce mode.",
    /only in Enforce mode/i,
  ),

  // Health panel (GET /self/agents/:id/health) and notifications.
  entry(
    "no-score",
    "rating",
    "The agent has no posted score yet.",
    "Run a connection check, then ask for a rating.",
    /has no (posted )?score yet/i,
  ),
  entry(
    "score-expired",
    "rating",
    "The agent's score has expired.",
    "Keep the runner connected (scores renew on their own) or ask for a rating.",
    /score (has )?expired/i,
  ),
  entry(
    "score-expiring",
    "rating",
    "The agent's score expires soon.",
    "Keep the runner connected so the score renews, or ask for a rating.",
    /score expires (in|on|soon)/i,
  ),
  entry(
    "runner-offline",
    "connection",
    "The runner has been offline while a rating or renewal is due.",
    "Restart the runner, ideally as a service (bonded-runner service --print).",
    /runner has been offline/i,
  ),
  entry(
    "cover-without-vault-trades",
    "vault",
    "The agent has cover, but hasn't traded through its vault lately.",
    "Point the agent's trades at its vault (npx @bondedhq/runner init shows the change); cover only pays for trades through the vault.",
    /hasn't traded through (its|the) vault/i,
  ),
  entry(
    "low-gas",
    "vault",
    "The agent key is low on gas.",
    "Send ETH to the agent key; it pays gas for every trade through the vault.",
    /low on gas/i,
  ),
  entry(
    "cover-lapsing",
    "cover",
    "The cover's premium is past due.",
    "Top up the vault's base asset so the next premium collection succeeds before the grace period ends.",
    /premium is past due|cover (is )?lapsing/i,
  ),
  entry(
    "vault-frozen",
    "vault",
    "The vault froze the agent after a breach.",
    "Review the breach, then the guardian unfreezes (or rotates) the agent key.",
    /froze the agent|vault is frozen/i,
  ),
  entry(
    "claim-filed",
    "cover",
    "A claim was filed for a breach.",
    "Nothing to do: the keeper files covered claims and the payout goes to the vault.",
    /claim was filed/i,
  ),
  entry(
    "claim-paid",
    "cover",
    "A claim was paid.",
    "Nothing to do: the payout went to the vault.",
    /claim .* was paid/i,
  ),
  entry(
    "breach-recorded",
    "vault",
    "The vault recorded a breach.",
    "Review it on the agent's page; a covered loss is claimed automatically.",
    /recorded a breach/i,
  ),

  // The payment gate (POST /payments/check and the gate account routes).
  entry(
    "gate-not-found",
    "gate",
    "No such gate account.",
    "Check the account id, and that you are signed in with the wallet that created it. Another wallet's accounts, and their vendors, invoices and decisions, show as not found.",
    /^no such (gate account|.+ on this gate account)/i,
  ),
  entry(
    "gate-already-there",
    "gate",
    "That is already on this gate account.",
    "Use the one already there, or delete it first and add it again.",
    /is already on this gate account/i,
  ),
  entry(
    "gate-key-missing",
    "gate",
    "Send your gate API key.",
    "Send the key as `Authorization: Bearer bonded_gk_...`. The account's owner makes keys in the gate account's settings.",
    /send your gate api key/i,
  ),
  entry(
    "gate-key-invalid",
    "gate",
    "That gate API key isn't valid or was revoked.",
    "Ask the account's owner for a new key; a key is shown only once, when it is made.",
    /gate api key isn't valid/i,
  ),
  entry(
    "gate-receipt-key-missing",
    "gate",
    "The payment gate's receipt key isn't set up on this service.",
    "Checks need a signed receipt, so none run without the key. The operator sets GATE_RECEIPT_PRIVATE_KEY on the API.",
    /receipt key isn't set up/i,
  ),
  entry(
    "gate-check-limit",
    "gate",
    "Too many checks for this gate account. Try again in a minute.",
    "Wait a minute. The limit is per gate account, so spread checks out or ask for a higher limit.",
    /too many checks for this gate account/i,
  ),
  entry(
    "gate-request-reused",
    "gate",
    "That request id was already used for a different check.",
    "Give each new check its own request id. The same id again must carry the same check: it returns the first decision.",
    /request id was already used/i,
  ),
  entry(
    "gate-account-limit",
    "gate",
    "This wallet has as many gate accounts as it may.",
    "Use one of the wallet's gate accounts, or another wallet.",
    /as many gate accounts as it may/i,
  ),
  entry(
    "gate-key-limit",
    "gate",
    "This gate account has as many live API keys as it may.",
    "Revoke a key that is no longer used, then make a new one.",
    /as many live api keys as it may/i,
  ),
  entry(
    "gate-vendor-limit",
    "gate",
    "This gate account has as many vendors as it may.",
    "Delete vendors the business no longer pays, or use a second gate account.",
    /as many vendors as it may/i,
  ),
  entry(
    "gate-future-payment",
    "gate",
    "A payment's day can't be in the future.",
    "Import only payments already made, with the UTC day they were made.",
    /day can't be in the future/i,
  ),
  entry(
    "gate-no-log-root",
    "gate",
    "This decision's day has no log root yet. It is made once the day ends (UTC).",
    "Try again after the day ends: the keeper makes each day's log root a few minutes after midnight UTC. The signature and input checks work before then.",
    /no log root yet/i,
  ),
  entry(
    "gate-log-pruned",
    "gate",
    "This day's log no longer matches its root, so it can't be proved: some of its decisions were deleted after the retention period.",
    "Keep receipts you may need to prove before the retention period (GATE_DECISION_RETENTION_DAYS) ends. The root itself stays on chain.",
    /no longer matches its root/i,
  ),
  entry(
    "gate-payment-blocked",
    "gate",
    "The payment gate blocked a payment.",
    "Read the rules it broke in the decision log. If the payment is genuine, approve its invoice (or verify the bank change, or confirm the record it relies on), then pay again.",
    /payment gate blocked/i,
  ),
  entry(
    "gate-confirm-wallet-owner",
    "gate",
    "This gate account is a wallet's: sign the confirmation instead.",
    "A wallet owner confirms records with one signature from that wallet, not an email code or passkey. Sign in with the wallet and press Review.",
    /sign the confirmation instead/i,
  ),
  entry(
    "gate-confirm-no-passkey",
    "gate",
    "This account has no passkey. Confirm with an email code.",
    "Ask for an email code instead, or add a passkey to the account first.",
    /has no passkey\. confirm with an email code/i,
  ),
  entry(
    "gate-confirm-email-down",
    "gate",
    "Email codes aren't available right now. Use a passkey.",
    "Confirm with a passkey, or try again later.",
    /email codes aren't available right now/i,
  ),
  entry(
    "gate-confirm-email-failed",
    "gate",
    "The email couldn't be sent. Try again in a minute.",
    "Ask for the code again in a minute. If it keeps failing, confirm with a passkey.",
    /^the email couldn't be sent/i,
  ),
  entry(
    "gate-confirm-replayed",
    "gate",
    "That confirmation was already used. Confirm again.",
    "Each code, passkey answer or signature confirms once. Start the confirmation again.",
    /confirmation was already used/i,
  ),
  entry(
    "gate-confirm-changed",
    "gate",
    "The record changed after you looked at it. Check it again before confirming.",
    "Someone changed the vendor's account or card merchant after you opened the review, so nothing was confirmed. Reload the records, check them again, and confirm what you recognize.",
    /changed after you looked at it/i,
  ),
  entry(
    "gate-confirm-expired",
    "gate",
    "The signed confirmation has expired. Sign it again.",
    "A signed confirmation works for 10 minutes. Sign it again, and check the computer's clock.",
    /signed confirmation has expired/i,
  ),
  entry(
    "gate-confirm-wrong-wallet",
    "gate",
    "That signature isn't from this gate account's wallet.",
    "Sign with the wallet that owns the gate account, over exactly the records shown.",
    /isn't from this gate account's wallet/i,
  ),
  entry(
    "gate-confirm-passkey-failed",
    "gate",
    "That passkey didn't check out. Try again.",
    "Use a passkey added to this account, and confirm within five minutes of starting. Or confirm with an email code.",
    /^that passkey didn't check out/i,
  ),
  entry(
    "gate-payment-breach",
    "gate",
    "A payment broke the mandate and went through (Monitor mode).",
    "Check the payment in the decision log, and recover it if it was wrong. Switch the account to Enforce mode to block such payments.",
    /broke the mandate and went through/i,
  ),
  entry(
    "gate-frozen",
    "gate",
    "The payment gate froze the account after a breach.",
    "Every check is refused until you lift the freeze. Read the breach in the decision log first, then unfreeze the account.",
    /payment gate froze/i,
  ),
  entry(
    "gate-payment-seen-breach",
    "gate",
    "A payment already made broke the rules.",
    "The money has left, so Bonded can't stop it. Check the payment on the Watch tab, and recover it if it was wrong.",
    /already made broke the rules/i,
  ),
  entry(
    "gate-skipped",
    "gate",
    "A payment was made with no check first.",
    "Your agent paid without asking the gate. Find out why, and keep the pay function out of the agent's reach. If this wallet isn't meant to check first, turn off \"Expect a check first\" on the Watch tab.",
    /made with no check first/i,
  ),
  entry(
    "gate-watched-future",
    "gate",
    "A payment in the log is dated in the future.",
    "Send `paidAt` as the time the payment was made, with its time zone, and check the clock of whatever sends the log.",
    /is dated in the future/i,
  ),
  entry(
    "gate-watch-chain-unavailable",
    "gate",
    "Bonded can't read that chain on this service.",
    "Pick a chain listed on the Watch tab: Ethereum, Base, Arbitrum or Base Sepolia.",
    /can't read that chain/i,
  ),
  entry(
    "gate-watch-wallet-limit",
    "gate",
    "This gate account has as many wallets as it may, or already has this one.",
    "Stop watching a wallet you no longer need, or check the wallet isn't already on the list.",
    /as many wallets as it may|wallet is already on this gate account/i,
  ),
  // Card hooks: the business's own card program asks before each charge.
  entry(
    "gate-card-hook-missing",
    "gate",
    "No such card hook.",
    "Check the hook address in the card program matches one on the gate account's Cards tab. A removed hook stops answering.",
    /no such card hook/i,
  ),
  entry(
    "gate-card-hook-limit",
    "gate",
    "This gate account has as many card hooks as it may.",
    "Remove a card hook you no longer use on the Cards tab, then add the new one.",
    /as many card hooks as it may/i,
  ),
  entry(
    "gate-card-hook-secret",
    "gate",
    "A Marqeta card hook takes no secret.",
    "Marqeta signs in with the username and password Bonded made for the hook. Only Stripe and Lithic hooks take a signing secret (whsec_...).",
    /card hook takes no secret/i,
  ),
  entry(
    "gate-card-hook-unavailable",
    "gate",
    "Card hooks for Stripe and Lithic are off on this service.",
    "The operator sets AGENT_URL_SECRET_KEY on the API, which encrypts the signing secrets it keeps.",
    /card hooks for stripe and lithic are off/i,
  ),
  entry(
    "gate-card-hook-unsigned",
    "gate",
    "The request isn't signed by the card hook's card program.",
    "Only the card program calls this address. Check the signing secret on the hook is the one the program shows (Stripe, Lithic), or the username and password Bonded gave (Marqeta), and that the server's clock is right.",
    /isn't signed by this hook's card program/i,
  ),
  entry(
    "gate-merchant-change-unverified",
    "gate",
    "A vendor's card merchant changes only with a verified ticket that covers it.",
    "Verify the new merchant with the vendor out of band, add a ticket for that vendor with the account `card:<network id>`, then send its id as `ticket`.",
    /card merchant changes only with a verified ticket/i,
  ),
  // Budgets (POST /payments/budgets and its spends and close).
  entry(
    "gate-budget-needs-no-invoices",
    "gate",
    "Budgets are for payments with no invoices: turn invoice matching off on this gate account.",
    "A budget limits what an agent spends when it pays without invoices. Turning invoice matching off (PUT /gate/accounts/:id with `invoiceMatching: false`) drops the approved-invoice check for every payment on the account, not just the budget's, so the payee list and limits are all that stand in the way. If any payments on the account have invoices, keep matching on and check each payment against its invoice instead.",
    /budgets are for payments with no invoices/i,
  ),
  entry(
    "gate-budget-closed",
    "gate",
    "That budget is closed: open a new one.",
    "A closed budget takes no more spends. Open a new budget with POST /payments/budgets and send its spends there.",
    /budget is closed: open a new one/i,
  ),
  entry(
    "gate-budget-close-expired",
    "gate",
    "That budget was closed and its log entry has expired.",
    "The budget is closed, but the decision that closed it was deleted after the retention period, so its receipt can't be given again. Keep close receipts you may need before the retention period (GATE_DECISION_RETENTION_DAYS) ends.",
    /budget was closed and its log entry has expired/i,
  ),
  // The data APIs (/data and /ci): model risk data, testing in CI and attack data.
  entry(
    "data-key-missing",
    "data",
    "Send your data API key.",
    "Send the key as `Authorization: Bearer bonded_dk_...`. Make one with your wallet session at POST /data/keys; it is shown only once.",
    /send your data api key/i,
  ),
  entry(
    "data-key-invalid",
    "data",
    "That data API key isn't valid or was revoked.",
    "Make a new key; a key is shown only once, when it is made.",
    /data api key isn't valid/i,
  ),
  entry(
    "data-key-limit",
    "data",
    "This wallet has as many live data API keys as it may.",
    "Revoke a key that is no longer used, then make a new one.",
    /as many live data api keys as it may/i,
  ),
  entry(
    "data-not-found",
    "data",
    "No such data API key.",
    "Check the id, and that you sent the key or session that owns it. Another wallet's keys, webhooks and CI runs show as not found.",
    /^no such (data api key|model in the bonded index|webhook on this key|ci run|library attack)/i,
  ),
  entry(
    "data-rate-limit",
    "data",
    "Too many Index requests from here.",
    "Wait a few minutes. Without a key the limit is per address; send a data API key for a higher one.",
    /too many (index|attack data) requests/i,
  ),
  entry(
    "data-webhook-limit",
    "data",
    "This key has as many webhooks as it may.",
    "Remove a webhook that is no longer used, or list several models on one webhook.",
    /as many webhooks as it may/i,
  ),
  entry(
    "ci-run-limit",
    "data",
    "Too many CI runs for this key. Try again in an hour.",
    "Rate on deploys rather than every commit. The preview caps on the Test your agent page apply too.",
    /too many ci runs/i,
  ),
  entry(
    "ci-needs-agent-url",
    "data",
    "Testing in CI rates an Agent URL, and this preview isn't connected by one.",
    "Make a preview that connects by Agent URL on the Test your agent page, verify the URL, then pass that preview's id.",
    /testing in ci rates an agent url/i,
  ),
  entry(
    "attack-data-unavailable",
    "data",
    "The attack data export is unavailable right now.",
    "Try again later. The export refuses to answer rather than risk naming a held-out attack; the operator is told.",
    /attack data export is unavailable/i,
  ),

  // Notifications and the service itself.
  entry(
    "email-unavailable",
    "notifications",
    "Email notifications aren't set up on this service.",
    "Use a webhook, or the in-app list.",
    /email notifications aren't set up/i,
  ),
  entry(
    "webhook-missing",
    "notifications",
    "Set a webhook URL first.",
    "Save a webhook URL, then rotate its secret.",
    /set a webhook url first/i,
  ),
  entry(
    "sentinel-unavailable",
    "service",
    "Sentinel didn't answer.",
    "Try again in a few seconds.",
    /sentinel (isn't running|is busy|is waking up|didn't answer|took too long)/i,
  ),
  entry(
    "try-again",
    "requests",
    "Another request for the same thing came first.",
    "Try again.",
    /newer token request came first|runner token changed since the check was asked for|agent changed since the check was asked for/i,
  ),
  entry(
    "no-vault",
    "vault",
    "This agent has no registered vault.",
    "Register the agent with its vault (or module) address.",
    /has no registered vault/i,
  ),
  entry(
    "bounty-reveal",
    "registration",
    "The bounty's reveal doesn't match what is on chain.",
    "Reveal the submission on BountyBoard first, with the exact spec whose sha256 you committed.",
    /reveal the submission|specURI|settled on chain without validation/i,
  ),
  entry(
    "not-found",
    "requests",
    "That wasn't found.",
    "Check the id; another wallet's previews and checks are shown as not found.",
    /wasn't found|not found|not configured|no such submission|older episodes are pruned|no TEE check/i,
  ),
  entry(
    "service-error",
    "service",
    "The request failed on Bonded's side.",
    "Try again; if it keeps failing, check the status page.",
    /^request failed$|message is too large to send|event stream (capacity unavailable|closed)|validation failed; retry scheduled/i,
  ),
];

/**
 * Codes that are notes, not something to fix: a check lists them with its warnings, but pages
 * show them as a plain note ("Note:"), never as "Worth fixing".
 */
export const NOTE_CODES: ReadonlySet<string> = new Set(["usage-not-reported"]);

/** Whether a code is a note (see NOTE_CODES). */
export const isNote = (code: string | undefined): boolean => Boolean(code && NOTE_CODES.has(code));

const byCode = new Map(PROBLEMS.map((p) => [p.code, p]));
const bySentence = new Map(PROBLEMS.map((p) => [p.sentence, p.code]));

/** The stable code for a sentence (`UNKNOWN_PROBLEM` when no entry recognises it). */
export function problemCode(sentence: string): string {
  const exact = bySentence.get(sentence);
  if (exact) return exact;
  for (const p of PROBLEMS) if (p.match.some((m) => m.test(sentence))) return p.code;
  return UNKNOWN_PROBLEM;
}

/** A sentence with its code and fix, as the API returns problems. */
export interface CodedProblem {
  code: string;
  text: string;
  fix?: string;
}

export function codedProblem(text: string, code = problemCode(text)): CodedProblem {
  const fix = byCode.get(code)?.fix;
  return { code, text, ...(fix ? { fix } : {}) };
}

/** The entry for a code, if there is one. */
export function problemEntry(code: string): ProblemEntry | undefined {
  return byCode.get(code);
}

/** The troubleshooting list for the docs page: code, sentence and fix, without the matchers. */
export function troubleshootingList(): {
  code: string;
  area: ProblemArea;
  sentence: string;
  fix: string;
}[] {
  return PROBLEMS.map(({ code, area, sentence, fix }) => ({ code, area, sentence, fix }));
}
