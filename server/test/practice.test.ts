/** Practising a course (`town-practice.ts`): everybody on a clock of their own, over and over; and through a real server. */
import { describe, expect, test } from "bun:test";
import { type CarNews, readCars } from "@tokenmaxxing/core/cars.ts";
import { byBest, type Practice, type SetOut, startOf } from "@tokenmaxxing/core/practice.ts";
import { courseOf, gatesOf, type Race, slotOf } from "@tokenmaxxing/core/races.ts";
import {
  allPractices,
  beatPractices,
  newPractices,
  practiceOf,
  practiceWith,
  practised,
  setOut,
  stopPractice,
  takePractices,
} from "../src/town-practice.ts";
import { eventually } from "./eventually.ts";
import { rich } from "./rivet.ts";
import { arrivedIn, connect } from "./world-client.ts";

const drag = courseOf("drag")!;
const ring = courseOf("ring")!;
const CALL = { course: "drag", tune: "level", route: null } as const;
const start = slotOf(drag, 0);
const flag = gatesOf(drag).at(-1)!;
const car = { id: 7, model: "r1" };
const PULL = 8;

/** Ada at the drag strip's start, for her first go. */
function atStart() {
  const all = newPractices();
  const drags = practiceOf(all, CALL, drag);
  setOut(all, drags, { id: 1, name: "ada" }, car, start);
  return { all, drags, ada: () => drags.runners.find((r) => r.id === 1)! };
}

describe("a practice", () => {
  test("those at one course in one tune are together, and any other is another", () => {
    const { all, drags } = atStart();
    expect(practiceOf(all, CALL, drag)).toBe(drags);
    expect(practiceOf(all, { ...CALL, tune: "open" }, drag)).not.toBe(drags);
    const rings = practiceOf(all, { ...CALL, course: "ring" }, ring);
    setOut(all, drags, { id: 2, name: "bo" }, { ...car, id: 8 }, start);
    // On to another, one has left the first; and with the last one gone it is gone too.
    setOut(all, rings, { id: 1, name: "ada" }, car, start);
    expect(practiceWith(all, 1)).toBe(rings);
    expect(drags.runners.map((r) => r.id)).toEqual([2]);
    stopPractice(all, 2);
    expect(all.list).not.toContain(drags);
    expect(allPractices(all).some((p) => "goes" in p)).toBe(false);
  });

  test("the clock starts as one pulls away, and stops at the flag; again, and the best stands", () => {
    const { all, drags, ada } = atStart();
    takePractices(all);
    const stood = { x: start.x, y: start.y };
    practised(all, drags, 1, stood, stood, 1_000, 1_100, PULL);
    // A tile in, at such a pull, is half a second after it set off.
    const off = { x: start.x + 1, y: start.y };
    practised(all, drags, 1, stood, off, 9_000, 10_000, PULL);
    // The gates one goes through are one's own business.
    expect(takePractices(all)).toBeNull();
    practised(all, drags, 1, off, { x: flag.x - 1, y: start.y }, 10_000, 15_000, PULL);
    practised(
      all,
      drags,
      1,
      { x: flag.x - 1, y: start.y },
      { x: flag.x + 1, y: start.y },
      15_000,
      15_100,
      PULL,
    );
    expect(ada()).toMatchObject({ run: 1, ms: 5_550, best: 5_550 });
    expect(takePractices(all)).toHaveLength(1);
    // Round is round: driving on changes nothing.
    practised(all, drags, 1, stood, { x: flag.x + 9, y: start.y }, 20_000, 30_000, PULL);
    expect(ada().ms).toBe(5_550);

    const again = (ms: number) => {
      setOut(all, drags, { id: 1, name: "ada" }, car, start);
      expect(ada().ms).toBeNull();
      practised(all, drags, 1, stood, { x: flag.x + 1e-6, y: start.y }, 40_000, 40_000 + ms, 1e-9);
      return ada();
    };
    expect(again(6_000)).toMatchObject({ run: 2, best: 5_550 });
    expect(again(5_000).best).toBeLessThanOrEqual(5_000);
    expect(ada().run).toBe(3);
  });

  test("out of the car is out of it", () => {
    const { all } = atStart();
    beatPractices(all, (id, at) => id === 1 && at === car.id);
    expect(practiceWith(all, 1)).toBeDefined();
    beatPractices(all, () => false);
    expect(all.list).toEqual([]);
  });

  test("one sets out from the front, or behind whoever stands there", () => {
    expect(startOf(drag, [])).toEqual(slotOf(drag, 0));
    expect(startOf(drag, [slotOf(drag, 0)])).toEqual(slotOf(drag, 1));
    expect(
      startOf(
        drag,
        Array.from({ length: 8 }, (_, k) => slotOf(drag, k)),
      ),
    ).toEqual(slotOf(drag, 0));
  });

  test("the best are first, and whoever isn't round yet last", () => {
    const { drags } = atStart();
    const runner = (id: number, best: number | null) => ({ ...drags.runners[0]!, id, best });
    expect(byBest([runner(1, null), runner(2, 9), runner(3, null), runner(4, 5)]).map((r) => r.id)).toEqual([
      4, 2, 1, 3,
    ]);
  });
});

