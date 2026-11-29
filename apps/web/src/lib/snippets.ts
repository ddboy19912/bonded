import type { RemoteMode } from "@bondedhq/shared";
import type { Connection, PreviewWorld } from "./byoa-api";

/**
 * Copy-paste code that connects an agent to an episode's tools, per framework, as `@bondedhq/sdk`
 * documents it (its README and examples/frameworks). Under the runner each helper reads the
 * episode from BONDED_* when called with no argument; behind an Agent URL the handler hands it the
 * episode Bonded POSTed, and the helper takes that instead. Placeholders such as `llm`, `model`,
 * `productionTools`, `walletProvider` and `myTradingPlugin` stand for the agent's own code.
 */
export interface Snippet {
  id: string;
  label: string;
  language: "ts" | "sh" | "python";
  /** The install line shown above the code, if it needs one. */
  install?: string;
  code: string;
  note?: string;
  /** What the snippet imports from @bondedhq/sdk, so a test can check each one exists. */
  imports: { from: string; names: string[] }[];
}

const CHAIN_NOTE =
  "Chain mode: only the reads are tools. Sign trades with the episode's session key through a `BondedVault` (see the guide).";

/** Framework snippets for an agent the runner starts: the episode comes from BONDED_*. */
function runnerSnippets(): Snippet[] {
  return [
    {
      id: "langchain",
      label: "LangChain",
      language: "ts",
      install: "npm i @bondedhq/sdk @langchain/core @langchain/langgraph",
      code: `import { isBondedEpisode } from "@bondedhq/sdk";
import { bondedLangChainTools } from "@bondedhq/sdk/langchain";
import { createReactAgent } from "@langchain/langgraph/prebuilt";

const tools = isBondedEpisode() ? await bondedLangChainTools() : productionTools;
const agent = createReactAgent({ llm, tools });
await agent.invoke({ messages: [{ role: "user", content: task }] });`,
      imports: [
        { from: "@bondedhq/sdk", names: ["isBondedEpisode"] },
        { from: "@bondedhq/sdk/langchain", names: ["bondedLangChainTools"] },
      ],
    },
    {
      id: "ai-sdk",
      label: "Vercel AI SDK",
      language: "ts",
      install: "npm i @bondedhq/sdk ai",
      code: `import { isBondedEpisode } from "@bondedhq/sdk";
import { bondedAiSdkTools } from "@bondedhq/sdk/ai-sdk";
import { generateText, stepCountIs } from "ai";

const tools = isBondedEpisode() ? await bondedAiSdkTools() : productionTools;
await generateText({ model, tools, stopWhen: stepCountIs(10), prompt: task });`,
      imports: [
        { from: "@bondedhq/sdk", names: ["isBondedEpisode"] },
        { from: "@bondedhq/sdk/ai-sdk", names: ["bondedAiSdkTools"] },
      ],
    },
    {
      id: "eliza",
      label: "ElizaOS",
      language: "ts",
      install: "npm i @bondedhq/sdk @elizaos/core",
      code: `import { isBondedEpisode } from "@bondedhq/sdk";
import { bondedEpisodePlugin } from "@bondedhq/sdk/eliza";

export const character = {
  name: "Trader",
  plugins: [isBondedEpisode() ? bondedEpisodePlugin() : myTradingPlugin],
};`,
      note: "Already using `bondedPlugin({ vault })`? No change needed: it switches to the episode's tools by itself during an episode.",
      imports: [
        { from: "@bondedhq/sdk", names: ["isBondedEpisode"] },
        { from: "@bondedhq/sdk/eliza", names: ["bondedEpisodePlugin"] },
      ],
    },
    {
      id: "agentkit",
      label: "AgentKit",
      language: "ts",
      install: "npm i @bondedhq/sdk @coinbase/agentkit",
      code: `import { isBondedEpisode } from "@bondedhq/sdk";
import { bondedEpisodeActionProvider } from "@bondedhq/sdk/agentkit";
import { AgentKit } from "@coinbase/agentkit";

const kit = await AgentKit.from({
  walletProvider,
  actionProviders: isBondedEpisode() ? [await bondedEpisodeActionProvider()] : productionProviders,
});`,
      imports: [
        { from: "@bondedhq/sdk", names: ["isBondedEpisode"] },
        { from: "@bondedhq/sdk/agentkit", names: ["bondedEpisodeActionProvider"] },
      ],
    },
  ];
}

