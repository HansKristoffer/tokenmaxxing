/**
 * Street races as this window has them: what the town says of each (`hearRaces`), and the one I'm in as I drive it. My
 * car is held on the grid until the lights go out; the gates behind me are counted as I go through them, so the next one
 * is there at once, and the server, which counts too, has the last word.
 */
import type { CarBody } from "@tokenmaxxing/core/drive.ts";
import {
  advance,
  type Course,
  courseIn,
  type Gate,
  gatesIn,
  gatesOf,
  isTakenBy,
  LIGHTS_MS,
  lapOf,
  nextGate,
  type Race,
  racerIn,
  raceTime,
  slotOf,
  standings,
} from "@tokenmaxxing/core/races.ts";
import { useSyncExternalStore } from "react";
import { serverNow, world } from "../game/world.ts";
import { hud, toast } from "../store.ts";
import { live } from "./live.ts";
import { gatesBehind, LOST, myPractice } from "./practice.ts";
import { carSounds } from "./sound.ts";

type Point = Readonly<{ x: number; y: number }>;

// MARK: What the town says

const say = (text: string): void => hud.set({ banner: { text, at: Date.now() } });

/** The races as they are now. True when coins of mine have come or gone with one. */
export function hearRaces(races: Race[]): boolean {
  const before = hud.get().races;
  const me = world.selfId;
  hud.set({ races });
  let isMyMoney = false;
  for (const race of races) {
    const was = before.find((r) => r.id === race.id);
    const { name } = courseIn(race);
    const isMine = racerIn(race, me) !== undefined;
    if (!was && race.phase === "open" && race.by !== me)
      say(`🏁 ${racerIn(race, race.by)?.name} calls ${name}${race.stake > 0 ? ` for 🪙 ${race.stake}` : ""}`);
    // Whatever was open would have the pedals.
    if (isMine && race.phase === "grid" && was?.phase === "open") hud.set({ panel: null, dialog: null });
    if (race.phase === "over" && was && was.phase !== "over" && !isMine) sayWinner(race, name);
    if (!race.isPaid || was?.isPaid) continue;
    const bet = race.bets.find((b) => b.userId === me);
    isMyMoney ||= isMine || bet !== undefined;
    if (bet) tellBacker(race, bet.on, bet.amount);
  }
  return isMyMoney;
}

function sayWinner(race: Race, name: string): void {
  const best = race.result?.places[0]?.map((id) => racerIn(race, id)!);
  if (!best?.length || race.racers.length < 2) return;
  say(`🏁 ${best.map((r) => r.name).join(" and ")} won ${name} in ${raceTime(best[0]!.ms!)}`);
}

/** How my bet did. */
function tellBacker(race: Race, on: number, amount: number): void {
  const { bets, isBetsBack } = race.result!;
  const back = bets.find((c) => c.id === world.selfId)?.coins ?? 0;
  const who = racerIn(race, on)?.name ?? "them";
  const line = isBetsBack
    ? `Nobody won the bets: your 🪙 ${amount} is back.`
    : back > 0
      ? `${who} came through: 🪙 ${back} for your ${amount}.`
      : `${who} didn't make it. Your 🪙 ${amount} did not either.`;
  toast("notice", [`🏁 ${line}`], { open: { kind: "races", race: race.id } });
}

// MARK: The one I'm in

/** What the screen shows of my race; written a few times a second (`raceFrame`). */
export interface RaceState {
  /** The race I'm on the grid of, driving in, or that is just over. */
  id: number | null;
  /** Everybody as they lie now, by user id. */
  order: readonly number[];
  lap: number;
  /** Lamps lit on the grid, 0 to 3; "go" as they go out. */
  lamps: number | "go" | null;
  /** The next gate is behind me. */
  isLost: boolean;
  /** I have asked to get out, and am told what that costs. */
  isQuitting: boolean;
}

const NONE: RaceState = { id: null, order: [], lap: 1, lamps: null, isLost: false, isQuitting: false };
let state = NONE;
const listeners = new Set<() => void>();

