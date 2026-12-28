/**
 * The street races as `world` keeps them (`core/races.ts` has the rules): who is in which, what each hears of it, and
 * when it goes on to its next phase. Plain functions over `Races`, so it is tested without Rivet; the cars and the coins
 * are moved by `world`. All of it is memory: `town` gives every coin back when a world wakes without its races.
 */
import {
  advance,
  CALLED_OFF_MS,
  type Call,
  type Course,
  courseIn,
  fewest,
  GRID_MS,
  gatesIn,
  isRunning,
  isTakenBy,
  LAST_HOME_MS,
  layOf,
  limitOf,
  MAX_RACERS,
  OPEN_MS,
  OVER_MS,
  type Race,
  type Route,
  racerIn,
  resultOf,
} from "@tokenmaxxing/core/races.ts";

/** A race as the world keeps it. */
export interface LiveRace extends Race {
  /** Whose stake, and whose bet, is being taken right now: the grid waits for them, and so does paying out. */
  entering: Set<number>;
  betting: Set<number>;
  /** The car each racer is in, by their user id. */
  cars: Map<number, number>;
  /** Its coins are being handed out; and after that failed, not again before this. */
  isPaying: boolean;
  payAt: number;
}

export interface Races {
  list: LiveRace[];
  /** Something changed since the last `takeRaces`. */
  isStale: boolean;
  lastId: number;
}

export const newRaces = (): Races => ({ list: [], isStale: false, lastId: 0 });

/** A race's id is in the ledger for good, and this memory is not: the clock never gives one twice. */
export function nextRaceId(races: Races, now: number): number {
  races.lastId = Math.max(races.lastId + 1, now);
  return races.lastId;
}

/** The race that keeps `id` from another, if they are in one. */
export const raceWith = (races: Races, id: number): LiveRace | undefined =>
  races.list.find((r) => isTakenBy(r, id));

/** Whether they are on the grid of one, or driving in it: from there one doesn't go and practise. */
export const isOnGrid = (races: Races, id: number): boolean => {
  const race = raceWith(races, id);
  return race !== undefined && race.goAt !== null;
};

/** The race on a course, as it is laid: one at a time, so nobody meets another race on their own line. */
export const raceOn = (races: Races, course: Course): LiveRace | undefined =>
  races.list.find((r) => r.phase !== "over" && layOf(courseIn(r)) === layOf(course));

/**
 * A race `by` calls; `route` is the way it goes, on the course that grows. They are in it once their stake is
 * (`enterRace`), and till then nobody hears of it.
 */
export function openRace(
  races: Races,
  id: number,
  call: Call,
  by: number,
  now: number,
  route: Route | null = null,
): LiveRace {
  const race: LiveRace = {
    ...call,
    id,
    route,
    by,
    phase: "open",
    until: now + OPEN_MS,
    goAt: null,
    racers: [],
    bets: [],
    result: null,
    isPaid: false,
    record: null,
    entering: new Set([by]),
    betting: new Set(),
    cars: new Map(),
    isPaying: false,
    payAt: 0,
  };
  races.list.push(race);
  return race;
}

/** Whether `id` is in a race, or on their way into one. */
export const isRacing = (races: Races, id: number): boolean =>
  races.list.some((r) => isTakenBy(r, id) || r.entering.has(id));

/** Why somebody can't enter, or null. */
export function entryRefused(races: Races, race: LiveRace | undefined, id: number): string | null {
  if (race?.phase !== "open") return "That race has gone.";
  if (isRacing(races, id)) return "You're in a race already.";
  if (race.betting.has(id) || race.bets.some((b) => b.userId === id)) return "You have a bet on this one.";
  // Stakes on their way in count, so nobody pays for a place that isn't there.
  if (race.racers.length + race.entering.size >= MAX_RACERS) return "The grid is full.";
  return null;
}

export function enterRace(races: Races, race: LiveRace, id: number, name: string): void {
  race.racers.push({ id, name, car: null, slot: 0, passed: 0, ms: null, isOut: false });
  // Whoever called it pulled out while this one was on their way in.
  if (!racerIn(race, race.by)) race.by = id;
  races.isStale = true;
}