/** A tab out in town, and what it last heard of the practices, the races and the cars. */
async function inTown(name: string) {
  const user = await rich(name);
  const c = await connect(user.token);
  const heard = {
    practices: c.snap.practices as Practice[],
    races: [] as Race[],
    cars: new Map<number, CarNews>(),
  };
  c.conn.on("practices", (now: Practice[]) => {
    heard.practices = now;
  });
  c.conn.on("races", (now: Race[]) => {
    heard.races = now;
  });
  c.conn.on("cars", (wire: string) => {
    for (const news of readCars(wire).cars) heard.cars.set(news.id, { ...heard.cars.get(news.id), ...news });
  });
  return { ...c, user, id: user.userId, heard };
}

test("alone at once, somebody comes along, and when they race it they have practised enough", async () => {
  const [ada, bo] = await Promise.all([inTown("prac"), inTown("prac")]);
  const call = { course: "drag", tune: "level" };
  // The Tavern is no place to drive.
  await expect(ada.conn.practise(call)).rejects.toMatchObject({ code: "not_in_town" });
  await Promise.all(
    [ada, bo].map(async (u) => {
      await u.conn.goTo("town");
      await arrivedIn(u, "town");
    }),
  );
  await expect(ada.conn.practise({ course: "nowhere", tune: "level" })).rejects.toMatchObject({
    code: "bad_race",
  });
  await expect(ada.conn.practiseAgain()).rejects.toMatchObject({ code: "gone" });

  const at: SetOut = await ada.conn.practise(call);
  expect(at).toMatchObject({ x: start.x, y: start.y, run: 1 });
  const hers = () => bo.heard.practices.find((p) => p.id === at.practice);
  await eventually(() => expect(hers()?.runners).toMatchObject([{ id: ada.id, car: "corollama", ms: null }]));
  const report = (x: number) => ada.conn.carReport({ x, y: at.y, a: at.a, speed: 5, steer: 0, flags: 0 });
  await Bun.sleep(150);
  // Off when she likes: there are no lights. Not to the flag at a bound, though.
  expect(await report(at.x + 0.5)).toBeNull();
  expect(await report(flag.x + 1)).toMatchObject({ speed: 0 });
  expect(await ada.conn.practiseAgain()).toMatchObject({ x: start.x, practice: at.practice, run: 2 });

  // Bo stands behind her, and is at the same.
  const beside: SetOut = await bo.conn.practiseWith(at.practice);
  expect(beside).toMatchObject({ practice: at.practice, run: 1, x: slotOf(drag, 1).x });
  await eventually(() => expect(hers()?.runners.map((r) => r.id)).toEqual([ada.id, bo.id]));

  // One may be in a race that is still open, and go on practising until the grid.
  await ada.conn.raceCall({ ...call, stake: 0, split: "all" });
  await eventually(() => expect(ada.heard.races[0]).toMatchObject({ phase: "open" }));
  expect(await ada.conn.practiseAgain()).toMatchObject({ run: 3 });
  await ada.conn.raceStart(ada.heard.races[0]!.id);
  await eventually(() => expect(ada.heard.races[0]).toMatchObject({ phase: "grid" }));
  await eventually(() => expect(hers()?.runners.map((r) => r.id)).toEqual([bo.id]));
  await expect(ada.conn.practise(call)).rejects.toMatchObject({ code: "racing" });

  // Enough, and still at the wheel; what they were in, they are in.
  await bo.conn.practiseStop();
  await eventually(() => expect(hers()).toBeUndefined());
  expect([...bo.heard.cars.values()].some((c) => c.seats?.[0] === bo.id)).toBe(true);

  // One's own drawing, called after whoever drew it: round Lille By, and one through a wall.
  const points = [60, 5, 76, 5, 76, -21, 45, -21, 45, 5].map((v) => v * 2);
  const own = { course: "drawn", tune: "open", drawing: { points, laps: 1 } };
  await expect(
    bo.conn.practise({ ...own, drawing: { points: [18, 22, 90, 10], laps: 1 } }),
  ).rejects.toMatchObject({ code: "bad_race" });
  const drawn: SetOut = await bo.conn.practise(own);
  await eventually(() =>
    expect(ada.heard.practices).toMatchObject([
      { id: drawn.practice, tune: "open", route: { name: `${bo.user.name}'s course` } },
    ]),
  );
  // Out of the car, and it is over.
  await bo.conn.carLeave();
  await eventually(() => expect(ada.heard.practices).toEqual([]));
  await Promise.all([ada, bo].map((u) => u.conn.dispose()));
});