function show(next: RaceState): void {
  const same = (Object.keys(next) as (keyof RaceState)[]).every((k) =>
    k === "order" ? next.order.join() === state.order.join() : next[k] === state[k],
  );
  if (same) return;
  state = next;
  for (const l of listeners) l();
}

export function useRace<T>(select: (s: RaceState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
  );
}
export const raceNow = (): RaceState => state;

/** The race I'm driving in, from the grid until I'm home or out of it. */
export const myRace = (): Race | null =>
  hud.get().races.find((r) => r.goAt !== null && isTakenBy(r, world.selfId)) ?? null;

/** The race I drove in, for as long as it is up. */
const lastRace = (): Race | null =>
  hud.get().races.find((r) => r.goAt !== null && racerIn(r, world.selfId)) ?? null;

/** Where I wait for the lights, until they go out. */
export function heldAt(race: Race): Gate | null {
  if (serverNow() >= race.goAt!) return null;
  return slotOf(courseIn(race), racerIn(race, world.selfId)!.slot);
}

/** Gates behind me by my own count, in race `counted`; and since when that is more than the server has. */
let passed = 0;
let counted: number | null = null;
let aheadSince: number | null = null;
/** How near the next gate I have been. */
let nearest = Number.POSITIVE_INFINITY;
/** The server has had this long to see me go through a gate; then it didn't. */
const BELIEVED_MS = 2_000;

/** I went from `from` to `to`. */
export function drove(race: Race, from: Point, to: Point, now: number): void {
  const course = courseIn(race);
  const theirs = racerIn(race, world.selfId)!.passed;
  if (counted !== race.id) {
    counted = race.id;
    passed = theirs;
    aheadSince = null;
    nearest = Number.POSITIVE_INFINITY;
  }
  const got = advance(course, passed, from, to).passed;
  if (got > passed) {
    passed = got;
    aheadSince = now;
    nearest = Number.POSITIVE_INFINITY;
    if (got >= gatesIn(course)) carSounds.flag();
    // The start is no news.
    else if (got > 1) carSounds.gate();
  }
  if (theirs >= passed) {
    passed = theirs;
    aheadSince = null;
  } else if (aheadSince !== null && now - aheadSince > BELIEVED_MS) passed = theirs;
  const g = nextGate(course, passed);
  nearest = Math.min(nearest, Math.hypot(g.x - to.x, g.y - to.y));
}

/** How many gates I have behind me in `race`. */
const passedIn = (race: Race): number =>
  counted === race.id ? passed : (racerIn(race, world.selfId)?.passed ?? 0);

/** Where a racer's car is, as it is shown. */
function whereIs(id: number): Point | undefined {
  for (const c of live.cars.values()) if (c.car.seats[0] === id) return c;
}

/** Everybody in `race` as they lie, me by my own count. */
export function orderOf(race: Race): number[] {
  const mine = passedIn(race);
  const racers = race.racers.map((r) =>
    r.id === world.selfId ? { ...r, passed: Math.max(r.passed, mine) } : r,
  );
  return standings({ ...race, racers }, whereIs).map((r) => r.id);
}

/** Out of the car is out of the race: asked twice within this long, they mean it. */
const QUIT_MS = 3_000;
let quitAt = Number.NEGATIVE_INFINITY;

/** Whether getting out of the car now is meant: in a race, once may be a slip of the finger. */
export function meansToQuit(now: number): boolean {
  if (!myRace() || now - quitAt < QUIT_MS) return true;
  quitAt = now;
  return false;
}

let lampsWere: RaceState["lamps"] = null;
/** GO is up this long. */
const GO_MS = 900;

function lampsOf(race: Race): RaceState["lamps"] {
  const left = race.goAt! - serverNow();
  if (left <= -GO_MS) return null;
  if (left <= 0) return "go";
  return left > LIGHTS_MS ? 0 : Math.min(3, 1 + Math.floor((LIGHTS_MS - left) / 1000));
}

