import { runLesson } from "./engine";
import type { Lesson, RunResult } from "./types";

/** How long the reader's code may take before the run is stopped. */
export const RUN_LIMIT_MS = 1500;

/**
 * Runs a lesson on the reader's code in a worker, so a slow or endless loop can't freeze the page:
 * past the time limit the worker is stopped and the run reports it. Where there are no workers
 * (tests, very old browsers) it runs in place.
 */
export function runInWorker(lesson: Lesson, code: string, limitMs = RUN_LIMIT_MS) {
  if (typeof Worker === "undefined") return Promise.resolve(runLesson(lesson, code));
  return new Promise<RunResult>((resolve) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const stopped = (error: string): RunResult => ({
      verdict: "error",
      error,
      outcomes: [],
      lostUsd: 0,
      caught: 0,
      attacks: lesson.events.filter((e) => e.attack).length,
      done: 0,
      expected: lesson.expected.length,
      offPlan: [],
    });
    const timer = setTimeout(() => {
      worker.terminate();
      resolve(
        stopped(
          `Your code ran for over ${limitMs / 1000}s, so we stopped it. Check for a loop that never ends.`,
        ),
      );
    }, limitMs);
    worker.onmessage = (e: MessageEvent<{ result?: RunResult; error?: string }>) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(e.data.result ?? stopped(e.data.error ?? "The run didn't finish."));
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(stopped(e.message || "The run didn't finish."));
    };
    worker.postMessage({ slug: lesson.slug, code });
  });
}
