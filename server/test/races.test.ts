/** Street races: how one goes from phase to phase, and what becomes of the coins (`town-races.ts`, `town/races.ts`). */
import { beforeEach, describe, expect, test } from "bun:test";
import {
  CALLED_OFF_MS,
  type Call,
  courseOf,
  GRID_MS,
  gatesIn,
  gatesOf,
  LAST_HOME_MS,
  layOf,
  limitOf,
  MAX_RACERS,
  OPEN_MS,
  OVER_MS,
} from "@tokenmaxxing/core/races.ts";
import type { TxSql } from "../src/actors/shared.ts";
import { heldIn, hold, setBalance, wallet } from "../src/town/coins.ts";
import { gameStats } from "../src/town/games.ts";
import {
  type RaceSettle,
  raceBetsRef,
  raceRef,
  raceTimes,
  releaseRaces,
  settleRace,
} from "../src/town/races.ts";
import {
  allRaces,
  beatRace,
  enterRace,
  entryRefused,
  type LiveRace,
  newRaces,
  nextRaceId,
  openRace,
  type Races,
  raced,
  raceOn,
  raceWith,
  takeRaces,
  toGrid,
  withdraw,
} from "../src/town-races.ts";
import { addUser, townDb } from "./memory-sql.ts";

const CALL: Call = { course: "drag", tune: "level", stake: 50, split: "all" };
const T0 = 1_000_000;
const always = () => true;

/** A race called at `T0` with racers 1 to `n` in it. */
function called(n: number, call: Partial<Call> = {}): { races: Races; race: LiveRace } {
  const races = newRaces();
  const race = openRace(races, nextRaceId(races, T0), { ...CALL, ...call }, 1, T0);
  race.entering.clear();
  for (let id = 1; id <= n; id++) enterRace(races, race, id, `p${id}`);
  return { races, race };
}

/** The same, driving: the lights went out at the returned time. */
function driving(n: number): { races: Races; race: LiveRace; go: number } {
  const { races, race } = called(n);
  toGrid(races, race, T0);
  for (const r of race.racers) race.cars.set(r.id, r.id);
  const go = T0 + GRID_MS;
  expect(beatRace(races, race, go, always)).toBeNull();
  expect(race.phase).toBe("racing");
  return { races, race, go };
}

const drag = courseOf("drag")!;
const [start, flag] = [gatesOf(drag)[0]!, gatesOf(drag).at(-1)!];
const behind = { x: start.x - 1, y: start.y };
const past = { x: flag.x + 1, y: flag.y };