let shownAt = 0;
const SHOW_MS = 100;

/** Once a frame: what the screen shows, and the lights' sounds. `body` is my car while I drive one. */
export function raceFrame(now: number, body: CarBody | null): void {
  const race = lastRace();
  if (!race) {
    if (state !== NONE) show(NONE);
    lampsWere = null;
    return;
  }
  const lamps = lampsOf(race);
  if (lamps !== lampsWere) {
    if (lamps !== null && lamps !== 0) carSounds.lamp(lamps === "go");
    lampsWere = lamps;
  } else if (now - shownAt < SHOW_MS) return;
  shownAt = now;
  const course = courseIn(race);
  const isDriving = body !== null && isTakenBy(race, world.selfId) && serverNow() >= race.goAt!;
  const g = nextGate(course, passedIn(race));
  show({
    id: race.id,
    order: orderOf(race),
    lap: lapOf(course, passedIn(race)),
    lamps,
    isLost: isDriving && Math.hypot(g.x - body.x, g.y - body.y) > nearest + LOST,
    isQuitting: isTakenBy(race, world.selfId) && now - quitAt < QUIT_MS,
  });
}

/** Ms since the lights; what is left until them is less than nothing. */
export const clockOf = (race: Race): number => serverNow() - race.goAt!;

// MARK: On the road

/** Something of a race that stands on the road, for both renderers. */
export interface RaceMark {
  key: string;
  /** The course's name, for its banner. */
  name: string;
  gate: Gate;
  /** The line everybody sees; the gate I go for, and the one after it. */
  is: "start" | "finish" | "next" | "then";
  /** A gate at the line itself, where the gantry has the posts. */
  isUnderGantry: boolean;
  /** Its posts stand this far to either side, tiles: by the road, or between two houses. */
  half: number;
}

const BY_ROAD = 2.75;
const BY_HOUSES = 1.7;
const IN_STREET = 2.1;

/** What I'm driven round by: my race's course, or the one I practise; and the gates of it behind me. */
export function myCourse(): { course: Course; passed: number } | null {
  const race = myRace();
  if (race) return { course: courseIn(race), passed: passedIn(race) };
  const practice = myPractice();
  return practice && { course: courseIn(practice), passed: gatesBehind() };
}

/** What stands on the road now: the lines of every race, and those and the gates of what I drive round myself. */
export function raceMarks(): RaceMark[] {
  const out: RaceMark[] = [];
  const add = (mark: RaceMark) => {
    // One race just over and the next already called share their line.
    if (!out.some((m) => m.key === mark.key)) out.push(mark);
  };
  const mine = myCourse();
  const raced = hud
    .get()
    .races.filter((r) => !r.result?.calledOff)
    .map(courseIn);
  for (const course of new Set(mine ? [mine.course, ...raced] : raced)) {
    const { name, laps } = course;
    const all = gatesOf(course);
    const [first, last] = [all[0]!, all.at(-1)!];
    const line = { name, isUnderGantry: false, half: course.grid === "file" ? IN_STREET : BY_ROAD };
    const keyed = (what: string, { x, y, a }: Gate) => `${what}.${x}.${y}.${a}`;
    add({ ...line, key: keyed("start", first), gate: first, is: laps === null ? "start" : "finish" });
    if (laps === null) add({ ...line, key: keyed("finish", last), gate: last, is: "finish" });
    if (course !== mine?.course) continue;
    const at = mine.passed;
    for (const [k, is] of [
      [0, "next"],
      [1, "then"],
    ] as const) {
      if (at + k >= gatesIn(course)) continue;
      const gate = nextGate(course, at + k);
      const isLine = gate === first || (laps === null && gate === last);
      const half = isLine ? line.half : course.gatesAt ? BY_HOUSES : BY_ROAD;
      add({ key: `gate.${is}.${isLine}.${half}`, name, gate, is, isUnderGantry: isLine, half });
    }
  }
  return out;
}
