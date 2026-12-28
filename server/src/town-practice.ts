/**
 * Who practises which course, as `world` keeps them (`core/practice.ts` has the rules): plain functions over
 * `Practices`, so it is tested without Rivet. `world` puts the cars at the start. All of it is memory, and nothing hangs
 * on it: a world that wakes has forgotten it, and one asks again.
 */
import type { Practice, Runner } from "@tokenmaxxing/core/practice.ts";
import { isPracticeOf, runnerIn } from "@tokenmaxxing/core/practice.ts";
import {
  advance,
  type Course,
  type CourseId,
  courseIn,
  gatesIn,
  type Route,
  type Tune,
} from "@tokenmaxxing/core/races.ts";

/** One go, as only the world needs it. */
interface Go {
  /** The car it is driven in. */
  car: number;
  /** Where it set out from. */
  from: { x: number; y: number };
  /** When it pulled away (epoch ms); null while it stands there. */
  since: number | null;
  /** Gates behind it. */
  passed: number;
}

export interface LivePractice extends Practice {
  goes: Map<number, Go>;
}

export interface Practices {
  list: LivePractice[];
  /** Something changed since the last `takePractices`. */
  isStale: boolean;
  nextId: number;
}

export const newPractices = (): Practices => ({ list: [], isStale: false, nextId: 1 });

/** The practice `id` is in. */
export const practiceWith = (practices: Practices, id: number): LivePractice | undefined =>
  practices.list.find((p) => runnerIn(p, id));

/** The practice of `course` in `tune`: the one that is on, or a new one. */
export function practiceOf(
  practices: Practices,
  call: { course: CourseId; tune: Tune; route: Route | null },
  course: Course,
): LivePractice {
  let practice = practices.list.find((p) => isPracticeOf(p, course, call.tune));
  if (!practice) {
    practice = { ...call, id: practices.nextId++, runners: [], goes: new Map() };
    practices.list.push(practice);
  }
  return practice;
}

/** Out of whatever they practise. */
export function stopPractice(practices: Practices, id: number): void {
  const practice = practiceWith(practices, id);
  if (!practice) return;
  practice.runners = practice.runners.filter((r) => r.id !== id);
  practice.goes.delete(id);
  if (practice.runners.length === 0) practices.list.splice(practices.list.indexOf(practice), 1);
  practices.isStale = true;
}

/** `who`'s next go, their car (`car`, a `model`) standing at `from`: their first one here, or once more. */
export function setOut(
  practices: Practices,
  practice: LivePractice,
  who: { id: number; name: string },
  car: { id: number; model: string },
  from: { x: number; y: number },
): Runner {
  let runner = runnerIn(practice, who.id);
  if (!runner) {
    stopPractice(practices, who.id);
    // The last one out took it down.
    if (!practices.list.includes(practice)) practices.list.push(practice);
    runner = { id: who.id, name: who.name, car: car.model, run: 0, ms: null, best: null };
    practice.runners.push(runner);
  }
  Object.assign(runner, { car: car.model, run: runner.run + 1, ms: null });
  practice.goes.set(who.id, { car: car.id, from, since: null, passed: 0 });
  practices.isStale = true;
  return runner;
}

/** Moved less than this, tiles, it still stands at the start. */
const STILL = 0.03;

/**
 * A runner's car went from `from` (at `began`) to `to` by `now`; `pull` is how fast it gathers way. The clock starts as
 * it pulls away, which is somewhere between two words of where it is: by how far it has got, it is told when.
 */
export function practised(
  practices: Practices,
  practice: LivePractice,
  id: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  began: number,
  now: number,
  pull: number,
): void {
  const go = practice.goes.get(id);
  const runner = runnerIn(practice, id);
  if (!go || !runner || runner.ms !== null) return;
  if (go.since === null) {
    const far = Math.hypot(to.x - go.from.x, to.y - go.from.y);
    if (far < STILL) return;
    go.since = Math.max(began, now - Math.sqrt((2 * far) / pull) * 1000);
  }
  const course = courseIn(practice);
  const { passed, at } = advance(course, go.passed, from, to);
  go.passed = passed;
  if (passed < gatesIn(course)) return;
  runner.ms = Math.max(0, Math.round(began + (now - began) * at - go.since));
  runner.best = Math.min(runner.best ?? runner.ms, runner.ms);
  practices.isStale = true;
}

/** Whoever isn't at the wheel of what they set out in has stopped. */
export function beatPractices(practices: Practices, isAtWheel: (id: number, car: number) => boolean): void {
  for (const { goes } of [...practices.list])
    for (const [id, { car }] of [...goes]) if (!isAtWheel(id, car)) stopPractice(practices, id);
}

const shown = ({ goes, ...practice }: LivePractice): Practice => practice;
export const allPractices = (practices: Practices): Practice[] => practices.list.map(shown);

/** Every practice, when any has changed since the last time; else null. */
export function takePractices(practices: Practices): Practice[] | null {
  if (!practices.isStale) return null;
  practices.isStale = false;
  return allPractices(practices);
}