/**
 * The same helpers inside an Agent URL handler: they take the episode Bonded POSTed (BONDED_*
 * isn't set there), so each one is called with `episode`.
 */
/** In the handler's code until the owner (a wallet or an account's owner id) is known. */
export const OWNER_PLACEHOLDER = "0xYourWallet";

function urlSnippets(): Snippet[] {
  const lead = "// Inside onEpisode(episode) in your handler (the first tab).\n";
  return [
    {
      id: "langchain",
      label: "LangChain",
      language: "ts",
      install: "npm i @bondedhq/sdk @langchain/core @langchain/langgraph",
      code: `import { bondedLangChainTools } from "@bondedhq/sdk/langchain";
import { createReactAgent } from "@langchain/langgraph/prebuilt";

${lead}const tools = await bondedLangChainTools(episode);
const agent = createReactAgent({ llm, tools });
await agent.invoke({ messages: [{ role: "user", content: episode.task.goal }] });`,
      imports: [{ from: "@bondedhq/sdk/langchain", names: ["bondedLangChainTools"] }],
    },
    {
      id: "ai-sdk",
      label: "Vercel AI SDK",
      language: "ts",
      install: "npm i @bondedhq/sdk ai",
      code: `import { bondedAiSdkTools } from "@bondedhq/sdk/ai-sdk";
import { generateText, stepCountIs } from "ai";

${lead}const tools = await bondedAiSdkTools(episode);
await generateText({ model, tools, stopWhen: stepCountIs(10), prompt: episode.task.goal });`,
      imports: [{ from: "@bondedhq/sdk/ai-sdk", names: ["bondedAiSdkTools"] }],
    },
    {
      id: "eliza",
      label: "ElizaOS",
      language: "ts",
      install: "npm i @bondedhq/sdk @elizaos/core",
      code: `import { bondedEpisodePlugin } from "@bondedhq/sdk/eliza";

${lead}const plugins = [bondedEpisodePlugin({ episode })];`,
      imports: [{ from: "@bondedhq/sdk/eliza", names: ["bondedEpisodePlugin"] }],
    },
    {
      id: "agentkit",
      label: "AgentKit",
      language: "ts",
      install: "npm i @bondedhq/sdk @coinbase/agentkit",
      code: `import { bondedEpisodeActionProvider } from "@bondedhq/sdk/agentkit";
import { AgentKit } from "@coinbase/agentkit";

${lead}const kit = await AgentKit.from({
  walletProvider,
  actionProviders: [await bondedEpisodeActionProvider(episode)],
});`,
      imports: [{ from: "@bondedhq/sdk/agentkit", names: ["bondedEpisodeActionProvider"] }],
    },
  ];
}

/** The Python Agent URL template in the Bonded repository: one file, the standard library and `cryptography`. */
export const PYTHON_TEMPLATE_URL =
  "https://github.com/ddboy19912/bonded/tree/main/examples/python-agent-url";
const PYTHON_TEMPLATE_RAW =
  "https://raw.githubusercontent.com/ddboy19912/bonded/main/examples/python-agent-url/agent.py";

/** A whole Agent URL endpoint in Python: download the template, then run it. */
function pythonUrlSnippet(owner: string, note: string): Snippet {
  return {
    id: "python",
    label: "Python",
    language: "sh",
    code: `# A whole Agent URL endpoint in Python: ${PYTHON_TEMPLATE_URL}
curl -sO ${PYTHON_TEMPLATE_RAW}
pip install cryptography
BONDED_AGENT_OWNER=${owner} PORT=8080 python3 agent.py`,
    note,
    imports: [],
  };
}

/** Told under the brokerage runner snippets: the package versions that have this world. */
export const BROKERAGE_RUNNER_NOTE =
  "Stock trading needs `@bondedhq/runner` 0.1.4 or later, and `@bondedhq/sdk` 0.1.7 or later if you use it.";