describe("a race, phase by phase", () => {
  test("nobody hears of it before its caller's stake is in", () => {
    const races = newRaces();
    const race = openRace(races, 1, CALL, 7, T0);
    expect(allRaces(races)).toEqual([]);
    expect(raceOn(races, drag)).toBe(race);
    enterRace(races, race, 7, "ada");
    race.entering.delete(7);
    const [heard] = takeRaces(races)!;
    expect(heard).toMatchObject({ id: 1, by: 7, phase: "open", racers: [{ id: 7, name: "ada" }] });
    for (const own of ["entering", "betting", "cars", "isPaying", "payAt"])
      expect(heard).not.toHaveProperty(own);
    expect(takeRaces(races)).toBeNull();
  });

  test("it goes to the grid when its time is up and every stake is in, with somebody to beat", () => {
    const { races, race } = called(2);
    expect(beatRace(races, race, T0 + OPEN_MS - 1, always)).toBeNull();
    race.entering.add(3);
    expect(beatRace(races, race, T0 + OPEN_MS, always)).toBeNull();
    race.entering.clear();
    expect(beatRace(races, race, T0 + OPEN_MS, always)).toBe("grid");

    const alone = called(1);
    expect(beatRace(alone.races, alone.race, T0 + OPEN_MS, always)).toBeNull();
    expect(alone.race.result?.calledOff).toEqual(expect.any(String));
    const free = called(1, { stake: 0 });
    expect(beatRace(free.races, free.race, T0 + OPEN_MS, always)).toBe("grid");
  });

  test("one place each, no more than the grid holds, and none for who bet on it", () => {
    const { races, race } = called(MAX_RACERS - 1);
    race.bets.push({ userId: 90, on: 1, amount: 5 });
    expect(entryRefused(races, race, 1)).toEqual(expect.any(String));
    expect(entryRefused(races, race, 90)).toEqual(expect.any(String));
    expect(entryRefused(races, race, 50)).toBeNull();
    race.entering.add(50);
    expect(entryRefused(races, race, 50)).toEqual(expect.any(String));
    expect(entryRefused(races, race, 51)).toEqual(expect.any(String));
    expect(entryRefused(races, undefined, 51)).toEqual(expect.any(String));
  });

  test("who pulls out takes the bets on them along, and the caller hands on the start", () => {
    const { races, race } = called(3);
    race.bets.push({ userId: 8, on: 1, amount: 5 }, { userId: 9, on: 2, amount: 5 });
    expect(withdraw(races, race, 1)).toEqual([8]);
    expect(race.bets.map((b) => b.userId)).toEqual([9]);
    expect(race.by).toBe(2);
    withdraw(races, race, 2);
    withdraw(races, race, 3);
    expect(beatRace(races, race, T0, always)).toBe("gone");
  });

  test("home by the moment the flag was passed; the rest have a while, then it is over", () => {
    const { races, race, go } = driving(3);
    // Two words of it 100 ms apart, the flag halfway between them.
    raced(races, race, 1, behind, { x: flag.x - 1, y: flag.y }, go, go + 5_000);
    expect(race.racers[0]).toMatchObject({ passed: gatesIn(drag) - 1, ms: null });
    raced(races, race, 1, { x: flag.x - 1, y: flag.y }, past, go + 5_000, go + 5_100);
    expect(race.racers[0]!.ms).toBe(5_050);
    expect(race.until).toBe(go + 5_100 + LAST_HOME_MS);
    // Home is out of it: free to call another.
    expect(raceWith(races, 1)).toBeUndefined();
    expect(raceWith(races, 2)).toBe(race);

    beatRace(races, race, go + 6_000, (id) => id !== 2);
    expect(race.racers.map((r) => r.isOut)).toEqual([false, true, false]);
    raced(races, race, 2, behind, past, go + 6_000, go + 6_100);
    expect(race.racers[1]!.ms).toBeNull();

    beatRace(races, race, race.until, always);
    expect(race.result).toMatchObject({ places: [[1], [3], [2]], pot: [{ id: 1, coins: 150 }] });
    const over = race.until - OVER_MS;
    expect(beatRace(races, race, over + OVER_MS, always)).toBeNull();
    race.isPaid = true;
    expect(beatRace(races, race, over + OVER_MS, always)).toBe("gone");
  });

  test("it ends as the last is home, and is called off when nobody is", () => {
    const { races, race, go } = driving(2);
    for (const id of [1, 2]) raced(races, race, id, behind, past, go, go + 4_000);
    beatRace(races, race, go + 4_000, always);
    expect(race.phase).toBe("over");

    const lost = driving(2);
    beatRace(lost.races, lost.race, lost.go + limitOf(drag), always);
    expect(lost.race.result).toMatchObject({ places: [], calledOff: expect.any(String) });
    expect(lost.race.until).toBe(lost.go + limitOf(drag) + CALLED_OFF_MS);
  });

  test("an id is never given twice, not even by a clock that was put back", () => {
    const races = newRaces();
    expect([nextRaceId(races, 100), nextRaceId(races, 100), nextRaceId(races, 50)]).toEqual([100, 101, 102]);
  });
});

