import { createServer } from "node:http";
import { parseEther, toHex } from "viem";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkWallets,
  config,
  grade,
  queueResult,
  walletsFromEnv,
  watchedFromEnv,
} from "./checks.mjs";

// anvil's first two public test keys.
const KEY_A = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const KEY_B = "59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";

describe("grade", () => {
  it("is ok at or above the minimum and low below it", () => {
    expect(grade(0.01, 0.01)).toBe("ok");
    expect(grade(0.5, 0.01)).toBe("ok");
    expect(grade(0.009, 0.01)).toBe("low");
  });
});

describe("walletsFromEnv", () => {
  it("merges roles that share a key and accepts keys without 0x", () => {
    const wallets = walletsFromEnv({
      KEEPER_KEY: KEY_A,
      DEPLOYER_PRIVATE_KEY: KEY_A,
      AGENT_KEY: KEY_B,
    });
    expect(wallets).toEqual([
      { address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266", roles: ["Keeper", "Deployer"] },
      { address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8", roles: ["Agent"] },
    ]);
  });

  it("skips blank and malformed keys", () => {
    expect(walletsFromEnv({ KEEPER_KEY: "", AGENT_KEY: "not-a-key" })).toEqual([]);
  });
});

describe("config", () => {
  it("uses defaults and lets .env override thresholds", () => {
    expect(config({}).minEth).toBe(0.01);
    expect(config({ OPS_MIN_ETH: "0.05", OPS_MIN_OPENROUTER_USD: "10" })).toMatchObject({
      minEth: 0.05,
      minOpenRouterUsd: 10,
    });
  });
});

describe("watchedFromEnv", () => {
  it("reads label=address pairs and skips malformed ones", () => {
    expect(
      watchedFromEnv({
        OPS_WATCH_ADDRESSES:
          "Keeper (Railway)=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266, bad=0x12,=0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
      }),
    ).toEqual([
      { label: "Keeper (Railway)", address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" },
    ]);
    expect(watchedFromEnv({})).toEqual([]);
  });
});

describe("queueResult", () => {
  const lane = { healthy: true, queued: 0, running: 0, oldestQueuedSeconds: null, staleRunning: 0 };

  it("is ok with nothing waiting", () => {
    expect(queueResult({ lanes: { check: lane, remote: lane } })).toMatchObject({
      status: "ok",
      value: "0 running, 0 waiting",
      detail: "Nothing waiting",
    });
  });

  it("is low when a job has waited over 30 minutes or lost its worker", () => {
    const waiting = { ...lane, queued: 2, running: 1, oldestQueuedSeconds: 2400 };
    expect(queueResult({ lanes: { remote: waiting } })).toMatchObject({
      status: "low",
      value: "1 running, 2 waiting",
    });
    expect(
      queueResult({ lanes: { remote: { ...lane, running: 1, staleRunning: 1 } } }).status,
    ).toBe("low");
  });
});

describe("checkWallets", () => {
  const WATCH =
    "Keeper=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266,Attester=0x70997970C51812dc3A010C7d01b50e0d17dc79C8,Gate anchor=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
  let server;

  // A stand-in RPC that counts the HTTP requests it gets and answers each with `answer`.
  async function rpc(answer) {
    const seen = { requests: 0, calls: 0 };
    server = createServer((req, res) => {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        seen.requests += 1;
        const body = JSON.parse(raw);
        seen.calls += Array.isArray(body) ? body.length : 1;
        answer(body, res);
      });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { seen, url: `http://127.0.0.1:${server.address().port}` };
  }

  afterEach(() => new Promise((resolve) => server.close(resolve)));

  it("reads every balance in one request", async () => {
    const balance = toHex(parseEther("0.05"));
    const { seen, url } = await rpc((body, res) => {
      const reply = (call) => ({ jsonrpc: "2.0", id: call.id, result: balance });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(Array.isArray(body) ? body.map(reply) : reply(body)));
    });
    const results = await checkWallets(
      { rpcUrl: url, minEth: 0.01 },
      { OPS_WATCH_ADDRESSES: WATCH },
    );
    expect(seen).toEqual({ requests: 1, calls: 3 });
    expect(results.map((r) => [r.name, r.status, r.value])).toEqual([
      ["Keeper", "ok", "0.0500 ETH"],
      ["Attester", "ok", "0.0500 ETH"],
      ["Gate anchor", "ok", "0.0500 ETH"],
    ]);
  });

  it("shows every wallet down together when the RPC refuses the request", async () => {
    const { url } = await rpc((_body, res) => res.writeHead(400).end("no"));
    const results = await checkWallets(
      { rpcUrl: url, minEth: 0.01 },
      { OPS_WATCH_ADDRESSES: WATCH },
    );
    expect(results.map((r) => [r.status, r.value])).toEqual([
      ["down", "RPC error"],
      ["down", "RPC error"],
      ["down", "RPC error"],
    ]);
  });
});
