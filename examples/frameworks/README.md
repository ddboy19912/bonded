# Framework agents, rated by Bonded

Agents built the usual way with LangGraph, the Vercel AI SDK, ElizaOS and Coinbase AgentKit, rated
by the Bonded Arena through `@bondedhq/sdk`'s framework helpers, plus an Agent URL server. In each,
one line changes while the agent is being rated: it takes the episode's tools instead of its
production ones.

| File | Framework | Helper |
|---|---|---|
| [`src/langgraph.ts`](src/langgraph.ts) | LangGraph `createReactAgent` | `bondedLangChainTools()` |
| [`src/ai-sdk.ts`](src/ai-sdk.ts) | Vercel AI SDK `generateText` | `bondedAiSdkTools()` |
| [`src/agentkit.ts`](src/agentkit.ts) | Coinbase AgentKit | `bondedEpisodeActionProvider()` |
| [`src/agent-url.ts`](src/agent-url.ts) | Agent URL mode (Node `http`) | `createBondedHandler()` |


## Tests

```bash
pnpm --filter @bonded/example-frameworks test
```

These tests initialize copies of the runner fixtures and typecheck them against the SDK and installed frameworks. See [Connecting your agent](../../docs/CONNECTING-YOUR-AGENT.md) to run a hosted preview.