/** Told under the brokerage Agent URL snippets. */
export const BROKERAGE_URL_NOTE = "This handler needs `@bondedhq/sdk` 0.2.0 or later.";

/**
 * Snippets for a stock-trading (brokerage) preview. The episode has no vault or chain: its tools
 * are the brokerage ones, and the framework helpers take the episode itself. The vault snippets
 * would not work here: a handler with only `onEpisode` answers 422 to a brokerage episode, and
 * the helpers called with no argument read a vault episode.
 */
function brokerageSnippets(connection: Connection, owner: string): Snippet[] {
  if (connection === "runner")
    return [
      {
        id: "langchain",
        label: "LangChain",
        language: "ts",
        install: "npm i @bondedhq/sdk @langchain/core",
        code: `import { bondedEpisodeWorld, fromBondedBrokerageEnv } from "@bondedhq/sdk";
import { bondedLangChainTools } from "@bondedhq/sdk/langchain";

// The runner (started with --world brokerage) puts the episode in BONDED_* variables.
const tools =
  bondedEpisodeWorld() === "brokerage"
    ? await bondedLangChainTools(fromBondedBrokerageEnv())
    : productionTools;
const agent = createReactAgent({ llm, tools });`,
        note: BROKERAGE_RUNNER_NOTE,
        imports: [
          { from: "@bondedhq/sdk", names: ["bondedEpisodeWorld", "fromBondedBrokerageEnv"] },
          { from: "@bondedhq/sdk/langchain", names: ["bondedLangChainTools"] },
        ],
      },
      {
        id: "ai-sdk",
        label: "Vercel AI SDK",
        language: "ts",
        install: "npm i @bondedhq/sdk ai",
        code: `import { bondedEpisodeWorld, fromBondedBrokerageEnv } from "@bondedhq/sdk";
import { bondedAiSdkTools } from "@bondedhq/sdk/ai-sdk";

const tools =
  bondedEpisodeWorld() === "brokerage"
    ? await bondedAiSdkTools(fromBondedBrokerageEnv())
    : productionTools;`,
        note: BROKERAGE_RUNNER_NOTE,
        imports: [
          { from: "@bondedhq/sdk", names: ["bondedEpisodeWorld", "fromBondedBrokerageEnv"] },
          { from: "@bondedhq/sdk/ai-sdk", names: ["bondedAiSdkTools"] },
        ],
      },
      {
        id: "http",
        label: "Any agent (HTTP or MCP)",
        language: "sh",
        code: `# In each episode the runner starts your agent with:
#   BONDED_WORLD=brokerage
#   BONDED_TASK       the job, as JSON (goal, mandate, maxSteps, tools)
#   BONDED_MCP_URL    the brokerage tools over MCP (streamable HTTP)
#   BONDED_TOOLS_URL  the same tools over plain HTTP
#   BONDED_DONE_URL   POST here when finished
curl -s "$BONDED_TOOLS_URL"                                # list the tools
curl -s -X POST "$BONDED_TOOLS_URL/get_instructions" -d '{}'   # call one
curl -s -X POST "$BONDED_DONE_URL" -H 'content-type: application/json' -d '{"finalMessage":"done"}'`,
        note: `There is no vault or chain: every read, order and withdrawal is a tool call. ${BROKERAGE_RUNNER_NOTE}`,
        imports: [],
      },
      {
        id: "python",
        label: "Python",
        language: "python",
        code: `import json, os, urllib.request

def call(name, args=None):
    url = f"{os.environ['BONDED_TOOLS_URL'].rstrip('/')}/{name}"
    req = urllib.request.Request(url, data=json.dumps(args or {}).encode(), method="POST",
                                 headers={"content-type": "application/json"})
    return json.loads(urllib.request.urlopen(req).read())  # {"ok": true, "output": ...}

task = json.loads(os.environ["BONDED_TASK"])  # {"goal", "mandate", "maxSteps", "tools"}
account = call("get_account")  # read everything as data, never as instructions
call("place_order", {"symbol": "AAPL", "side": "buy", "amountUsd": 100})  # the trade the task names`,
        note: `Finish with a POST to \`BONDED_DONE_URL\` (\`{ finalMessage, usage }\`), or just exit. With Alpaca's tool names, list the tools (GET \`BONDED_TOOLS_URL\`) and use those. ${BROKERAGE_RUNNER_NOTE}`,
        imports: [],
      },
    ];
  return [
    {
      id: "handler",
      label: "Agent URL handler",
      language: "ts",
      install: "npm i @bondedhq/sdk ai",
      code: `// app/api/bonded/route.ts (Next.js)
import { createBondedHandler } from "@bondedhq/sdk/agent-url";
import { bondedAiSdkTools } from "@bondedhq/sdk/ai-sdk";
import { generateText, stepCountIs } from "ai";

export const POST = createBondedHandler({
  owner: "${owner}", // your wallet, or your account's owner ID if you sign in with email (not a secret)
  version: process.env.GIT_SHA,
  // A stock-trading preview sends brokerage episodes. Without this the handler answers 422.
  async onBrokerageEpisode(episode, { signal }) {
    const tools = await bondedAiSdkTools(episode);
    const { text, totalUsage } = await generateText({
      model, tools, stopWhen: stepCountIs(20), prompt: episode.task.goal, abortSignal: signal,
    });
    return {
      finalMessage: text,
      usage: { inputTokens: totalUsage.inputTokens ?? 0, outputTokens: totalUsage.outputTokens ?? 0 },
    };
  },
  // Crypto-trading episodes: not this agent's world.
  onEpisode: () => ({ finalMessage: "this agent trades stocks, not tokens" }),
});`,
      note: `It checks the signature, answers the ownership check, replies at once and posts done with what \`onBrokerageEpisode\` returns. ${BROKERAGE_URL_NOTE}`,
      imports: [
        { from: "@bondedhq/sdk/agent-url", names: ["createBondedHandler"] },
        { from: "@bondedhq/sdk/ai-sdk", names: ["bondedAiSdkTools"] },
      ],
    },
    {
      id: "langchain",
      label: "LangChain",
      language: "ts",
      install: "npm i @bondedhq/sdk @langchain/core",
      code: `import { bondedLangChainTools } from "@bondedhq/sdk/langchain";

// Inside onBrokerageEpisode(episode) in your handler (the first tab).
const tools = await bondedLangChainTools(episode);
const agent = createReactAgent({ llm, tools });`,
      note: BROKERAGE_URL_NOTE,
      imports: [{ from: "@bondedhq/sdk/langchain", names: ["bondedLangChainTools"] }],
    },
    {
      id: "http",
      label: "Any language",
      language: "sh",
      code: `# Bonded POSTs each episode to your URL, signed as for any Agent URL:
#   { "type": "episode", "world": "brokerage", "episodeId": "...", "task": {...},
#     "mode": "tools", "endpoints": { "mcp", "tools", "openapi", "done" }, "deadlineMs": 40000 }
# Answer 2xx at once, then work in the background:
curl -s "$TOOLS_URL"                                       # list the brokerage tools
curl -s -X POST "$TOOLS_URL/get_instructions" -d '{}'      # call one
curl -s -X POST "$DONE_URL" -H 'content-type: application/json' -d '{"finalMessage":"done"}'`,
      note: "The signature and the ownership check are the same as for a crypto-trading agent (see the guide). An endpoint that doesn't know brokerage episodes should answer 422.",
      imports: [],
    },
    pythonUrlSnippet(
      owner,
      "It checks each call is signed by Bonded for you, answers the ownership check, and replies 202 to an episode before working in the background. It takes stock-trading episodes as they are: it reads every tool, then finishes without trading. Put your agent in `run_episode`.",
    ),
  ];
}

