/**
 * Practising a course: alone, or beside whoever else is at it, over and over and against the clock. Not a race: nobody
 * calls it and nobody waits, there are no coins on it, and no time of it goes in the book. Everybody has a clock of
 * their own, which starts as they pull away, and goes back to the start when they like.
 *
 * The courses, the gates and how a car is tuned are a race's (`races.ts`). Those at the same course in the same tune
 * are in one practice together, and go through one another as racers do.
 */
import {
  type Course,
  type CourseId,
  courseIn,
  layOf,
  MAX_RACERS,
  type Route,
  slotOf,
  type Tune,
} from "./races.ts";

/** Somebody at it. */
export interface Runner {
  id: number;
  name: string;
  /** The model they're in, or on. */
  car: string;
  /** Which go this is, from 1. */
  run: number;
  /** This one's time, once they are round; null until then. */
  ms: number | null;
  /** The best they have done since they came. */
  best: number | null;
}

/** A practice as everybody hears of it. */
export interface Practice {
  id: number;
  course: CourseId;
  tune: Tune;
  /** The way it goes, on a course that is worked out; null on the others. */
  route: Route | null;
  runners: Runner[];
}

/** What the world answers to somebody setting out: where they stand now, and which go it is. */
export interface SetOut {
  x: number;
  y: number;
  a: number;
  /** The practice it is at (`Practice.id`), and which go there. */
  practice: number;
  run: number;
}

export const runnerIn = (practice: Practice, id: number): Runner | undefined =>
  practice.runners.find((r) => r.id === id);

/** Whether it is a practice of `course` as it is laid now, in this tune. */
export const isPracticeOf = (practice: Practice, course: Course, tune: Tune): boolean =>
  practice.tune === tune && layOf(courseIn(practice)) === layOf(course);

/** The best first, and those who aren't round yet as they came. */
export const byBest = (runners: readonly Runner[]): Runner[] =>
  runners.toSorted(
    (a, b) => (a.best ?? Number.POSITIVE_INFINITY) - (b.best ?? Number.POSITIVE_INFINITY) || 0,
  );

/** Nearer than this to a slot, tiles, somebody stands in it. */
const STANDS_IN = 1.4;
/** Where one sets out from: the front of the grid, or the first slot behind it nobody (`taken`) stands in just now. */
export function startOf(
  course: Course,
  taken: readonly { x: number; y: number }[],
): ReturnType<typeof slotOf> {
  for (let slot = 0; slot < MAX_RACERS; slot++) {
    const at = slotOf(course, slot);
    if (!taken.some((t) => Math.hypot(t.x - at.x, t.y - at.y) < STANDS_IN)) return at;
  }
  return slotOf(course, 0);
}
