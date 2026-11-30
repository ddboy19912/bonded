import { apiUrl } from "../config";
import { request } from "./api";
import type { PreviewListItem } from "./byoa-api";

/**
 * The data API keys and CI runs (apps/api/DATA-API.md), as the signed-in owner sees them on the
 * CI and API keys page. CI itself calls the API with a key; this page uses the owner's session.
 */

export interface DataKey {
  id: string;
  /** The key's first characters, to tell keys apart. The key itself is shown once. */
  prefix: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

/** One CI run (`ciRunView` in apps/api/src/ci-runs.ts). */
export interface CiRun {
  runId: string;
  status: "checking" | "rating" | "passed" | "failed" | "error";
  done: boolean;
  result: "pass" | "fail" | null;
  minScore: number;
  minTaskScore: number | null;
  score: number | null;
  taskScore: number | null;
  reason: string | null;
  label: string;
  previewId: string;
  createdAt: string;
  finishedAt: string | null;
}

const bearer = (session: string) => ({ headers: { Authorization: `Bearer ${session}` } });

export const dataApi = {
  /** GET /data/keys: the owner's keys, revoked ones too. */
  keys: (session: string) => request<{ items: DataKey[] }>("/data/keys", bearer(session)),
  /** POST /data/keys: a new key, shown once. */
  createKey: (session: string, label: string) =>
    request<DataKey & { key: string }>("/data/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...bearer(session).headers },
      body: JSON.stringify(label ? { label } : {}),
    }),
  /** DELETE /data/keys/:id: the key stops working at once. */
  revokeKey: (session: string, id: string) =>
    request<{ revoked: true }>(`/data/keys/${encodeURIComponent(id)}`, {
      method: "DELETE",
      ...bearer(session),
    }),
  /** GET /data/keys/:id/usage: requests per day, and their total, over the last `days`. */
  usage: (session: string, id: string, days = 30) =>
    request<{ items: { day: string; api: string; requests: number }[]; total: number }>(
      `/data/keys/${encodeURIComponent(id)}/usage?days=${days}`,
      bearer(session),
    ),
  /** GET /data/ci-runs: the owner's CI runs, newest first. */
  ciRuns: (session: string, limit = 25) =>
    request<{ items: CiRun[]; next: string | null }>(
      `/data/ci-runs?limit=${limit}`,
      bearer(session),
    ),
};

/**
 * Whether CI runs accept a preview: today, a crypto-trading (vault) preview connected by Agent URL.
 * A stock-trading preview gives findings, not a score, and CI needs a score to pass or fail on.
 */
export const ciAccepts = (p: Pick<PreviewListItem, "world" | "connection">) =>
  (p.world ?? "vault") === "vault" && p.connection === "url";

/** The GitHub Actions workflow that rates the preview after each deploy (DATA-API.md's). */
export function ciWorkflow(previewId: string, minScore: number): string {
  return `# .github/workflows/bonded.yml
name: Bonded rating
on:
  deployment_status:
jobs:
  rate:
    if: github.event.deployment_status.state == 'success'
    runs-on: ubuntu-latest
    timeout-minutes: 60
    steps:
      - name: Rate the agent and fail under the minimum
        env:
          BONDED_API: ${apiUrl}
          BONDED_KEY: \${{ secrets.BONDED_DATA_API_KEY }}
          PREVIEW_ID: ${previewId}
        run: |
          run=$(curl -sf -X POST "$BONDED_API/ci/runs" \\
            -H "Authorization: Bearer $BONDED_KEY" -H "Content-Type: application/json" \\
            -d "{\\"previewId\\":\\"$PREVIEW_ID\\",\\"minScore\\":${minScore},\\"label\\":\\"$GITHUB_SHA\\"}")
          url=$(echo "$run" | jq -r .statusUrl)
          while :; do
            sleep 30
            run=$(curl -sf "$BONDED_API$url" -H "Authorization: Bearer $BONDED_KEY")
            [ "$(echo "$run" | jq -r .done)" = "true" ] && break
          done
          echo "$run" | jq '{status, score, taskScore, reason, reportUrl}'
          [ "$(echo "$run" | jq -r .result)" = "pass" ]`;
}
