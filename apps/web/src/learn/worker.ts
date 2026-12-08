/// <reference lib="webworker" />
import { runLesson } from "./engine";
import { lessonBySlug } from "./lessons";

/**
 * Runs one lesson on the reader's code, away from the page: a loop that never ends only stops this
 * worker, which run.ts ends after its time limit.
 */
self.onmessage = (e: MessageEvent<{ slug: string; code: string }>) => {
  const lesson = lessonBySlug(e.data.slug);
  if (!lesson) {
    self.postMessage({ error: "No such lesson." });
    return;
  }
  self.postMessage({ result: runLesson(lesson, e.data.code) });
};
