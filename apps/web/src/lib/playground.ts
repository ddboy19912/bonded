import type {
  PlaygroundBrief,
  PlaygroundCase,
  PlaygroundRule,
  PlaygroundRun,
} from "@bondedhq/shared";
import { request } from "./api";

export const playgroundApi = {
  cases: () => request<PlaygroundBrief[]>("/playground/cases"),
  run: (scenario: PlaygroundCase, rules: PlaygroundRule[]) =>
    request<PlaygroundRun>("/playground/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario, rules }),
      signal: AbortSignal.timeout(25_000),
    }),
};
