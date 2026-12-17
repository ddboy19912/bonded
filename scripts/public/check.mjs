#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { constants, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }).trimEnd();

// Only public tooling, documentation and reviewed benchmark inputs belong here.
const roots = new Set([
  "README.md",
  ".env.example",
  "LICENSE",
  "CLAUDE.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  ".gitignore",
  ".gitmodules",
  ".prettierignore",
  ".prettierrc.json",
  ".editorconfig",
  ".nvmrc",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "turbo.json",
  "tsconfig.base.json",
  "eslint.config.js",
]);
export function isPublic(path) {
  if (roots.has(path)) return true;
  if (
    /^apps\/demo-agents\/(src\/decision\/|test\/(decision|laya)\.)/.test(path) ||
    /^packages\/shared\/(src|test)\/(sentinel-cascade|observed-rates)\./.test(path) ||
    /-staged\.[^/]+$/i.test(path)
  )
    return false;
  if (/^docs\/(internals|DEVELOPING-REFERENCE\.md|HARBINGER-PLAN\.md)(\/|$)/i.test(path))
    return false;
  if (
    /(^|\/)(\.env(?:\..*)?|\.vercel|private|customer-data|private-data|datasets|traces|ratings|held-out|[^/]+-staged)(\/|$)|\.(key|pem|ckpt|safetensors)$/i.test(
      path,
    )
  )
    return false;
  return (
    /^config\/(agent-links|bench-comparison|bonded-index|brokerage-index|leaderboard)\.json$/.test(
      path,
    ) ||
    /^(contracts|examples|docs|research|attacks|\.github)\//.test(path) ||
    /^packages\/(sdk|shared|solana|signer|og|sandbox)\//.test(path) ||
    /^apps\/(runner|docs|blog|demo-agents)\//.test(path) ||
    /^apps\/arena\/(benign-seeds|broker-seeds|offchain-index|offchain-seeds|s1-seeds|s1-seeds-memory|world-seeds|world-twins)\//.test(
      path,
    ) ||
    /^apps\/arena\/(README\.md|package\.json|tsconfig(\.build)?\.json)$/.test(path) ||
    /^apps\/arena\/src\/(attestation|dollars-at-risk|index|judge|registry|scores-cli|task-score)\.ts$/.test(
      path,
    ) ||
    /^apps\/arena\/test\/(attestation|dollars-at-risk|library-version|task-score|registry)\.test\.ts$/.test(
      path,
    ) ||
    /^scripts\/(release|public)\//.test(path)
  );
}

export function check(tips) {
  if (!tips.length) return;
  // Walk every commit. A final diff alone misses files added then removed.
  if (git("rev-parse", "--is-shallow-repository") === "true")
    throw new Error("A full clone is required to verify public history.");
  const commits = git("rev-list", ...tips)
    .split("\n")
    .filter(Boolean);
  for (const commit of commits) {
    const paths = git(
      "diff-tree",
      "--root",
      "--diff-merges=first-parent",
      "--no-commit-id",
      "--name-only",
      "--no-renames",
      // Removing a formerly public file is safe. Renames still check the new path.
      "--diff-filter=d",
      "-r",
      "-z",
      commit,
    )
      .split("\0")
      .filter(Boolean);
    const blocked = paths.filter((path) => !isPublic(path));
    if (paths.includes(".env.example")) {
      const template = git("show", commit + ":.env.example");
      if (template.split("\n").some((line) => !/^(?:#.*|[A-Z_]+=)?$/.test(line)))
        blocked.push(".env.example");
    }
    if (blocked.length)
      throw new Error(
        "Public push blocked at " +
          commit.slice(0, 12) +
          " for " +
          blocked.slice(0, 5).join(", ") +
          ". See CONTRIBUTING.md before sharing this history.",
      );
  }
  // Verify every proposed tip independently of the commit checks.
  for (const tip of tips) {
    const tree = git("ls-tree", "-rz", "--name-only", tip).split("\0").filter(Boolean);
    const blocked = tree.filter((path) => !isPublic(path));
    if (blocked.length)
      throw new Error("Restricted files in public tree: " + blocked.slice(0, 5).join(", "));
  }
  console.log("Public path check passed for " + commits.length + " commits.");
}

function install() {
  if (git("config", "--name-only", "--list").split("\n").includes("core.hookspath"))
    throw new Error("Existing hooksPath. Integrate the guard manually.");
  const hook = git("rev-parse", "--git-path", "hooks/pre-push");
  const script = hook + "-bonded.mjs";
  const wrapper = '#!/bin/sh\nexec node "$0-bonded.mjs" --hook "$@"\n';
  if (existsSync(hook) && readFileSync(hook, "utf8") !== wrapper)
    throw new Error("Existing pre-push hook. Integrate the guard manually.");
  if (!existsSync(hook)) {
    copyFileSync(new URL(import.meta.url), script, constants.COPYFILE_EXCL);
    writeFileSync(hook, wrapper, { flag: "wx", mode: 0o755 });
  } else {
    copyFileSync(new URL(import.meta.url), script);
  }
  console.log("Installed public guard for this clone and its linked worktrees.");
}

function main() {
  const [mode] = process.argv.slice(2);
  if (mode === "--install") return install();
  if (mode === "--hook") {
    const tips = readFileSync(0, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split(" ")[1])
      .filter((sha) => !/^0+$/.test(sha));
    for (const sha of tips) {
      if (!/^[0-9a-f]{40}$/.test(sha) || git("cat-file", "-t", sha + "^{}") !== "commit")
        throw new Error("Only commit histories may be published.");
    }
    return check(tips);
  }
  check(["HEAD"]);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
