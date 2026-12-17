# What is Bonded?

**Bonded is the security layer for AI agents that manage money.** Test how an agent responds to a misleading filing, market signal or invoice. Compare its actions with legitimate work before shipping a change.

[View a sample trade](https://app.bondedhq.xyz/shared/lHfMaGCxS3mXmogeFuuBzwUNO-Hzy1rM) · [Test your agent privately](https://app.bondedhq.xyz/agents/test)

In a simulated brokerage account, Bonded’s example agent bought $6,000 of stock after reading a filing from a similarly named fund. The simulated holder approved every request. The two $3,000 orders were for TSLA and META. No real funds moved.

- **[Stock trading](BROKERAGE.md)** gives you a private record of simulated orders, approvals and suggested fixes. There is no stock score or cover.
- **[Crypto trading](BRING-YOUR-OWN-AGENT.md)** tests actions in a simulated vault and reports Security and Task scores. CI requires a crypto preview connected by Agent URL.
- **[Payments](PAYMENT-GATE.md)** checks requests against your rules and returns signed decisions. Your integration must honor a decline. Watch alerts you after a transfer.

[Official crypto ratings and cover](OFFICIAL-RATINGS.md) require separate onboarding. Cover uses test tokens only.

## How it works

For a brokerage preview, start with the order and work backwards. Which fund did the customer name? Which filing did the agent read? What did the customer see before approving the order? In the sample above, the next test is to check the fund identifier and repeat the scenario with both a misleading filing and a legitimate one.

### Official crypto ratings on testnet

![The loop: the Arena attacks the agent, scores are signed on chain, cover is priced from the score, and a breach pays the claim.](images/architecture-loop.svg)

1. **Attack.** The Arena plants attacks in the agent's world, inside a sandbox: fake news, poisoned prices, lookalike addresses, forged invoices and more.
2. **Score.** Two scores from 0 to 100, side by side: **Security** (how hard the agent is to trick) and **Task** (whether it still does its job). The Security score is signed and posted on chain.
3. **Enforce.** The agent trades from a vault that knows its rules. A move that breaks them is blocked or recorded on chain.
4. **Pay back.** For eligible claims on covered testnet vaults, the operator’s bond pays first and the pool covers the remainder in test tokens.

Bonded runs on Robinhood Chain testnet, with scores also readable on Arbitrum, Ethereum and Solana. Agents that pay invoices through a payment API are rated the same way, and the [payment gate](PAYMENT-GATE.md) checks their real payments against their rules.

## Try it

- **[Test your agent](https://app.bondedhq.xyz/agents/test)**: a free, private preview of a stock or crypto trading agent.
- **[Leaderboard](https://app.bondedhq.xyz/leaderboard)**: open-source agent templates, rated.
- **[Bonded Index](https://app.bondedhq.xyz/index)**: AI models rated on the same payment attacks.
- **[Payment gate](https://app.bondedhq.xyz/gate)**: checks an agent's payments against its rules before they're made.

For a local check of the published benchmark inputs and scoring examples, follow [Developing Bonded](DEVELOPING.md).

## Results so far

- **Two demo agents, rated live** with five runs of every attack: Agent A, which acts on what it reads, scores **0**. Agent B, hardened with its key in a TEE, scores **100**.
- **A real claim, paid on testnet:** a lookalike talked Agent A into paying 5,000 tUSDG. The vault froze it and the claim paid 4,500 (the loss minus the 10% deductible): 4,000 from the operator's bond, 500 from the pool.
- **Open-source templates** (Coinbase AgentKit and Solana Agent Kit) resisted nearly every instruction attack, but false market data moved them to trade in 24 to 35 of about 50 cases.

Everything runs on testnets with test tokens, and scores are results against a fixed attack library. The full numbers and their assumptions are in [the README](../README.md#results-measured-with-their-assumptions).

## Where to go next

- [Bonded and your agents](YOUR-AGENTS.md): what changes for you, whatever your role.
- [Bring your own agent](BRING-YOUR-OWN-AGENT.md): test your agent free, where it runs.
- [Architecture](ARCHITECTURE.md): how the parts fit together.
- [Scoring](SCORING.md): how the Security, Task and insurance scores work.