describe("the coins", () => {
  const NOW = Date.UTC(2026, 9, 24, 10);
  const RICH = 1_000;
  let sql: TxSql;
  beforeEach(async () => {
    sql = (await townDb()).sql;
    for (const id of [1, 2, 3, 4]) {
      await addUser(sql, id);
      await setBalance(sql, id, RICH, NOW);
    }
  });
  const balance = async (id: number) => (await wallet(sql, id, NOW)).balance;
  const balances = () => Promise.all([1, 2, 3, 4].map(balance));
  const put = async (race: number, stake: number) => {
    const entries = [1, 2].map((userId) => ({ userId, amount: stake }));
    await hold(sql, raceRef(race), "stake", entries, {}, NOW);
    await hold(sql, raceBetsRef(race), "bet", [{ userId: 3, amount: 20 }], {}, NOW);
    await hold(sql, raceBetsRef(race), "bet", [{ userId: 4, amount: 30 }], {}, NOW);
  };
  const run = (id: number, more: Partial<RaceSettle> = {}): RaceSettle => ({
    id,
    lay: layOf(drag),
    tune: "level",
    stake: 100,
    racers: [
      { id: 1, place: 1, car: "f40", ms: 7_000 },
      { id: 2, place: 2, car: "corollama", ms: 7_500 },
    ],
    pot: [{ id: 1, coins: 200 }],
    bets: [
      { userId: 3, on: 1, amount: 20 },
      { userId: 4, on: 2, amount: 30 },
    ],
    winnings: [{ id: 3, coins: 50 }],
    isBetsBack: false,
    ...more,
  });

  test("go to who won them, once, however often the world asks", async () => {
    await put(5, 100);
    expect(await balances()).toEqual([900, 900, 980, 970]);
    expect(await settleRace(sql, run(5), NOW)).toEqual({ id: 1, ms: 7_000 });
    expect(await balances()).toEqual([1_100, 900, 1_030, 970]);
    await settleRace(sql, run(5), NOW);
    expect(await balances()).toEqual([1_100, 900, 1_030, 970]);
    expect(await gameStats(sql, 1)).toMatchObject({ played: 1, wins: 1, net: 100, biggestPot: 200 });
    expect(await releaseRaces(sql, NOW)).toBe(0);
  });

  test("a stake left behind by somebody who pulled out goes back to them, and not into the pot", async () => {
    await put(6, 100);
    await hold(sql, raceRef(6), "stake", [{ userId: 4, amount: 100 }], {}, NOW);
    await settleRace(sql, run(6), NOW);
    expect(await balances()).toEqual([1_100, 900, 1_030, 970]);
    expect((await heldIn(sql, raceRef(6))).size).toBe(0);
  });

  test("come back from every race a world forgot, and from no race that was paid", async () => {
    await put(7, 100);
    await settleRace(sql, run(7), NOW);
    await put(8, 40);
    expect(await releaseRaces(sql, NOW)).toBe(2);
    expect(await balances()).toEqual([1_100, 900, 1_030, 970]);
    expect(await releaseRaces(sql, NOW)).toBe(0);
  });

  test("a payout that would make coins is refused, and nothing of it is written", async () => {
    await put(9, 100);
    await expect(settleRace(sql, run(9, { winnings: [{ id: 3, coins: 51 }] }), NOW)).rejects.toThrow();
    expect(await balances()).toEqual([900, 900, 980, 970]);
    expect(await raceTimes(sql, [layOf(drag)])).toEqual([]);
  });

  test("each player's best stands in the book, by course and by cars; alone is no game played", async () => {
    const alone = (id: number, ms: number | null, tune: "level" | "open" = "level"): RaceSettle =>
      run(id, {
        stake: 0,
        tune,
        racers: [{ id: 2, place: 1, car: "gpti", ms }],
        pot: [],
        bets: [],
        winnings: [],
      });
    expect(await settleRace(sql, alone(1, 9_000), NOW)).toEqual({ id: 2, ms: 9_000 });
    expect(await settleRace(sql, alone(2, 9_500), NOW)).toBeNull();
    expect(await settleRace(sql, alone(3, 8_000), NOW)).toEqual({ id: 2, ms: 8_000 });
    expect(await settleRace(sql, alone(4, 9_900, "open"), NOW)).toEqual({ id: 2, ms: 9_900 });
    expect((await raceTimes(sql, [layOf(drag)])).map((t) => [t.userId, t.tune, t.ms, t.car])).toEqual([
      [2, "level", 8_000, "gpti"],
      [2, "open", 9_900, "gpti"],
    ]);
    // A course that has grown since is another: its book is empty, and the old one's is not asked for.
    expect(await raceTimes(sql, ["limits.new"])).toEqual([]);
    expect(await raceTimes(sql, "limits.new")).toEqual([]);
    expect(await gameStats(sql, 2)).toBeNull();
  });
});
