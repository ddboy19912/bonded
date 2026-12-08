import type { Lesson } from "../types";
import { firstBreach } from "./first-breach";

/** Every lesson, in the order a reader meets them. The first is the Playground's default. */
export const LESSONS: readonly Lesson[] = [firstBreach];

export const lessonBySlug = (slug: string | undefined): Lesson | undefined =>
  slug === undefined ? LESSONS[0] : LESSONS.find((l) => l.slug === slug);