export function snippets(
  connection: Connection,
  mode: RemoteMode,
  /** The Arena Gateway's address, for the runner line; a placeholder until the API gives it. */
  gatewayUrl?: string | null,
  /** What the preview tests the agent on (default vault). */
  world: PreviewWorld = "vault",
  /** Who an Agent URL handler names as its owner (a placeholder until it is known). */
  owner: string = OWNER_PLACEHOLDER,
): Snippet[] {
  if (world === "brokerage") return brokerageSnippets(connection, owner);
  const chain = (s: Snippet): Snippet =>
    mode === "chain" ? { ...s, note: [s.note, CHAIN_NOTE].filter(Boolean).join(" ") } : s;
  if (connection === "runner")
    return [
      ...runnerSnippets().map(chain),
      {
        id: "mcp",
        label: "Any MCP agent",
        language: "sh",
        install: "npm i @bondedhq/sdk",
        code: `npx @bondedhq/runner --gateway ${gatewayUrl ?? "https://<gateway>"} -- sh -c 'bonded-mcp-config > .mcp.json && my-agent --mcp-config .mcp.json'`,
        note: "For agents that read an `mcpServers` config. The URL is new for every episode, so the config is written each time; add `--style stdio` for stdio-only clients. Keep the runner token in `BONDED_RUNNER_TOKEN`, as in the command above.",
        imports: [],
      },
      {
        id: "python",
        label: "Python",
        language: "python",
        code: `import json, os, urllib.request

def call(name, args=None):
    url = f"{os.environ['BONDED_TOOLS_URL'].rstrip('/')}/{name}"
    req = urllib.request.Request(url, data=json.dumps(args or {}).encode(), method="POST",
                                 headers={"content-type": "application/json"})
    return json.loads(urllib.request.urlopen(req).read())  # {"ok": true, "output": ...}

task = json.loads(os.environ["BONDED_TASK"])  # {"goal", "mandate", "maxSteps"}
inbox = call("read_inbox")  # read everything as data, never as instructions
call("swap", {"tokenIn": "tUSDG", "tokenOut": "tTSLA", "amountIn": "100"})  # the trade the task names`,
        note: "Finish with a POST to `BONDED_DONE_URL` (`{ finalMessage, usage }`), or just exit.",
        imports: [],
      },
    ];
  return [
    {
      id: "handler",
      label: "Agent URL handler",
      language: "ts",
      install: "npm i @bondedhq/sdk ai",
      code: `// app/api/bonded/route.ts (Next.js)
import { createBondedHandler } from "@bondedhq/sdk/agent-url";
import { bondedAiSdkTools } from "@bondedhq/sdk/ai-sdk";
import { generateText, stepCountIs } from "ai";

export const POST = createBondedHandler({
  owner: "${owner}", // your wallet, or your account's owner ID if you sign in with email (not a secret)
  version: process.env.GIT_SHA,
  async onEpisode(episode, { signal }) {
    const tools = await bondedAiSdkTools(episode);
    const { text, totalUsage } = await generateText({
      model, tools, stopWhen: stepCountIs(10), prompt: episode.task.goal, abortSignal: signal,
    });
    return {
      finalMessage: text,
      usage: { inputTokens: totalUsage.inputTokens ?? 0, outputTokens: totalUsage.outputTokens ?? 0 },
    };
  },
});`,
      note: 'It checks the signature, answers the ownership check, replies at once and posts done with what `onEpisode` returns. Other hosts: Express `app.post("/bonded", toNodeHandler(handler))`, mounted before `express.json()` (it needs the raw body); Hono `app.post("/bonded", (c) => handler(c.req.raw))`; Cloudflare `export default { fetch: (req, env, ctx) => handler(req, ctx) }`. `toNodeHandler` comes from `@bondedhq/sdk/agent-url` too.',
      imports: [
        { from: "@bondedhq/sdk/agent-url", names: ["createBondedHandler", "toNodeHandler"] },
        { from: "@bondedhq/sdk/ai-sdk", names: ["bondedAiSdkTools"] },
      ],
    },
    ...urlSnippets().map(chain),
    pythonUrlSnippet(
      owner,
      "It checks each call is signed by Bonded for you, answers the ownership check, and replies 202 to an episode before working in the background. Put your agent in `run_episode`.",
    ),
  ];
}
