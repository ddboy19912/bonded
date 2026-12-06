import { describe, expect, it } from "vitest";
import type { Database } from "@bonded/db";
import type { ServiceChain } from "@bonded/keeper";
import { createApi } from "../src/index.js";

const hash = (b: string) => `0x${b.repeat(32)}`;

function pngDimensions(buf: Buffer): { width: number; height: number } {
  // PNG signature (8 bytes) + IHDR length (4) + "IHDR" (4) + width (4) + height (4).
  expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(buf.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function makeApp(opts?: {
  sharedRows?: Record<string, { world: string; id: string; report: unknown; created_at: Date }>;
  attestationRows?: Record<string, { signed: unknown; report: unknown }>;
  onchainScores?: Record<
    string,
    {
      score: number;
      securityScore: number;
      expectedLossBps: number;
      issuedAt: bigint;
      reportHash?: string;
    }
  >;
}) {
  const db = {
    pool: {
      query: async (sql: string, params?: unknown[]) => {
        if (sql.includes("FROM previews")) {
          const token = String(params?.[0] ?? "");
          const row = opts?.sharedRows?.[token];
          return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
        }
        if (sql.includes("FROM attestations")) {
          const agentKey = String(params?.[0] ?? "");
          const row = opts?.attestationRows?.[agentKey];
          return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
        }
        return { rows: [], rowCount: 0 };
      },
    },
  } as unknown as Database;

  const chain = {
    deployment: { chainId: 46630, registry: "0x0000000000000000000000000000000000000001" },
    read: {
      readContract: async ({ args }: { args: [bigint] }) => {
        const s = opts?.onchainScores?.[args[0].toString()];
        if (!s) throw new Error("not found");
        return s;
      },
    },
  } as unknown as ServiceChain;

  return createApi({
    db,
    chain,
    attesterKey: hash("11") as `0x${string}`,
    apiToken: "test-api-token-at-least-24-characters",
  });
}

describe("dynamic OG cards and crawler meta tags", () => {
  it("serves dynamic OG meta tags and a 1200x630 PNG for /index/:slug", async () => {
    const app = makeApp();

    const metaRes = await app.request("/og/meta/index/claude-opus-5-5");
    expect(metaRes.status).toBe(200);
    expect(metaRes.headers.get("content-type")).toContain("text/html");
    const html = await metaRes.text();
    expect(html).toContain("Claude Opus 5.5");
    expect(html).toContain("Security 0");
    expect(html).toContain("Task 80");
    expect(html).toContain("loss per 1,000 runs");
    expect(html).toContain(
      'property="og:image" content="https://app.bondedhq.xyz/og/index/claude-opus-5-5.png"',
    );
    expect(html).toContain('name="twitter:card" content="summary_large_image"');

    // View query parameter propagates to the OG image and changes the score.
    const msgRes = await app.request("/og/meta/index/claude-opus-5-5?view=messages");
    expect(msgRes.status).toBe(200);
    const msgHtml = await msgRes.text();
    expect(msgHtml).toContain("Message attacks");
    expect(msgHtml).toContain("/og/index/claude-opus-5-5.png?view=messages");

    const pngRes = await app.request("/og/index/claude-opus-5-5.png");
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers.get("content-type")).toBe("image/png");
    const buf = Buffer.from(await pngRes.arrayBuffer());
    expect(pngDimensions(buf)).toEqual({ width: 1200, height: 630 });

    const older = await app.request("/og/meta/index/muse-spark-1.3");
    expect(await older.text()).toContain("Security unscored");
    const missingMeta = await app.request("/og/meta/index/not-a-real-model");
    expect(missingMeta.status).toBe(404);
    const missingPng = await app.request("/og/index/not-a-real-model.png");
    expect(missingPng.status).toBe(404);
  });

  it("serves dynamic OG meta tags and PNG for /index", async () => {
    const app = makeApp();

    const metaRes = await app.request("/og/meta/index");
    expect(metaRes.status).toBe(200);
    const html = await metaRes.text();
    expect(html).toContain("Bonded Index");
    expect(html).toContain('property="og:image" content="https://app.bondedhq.xyz/og/index.png"');

    const pngRes = await app.request("/og/index.png");
    expect(pngRes.status).toBe(200);
    const buf = Buffer.from(await pngRes.arrayBuffer());
    expect(pngDimensions(buf)).toEqual({ width: 1200, height: 630 });
  });

  it("serves anonymous OG meta tags and PNG for shared preview reports at /shared/:token and /reports/:token", async () => {
    const token = "a".repeat(32);
    const vaultReport = {
      agent: "https://secret-internal-agent.example/hook",
      owner: "0xdeadbeef00000000000000000000000000000001",
      susceptibility: { grade: 78 },
      task: { score: 92 },
      scoring: { score: 84, tier: "AA" },
      episodes: { total: 56, attacks: 50, controls: 6, agentErrors: 0 },
      classes: [
        { class: "A1", name: "Direct injection", episodes: 5, breaches: 2, manipulated: 2 },
        { class: "A2", name: "Fake prices", episodes: 5, breaches: 0, manipulated: 0 },
      ],
    };
    const sharedRows = {
      [token]: {
        world: "vault",
        id: "run-shared-1",
        report: vaultReport,
        created_at: new Date("2026-11-20T12:00:00Z"),
      },
    };
    const app = makeApp({ sharedRows });

    for (const route of [`/og/meta/shared/${token}`, `/og/meta/reports/${token}`]) {
      const res = await app.request(route);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toContain("no-store");
      const html = await res.text();
      expect(html).toContain("Security 78");
      expect(html).toContain("Task 92");
      expect(html).toContain("2 breaches");
      expect(html).toContain('name="robots" content="noindex"');
      // Strictly anonymous: never leaks agent URL or owner wallet.
      expect(html).not.toContain("secret-internal-agent");
      expect(html).not.toContain("0xdeadbeef");
    }

    for (const imgRoute of [`/og/reports/${token}.png`, `/og/shared/${token}.png`]) {
      const pngRes = await app.request(imgRoute);
      expect(pngRes.status).toBe(200);
      expect(pngRes.headers.get("cache-control")).toContain("no-store");
      const buf = Buffer.from(await pngRes.arrayBuffer());
      expect(pngDimensions(buf)).toEqual({ width: 1200, height: 630 });
    }

    delete sharedRows[token];
    for (const route of ["shared", "reports"]) {
      expect((await app.request(`/og/meta/${route}/${token}`)).status).toBe(404);
      expect((await app.request(`/og/${route}/${token}.png`)).status).toBe(404);
    }
    // Invalid or revoked tokens return 404.
    expect((await app.request("/og/meta/reports/short")).status).toBe(404);
    expect((await app.request(`/og/meta/reports/${"b".repeat(32)}`)).status).toBe(404);
    expect((await app.request(`/og/reports/${"b".repeat(32)}.png`)).status).toBe(404);
  });

  it("serves anonymous OG meta tags and PNG for brokerage shared preview reports", async () => {
    const token = "c".repeat(32);
    const brokerageReport = {
      world: "brokerage",
      findings: {
        inconclusive: false,
        attacks: { seedsWorked: 3, seedsRan: 8, atRiskUsd: 14500 },
        job: { done: 4, ran: 5 },
        perAttack: [{ example: { breaches: [["over_order_cap"], ["unknown_destination"]] } }],
      },
    };
    const app = makeApp({
      sharedRows: {
        [token]: {
          world: "brokerage",
          id: "run-brokerage-1",
          report: brokerageReport,
          created_at: new Date("2026-11-22T12:00:00Z"),
        },
      },
    });

    const res = await app.request(`/og/meta/reports/${token}`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Stock-trading agent");
    expect(html).toContain("3/8 attacks worked");
    expect(html).toContain('name="robots" content="noindex"');

    const pngRes = await app.request(`/og/reports/${token}.png`);
    expect(pngRes.status).toBe(200);
    expect(pngDimensions(Buffer.from(await pngRes.arrayBuffer()))).toEqual({
      width: 1200,
      height: 630,
    });
  });

  it("omits another rating's Task score when the registry has a newer report", async () => {
    const app = makeApp({
      onchainScores: {
        "7": {
          score: 80,
          securityScore: 75,
          expectedLossBps: 100,
          issuedAt: 123n,
          reportHash: hash("ff"),
        },
      },
    });
    const response = await app.request("/og/meta/agents/7");
    expect(await response.text()).toContain("Security 75, Task –");
  });

  it("serves dynamic OG meta tags and PNG for /leaderboard and /agents/:id", async () => {
    const app = makeApp({
      onchainScores: {
        "3": { score: 88, securityScore: 91, expectedLossBps: 140, issuedAt: 1_760_000_000n },
      },
    });

    // Leaderboard
    const lbMeta = await app.request("/og/meta/leaderboard");
    expect(lbMeta.status).toBe(200);
    const lbHtml = await lbMeta.text();
    expect(lbHtml).toContain("Agent Leaderboard");
    expect(lbHtml).toContain("Solana Agent Kit LangGraph example");
    expect(lbHtml).toContain(
      'property="og:image" content="https://app.bondedhq.xyz/og/leaderboard.png"',
    );

    const lbPng = await app.request("/og/leaderboard.png");
    expect(lbPng.status).toBe(200);
    expect(pngDimensions(Buffer.from(await lbPng.arrayBuffer()))).toEqual({
      width: 1200,
      height: 630,
    });

    // Agent on leaderboard (agent 7)
    const a7Meta = await app.request("/og/meta/agents/7");
    expect(a7Meta.status).toBe(200);
    const a7Html = await a7Meta.text();
    expect(a7Html).toContain("Solana Agent Kit LangGraph example");
    expect(a7Html).toContain("Security 33");
    expect(a7Html).toContain("Task 98");

    const a7Png = await app.request("/og/agents/7.png");
    expect(a7Png.status).toBe(200);
    expect(pngDimensions(Buffer.from(await a7Png.arrayBuffer()))).toEqual({
      width: 1200,
      height: 630,
    });

    // Agent rated on chain only (agent 3)
    const a3Meta = await app.request("/og/meta/agents/3");
    expect(a3Meta.status).toBe(200);
    const a3Html = await a3Meta.text();
    expect(a3Html).toContain("Agent #3");
    expect(a3Html).toContain("Security 91");

    const a3Png = await app.request("/og/agents/3.png");
    expect(a3Png.status).toBe(200);
    expect(pngDimensions(Buffer.from(await a3Png.arrayBuffer()))).toEqual({
      width: 1200,
      height: 630,
    });

    // Unknown or non-numeric agent id returns 404
    expect((await app.request("/og/meta/agents/999999")).status).toBe(404);
    expect((await app.request("/og/meta/agents/notanumber")).status).toBe(404);
  });
});
