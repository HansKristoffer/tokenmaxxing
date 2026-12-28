/** What the race screens say and work out (`Races.tsx`, `RaceHud.tsx`, `RaceBox.tsx`), without React, so it is tested. */
import { odds } from "@tokenmaxxing/core/games/payouts.ts";
import {
  type Course,
  isRunning,
  lengthOf,
  type Race,
  type Racer,
  type RaceTime,
  racerIn,
  raceTime,
  turnsOf,
} from "@tokenmaxxing/core/races.ts";
import { metresOf } from "../../drive/route.ts";
import { coins } from "../format.ts";

export const ordinal = (n: number): string => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};

/** "896 m · 2 laps · 8 turns". */
export function factsOf(course: Course): string {
  const { turns } = turnsOf(course);
  return [
    `${metresOf(lengthOf(course)).toLocaleString("en-GB")} m`,
    course.laps === null ? "one way" : course.laps === 1 ? "one lap" : `${course.laps} laps`,
    turns === 0 ? "no turns" : `${turns} turns`,
  ].join(" · ");
}

/** Whole seconds until `at`, never less than none. */
export const secondsTo = (at: number, now: number): number => Math.max(0, Math.ceil((at - now) / 1000));

/** What there is to win: the pot, or nothing but the time. */
export const potOf = (race: Pick<Race, "stake" | "racers">): number => race.stake * race.racers.length;

/** Where a race is at, in a few words. */
export function stageOf(race: Race, now: number): string {
  if (race.phase === "open") return `off in ${secondsTo(race.until, now)} s`;
  if (race.phase === "grid") return `lights in ${secondsTo(race.goAt!, now)} s`;
  if (race.phase === "racing") return "on now";
  return race.result?.calledOff ? "called off" : "over";
}

/** What a coin on `id` pays if they win: "×1.8"; nothing while nobody has backed them. */
export function oddsOf(race: Race, id: number): string | null {
  const x = odds(race.bets, id);
  return x === null ? null : `×${x.toFixed(1)}`;
}

/** What somebody took home, pot and bets together. */
export const takenBy = (race: Race, id: number): number =>
  [...(race.result?.pot ?? []), ...(race.result?.bets ?? [])]
    .filter((c) => c.id === id)
    .reduce((n, c) => n + c.coins, 0);

/** Their place when it is over, from 1; null for one who wasn't in it. */
export function placeOf(race: Race, id: number): number | null {
  const at = race.result?.places.findIndex((group) => group.includes(id)) ?? -1;
  return at < 0 ? null : at + 1;
}

/** What is said of a racer at the end of their line: their time, or that they are out. */
export const doneSays = (r: Racer, isOver: boolean): string | null =>
  r.ms !== null ? raceTime(r.ms) : r.isOut ? "out" : isOver && isRunning(r) ? "not home" : null;

/**
 * How a go of mine went that took `ms`: against the best I had before it, and the best in the book, which is somebody's
 * race and not to be beaten here.
 */
export function goSays(
  ms: number,
  before: number | null,
  book: Pick<RaceTime, "ms" | "name"> | null,
): string {
  const off = (n: number) => `${(Math.abs(n) / 1000).toFixed(2)} s`;
  const mine =
    before === null
      ? "Your first time round"
      : ms < before
        ? `${off(before - ms)} better than your best`
        : `${off(ms - before)} off your best`;
  if (!book) return mine;
  const theirs =
    ms < book.ms ? "faster than anybody has raced it" : `${off(ms - book.ms)} off ${book.name}'s race`;
  return `${mine} · ${theirs}`;
}

/** "Ada", "Ada and Bo", "Ada and 2 more". */
export function whoSays(names: readonly string[]): string {
  const [first, second] = names;
  if (names.length < 3) return second ? `${first} and ${second}` : (first ?? "");
  return `${first} and ${names.length - 1} more`;
}

/** How my race went, for the middle of the screen: null until I'm home or it is over. */
export function verdictOf(race: Race, me: number): { title: string; line: string } | null {
  const mine = racerIn(race, me);
  if (!mine) return null;
  const { result } = race;
  if (result?.calledOff)
    return { title: "No race", line: `${result.calledOff} Everybody has their coins back.` };
  if (mine.isOut) return null;
  const time = mine.ms === null ? null : raceTime(mine.ms);
  if (!result) {
    if (!time) return null;
    // Whoever is home already is ahead for good; the others come in behind.
    const place = race.racers.filter((r) => r.ms !== null && r.ms < mine.ms!).length + 1;
    return {
      title: race.racers.length > 1 ? ordinal(place) : time,
      line: "Waiting for the others to come home.",
    };
  }
  const place = placeOf(race, me)!;
  const won = takenBy(race, me);
  const record = race.record?.id === me ? "A new best time" : null;
  const money =
    race.stake === 0
      ? null
      : won > 0
        ? `You take ${coins(won)}`
        : `Your ${coins(race.stake)} went to somebody faster`;
  const says = [race.racers.length > 1 ? time : null, money, record].filter(Boolean);
  return {
    title: race.racers.length > 1 ? ordinal(place) : (time ?? "Not home"),
    line: says.join(" · ") || "Nobody saw it but the clock.",
  };
}
