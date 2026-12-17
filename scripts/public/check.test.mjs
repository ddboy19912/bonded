import { test } from "node:test";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, isPublic } from "./check.mjs";

test("public libraries and reviewed evidence", () => {
  for (const path of [
    "apps/runner/src/index.ts",
    "packages/sdk/package.json",
    "contracts/solana/programs/lib.rs",
    "apps/arena/src/task-score.ts",
    "apps/arena/offchain-seeds/published.yaml",
    "docs/SCORING.md",
    "research/agentdojo/README.md",
    "scripts/release/check.mjs",
  ])
    assert.equal(isPublic(path), true, path);
});
test("private, unknown and staged paths stay out", () => {
  for (const path of [
    "apps/web/src/index.ts",
    "apps/api/main.ts",
    "apps/ops/main.js",
    "services/sentinel/model.py",
    "packages/db/config.ts",
    "docs/internals/operations.md",
    "config/agents.46630.json",
    ".railway/railway.ts",
    "apps/arena/src/rate.ts",
    "apps/arena/src/task-battery.ts",
    "apps/demo-agents/src/decision/laya.ts",
    "packages/shared/src/sentinel-cascade.ts",
    "packages/shared/src/observed-rates.ts",
    "research/agentdojo/data/arena-worlds-staged.json",
    "apps/arena/src/harbinger/index.ts",
    "apps/arena/broker-seeds-staged/draft.yaml",
    "research/customer-data/invoice.txt",
    "docs/private/pricing.md",
    "packages/sdk/.env.local",
    "docs/file.pem",
    "contracts/traces/test",
    "other/data.json",
  ])
    assert.equal(isPublic(path), false, path);
});
test("check the root and reject restricted files even when later deleted", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "bonded-public-"));
  const cwd = process.cwd();
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  process.chdir(dir);
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.com");
  const commit = () => {
    git("add", "-A");
    git("commit", "--no-gpg-sign", "-qm", "test");
  };
  writeFileSync("README.md", "public");
  writeFileSync(".env.example", "API_KEY=");
  commit();
  const root = git("rev-parse", "HEAD");
  check(["HEAD"]);
  mkdirSync("apps/api", { recursive: true });
  writeFileSync("apps/api/example", "fixture");
  commit();
  unlinkSync("apps/api/example");
  commit();
  assert.throws(() => check(["HEAD"]), /apps\/api\/example/);

  git("switch", "-qc", "unsafe-template", root);
  writeFileSync(".env.example", "API_KEY=fixture");
  commit();
  assert.throws(() => check(["HEAD"]), /env\.example/);

  git("switch", "--orphan", "legacy");
  mkdirSync("apps/web", { recursive: true });
  writeFileSync("apps/web/example", "legacy");
  commit();
  unlinkSync("apps/web/example");
  writeFileSync("README.md", "clean");
  commit();
  assert.throws(() => check(["HEAD"]), /apps\/web\/example/);
});
