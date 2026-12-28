/**
 * Practising a course, as this window has it (`core/practice.ts`): who is at what, and the go I'm on. My clock and my
 * gates are kept here, so both answer at once; the time I'm given at the flag is the server's.
 */
import type { CarBody } from "@tokenmaxxing/core/drive.ts";
import { type Practice, type Runner, runnerIn, type SetOut } from "@tokenmaxxing/core/practice.ts";
import { advance, courseIn, gatesIn, lapOf, nextGate } from "@tokenmaxxing/core/races.ts";
import { useSyncExternalStore } from "react";
import { serverNow, world } from "../game/world.ts";
import { hud } from "../store.ts";
import { carSounds } from "./sound.ts";

type Point = Readonly<{ x: number; y: number }>;

/** This much further off the next gate than one has been, tiles, one is going the wrong way. */
export const LOST = 9;
/** Moved less than this, tiles, I still stand at the start. */
const STILL = 0.01;

/** The practice I'm at. */
export const myPractice = (): Practice | null =>
  hud.get().practices.find((p) => runnerIn(p, world.selfId)) ?? null;

/** One go of mine. */
interface Go {
  /** Which practice's, and which there; none yet in a window that has just opened. */
  practice: number | null;
  run: number;
  /** When I pulled away, by the server's clock; null while I stand there. */
  since: number | null;
  /** Gates behind me, and how near the next I have been. */
  passed: number;
  nearest: number;
  /** The best I had as I set out: what this one is held up against. */
  best: number | null;
}
const fresh = (practice: number | null, run: number, best: number | null): Go => ({
  practice,
  run,
  since: null,
  passed: 0,
  nearest: Number.POSITIVE_INFINITY,
  best,
});
let go = fresh(null, 0, null);

/** The world has put me at the start: another go. */
export function setOut({ practice, run }: SetOut): void {
  const at = myPractice();
  const best = at?.id === practice ? runnerIn(at, world.selfId)!.best : null;
  go = fresh(practice, run, best);
}

/** Who practises what, as it is now. */
export function hearPractices(practices: Practice[]): void {
  hud.set({ practices });
}

/** Me as the town has me, once that is of the go I'm on: its news of the last one, or of where I was before, comes late. */
function myRunner(practice: Practice): Runner | null {
  const mine = runnerIn(practice, world.selfId);
  if (!mine) return null;
  // This window opened in the middle of it.
  if (go.practice === null) go = fresh(practice.id, mine.run, mine.best);
  return practice.id === go.practice && mine.run === go.run ? mine : null;
}

/** I went from `from` to `to`. */
export function practised(practice: Practice, from: Point, to: Point): void {
  if (go.since === null) {
    if (Math.hypot(to.x - from.x, to.y - from.y) < STILL) return;
    go.since = serverNow();
  }
  const course = courseIn(practice);
  const got = advance(course, go.passed, from, to).passed;
  if (got > go.passed) {
    go.passed = got;
    go.nearest = Number.POSITIVE_INFINITY;
    if (got >= gatesIn(course)) carSounds.flag();
    // The start is no news.
    else if (got > 1) carSounds.gate();
  }
  const g = nextGate(course, go.passed);
  go.nearest = Math.min(go.nearest, Math.hypot(g.x - to.x, g.y - to.y));
}

/** How many gates I have behind me. */
export const gatesBehind = (): number => go.passed;

/** Ms I have been under way, or what it took me once I'm round. */
export function practiceClock(practice: Practice): number {
  const done = myRunner(practice)?.ms ?? null;
  return done ?? (go.since === null ? 0 : Math.max(0, serverNow() - go.since));
}

// MARK: What the screen shows

export interface PracticeState {
  /** The practice I'm at; null at none. */
  id: number | null;
  lap: number;
  /** The next gate is behind me. */
  isLost: boolean;
  /** This go's time, for as long as it is up; and the best I had before it. */
  done: number | null;
  before: number | null;
}
const NONE: PracticeState = { id: null, lap: 1, isLost: false, done: null, before: null };
let state = NONE;
const listeners = new Set<() => void>();

function show(next: PracticeState): void {
  if ((Object.keys(next) as (keyof PracticeState)[]).every((k) => next[k] === state[k])) return;
  state = next;
  for (const l of listeners) l();
}

export function usePractice<T>(select: (s: PracticeState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
  );
}
export const practiceNow = (): PracticeState => state;

/** A time stays up this long, for one who drives on. */
const DONE_MS = 7_000;
let doneRun = 0;
let doneAt = 0;

/** Once a frame: what the screen shows. `body` is my car while I drive one. */
export function practiceFrame(now: number, body: CarBody | null): void {
  const practice = myPractice();
  if (!practice) {
    show(NONE);
    return;
  }
  const course = courseIn(practice);
  const ms = myRunner(practice)?.ms ?? null;
  if (ms === null) doneRun = 0;
  else if (doneRun !== go.run) [doneRun, doneAt] = [go.run, now];
  const g = nextGate(course, go.passed);
  const isUnderWay = body !== null && go.since !== null && go.passed < gatesIn(course);
  show({
    id: practice.id,
    lap: lapOf(course, go.passed),
    isLost: isUnderWay && Math.hypot(g.x - body.x, g.y - body.y) > go.nearest + LOST,
    done: ms !== null && now - doneAt < DONE_MS ? ms : null,
    before: go.best,
  });
}