/**
 * Takes somebody out of a race that hasn't been to the grid. Returns who had coins on them, whose bets are off; when the
 * caller goes, the next to have entered has the start.
 */
export function withdraw(races: Races, race: LiveRace, id: number): number[] {
  race.racers = race.racers.filter((r) => r.id !== id);
  const backers = race.bets.filter((b) => b.on === id).map((b) => b.userId);
  race.bets = race.bets.filter((b) => b.on !== id);
  if (race.by === id && race.racers[0]) race.by = race.racers[0].id;
  races.isStale = true;
  return backers;
}

/** To the grid, everybody in the order they entered. */
export function toGrid(races: Races, race: LiveRace, now: number): void {
  race.phase = "grid";
  race.goAt = race.until = now + GRID_MS;
  race.racers.forEach((r, slot) => {
    r.slot = slot;
  });
  races.isStale = true;
}

/** It is over, and how; `why` calls it off. */
export function endRace(races: Races, race: LiveRace, now: number, why: string | null = null): void {
  race.result = resultOf(race, why);
  race.phase = "over";
  race.until = now + (race.result.calledOff === null ? OVER_MS : CALLED_OFF_MS);
  races.isStale = true;
}

/** A racer's car went from `from` (at `began`) to `to` by `now`: the gates it drove through. */
export function raced(
  races: Races,
  race: LiveRace,
  id: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  began: number,
  now: number,
): void {
  const racer = racerIn(race, id);
  if (race.goAt === null || !racer || !isRunning(racer)) return;
  const course = courseIn(race);
  const { passed, at } = advance(course, racer.passed, from, to);
  if (passed === racer.passed) return;
  racer.passed = passed;
  races.isStale = true;
  if (passed < gatesIn(course)) return;
  // Between two words of where it was, the flag is where it was driven through.
  racer.ms = Math.max(0, Math.round(began + (now - began) * at - race.goAt));
  race.until = Math.min(race.until, now + LAST_HOME_MS);
}

/** Whoever isn't at the wheel of the car they started in is out. */
function dropOut(races: Races, race: LiveRace, isAtWheel: (id: number, car: number) => boolean): void {
  for (const r of race.racers) {
    if (!isRunning(r) || isAtWheel(r.id, race.cars.get(r.id)!)) continue;
    r.isOut = true;
    races.isStale = true;
  }
}

/**
 * On to the next phase, when it is time: `grid` for the world to put the cars there (`toGrid`), `gone` once the result
 * has been up and paid, or everybody pulled out. Ending it (`endRace`) and the lights are done here.
 */
export function beatRace(
  races: Races,
  race: LiveRace,
  now: number,
  isAtWheel: (id: number, car: number) => boolean,
): "grid" | "gone" | null {
  if (race.phase === "over") return now >= race.until && race.isPaid ? "gone" : null;
  if (race.phase === "open") {
    if (race.entering.size + race.betting.size > 0) return null;
    if (race.racers.length === 0) return "gone";
    if (now < race.until) return null;
    if (race.racers.length >= fewest(race)) return "grid";
    endRace(races, race, now, "Nobody took the bet.");
    return null;
  }
  dropOut(races, race, isAtWheel);
  if (race.phase === "grid" && now >= race.goAt!) {
    race.phase = "racing";
    race.until = race.goAt! + limitOf(courseIn(race));
    races.isStale = true;
  }
  if (race.phase === "racing" && (now >= race.until || !race.racers.some(isRunning)))
    endRace(races, race, now);
  return null;
}

/** A race without what only the world needs. */
const shown = ({ entering, betting, cars, isPaying, payAt, ...race }: LiveRace): Race => race;

export const allRaces = (races: Races): Race[] =>
  races.list.filter((r) => r.racers.length > 0 || r.phase === "over").map(shown);

/** Every race, when any has changed since the last time; else null. */
export function takeRaces(races: Races): Race[] | null {
  if (!races.isStale) return null;
  races.isStale = false;
  return allRaces(races);
}
