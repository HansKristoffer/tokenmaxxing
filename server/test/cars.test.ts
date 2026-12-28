/** Cars through a real server (`town-cars.ts`, `world`'s car actions), and the fleet's own housekeeping. */
import { describe, expect, test } from "bun:test";
import {
  BAYS,
  type CarAnswer,
  type CarNews,
  GARAGE_AT,
  HOME_AFTER_MS,
  REACH,
  readCars,
  TOWN_BIKE,
  TOWN_CAR,
} from "@tokenmaxxing/core/cars.ts";
import { DISTRICTS, type ThingUsed } from "@tokenmaxxing/core/district.ts";
import { groundOf, NARROWEST } from "@tokenmaxxing/core/drive.ts";
import { townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import { TOWN_SPAWN, townMap } from "@tokenmaxxing/core/maps.ts";
import { courseOf, type Race, racerIn, slotOf } from "@tokenmaxxing/core/races.ts";
import { DIRS, route } from "@tokenmaxxing/core/world.ts";
import {
  alight,
  beat,
  board,
  carOn,
  newFleet,
  reachOf,
  report,
  riders,
  shown,
  stepOff,
  type TownCar,
  takeNews,
  takeOut,
} from "../src/town-cars.ts";
import { eventually } from "./eventually.ts";
import { admin, admit, rich } from "./rivet.ts";
import { connect, streetsWithoutCart, walk } from "./world-client.ts";

type User = Awaited<ReturnType<typeof rich>>;

/** A tab of `u`'s, standing in town, and what it has heard of the cars. */
async function inTown(u: User) {
  const c = await connect(u.token);
  const heard = { cars: [] as CarNews[], horns: [] as number[], things: [] as ThingUsed[] };
  c.conn.on("cars", (wire: string) => heard.cars.push(...readCars(wire).cars));
  c.conn.on("horn", (id: number) => heard.horns.push(id));
  c.conn.on("thingUsed", (t: ThingUsed) => heard.things.push(t));
  let at = c.snap.players.find((p) => p.id === u.userId)!;
  if (c.snap.room !== "town") {
    await c.conn.goTo("town");
    await eventually(() => expect(c.events.snapshots.at(-1)?.room).toBe("town"));
    at = c.events.snapshots.at(-1)!.players.find((p) => p.id === u.userId)!;
  }
  const snap = c.snap.room === "town" ? c.snap : c.events.snapshots.at(-1)!;
  return { ...c, heard, snap, at: [at.x, at.y] as [number, number] };
}

/** Walks to the nearest tile from which `near` holds; put back on the way (too quick on a busy machine), on from there. */
async function walkWhere(c: Awaited<ReturnType<typeof inTown>>, near: (x: number, y: number) => boolean) {
  const map = streetsWithoutCart();
  for (let tries = 0; tries < 20 && !near(...c.at); tries++) {
    const ways = [];
    for (let y = map.y0; y < map.y0 + map.height; y++)
      for (let x = map.x0; x < map.x0 + map.width; x++) {
        if (!map.walkable(x, y) || map.kind(x, y).portal || !near(x, y)) continue;
        const way = route(map, c.at, [x, y]);
        if (way) ways.push({ way, at: [x, y] as [number, number] });
      }
    const best = ways.sort((a, b) => a.way.length - b.way.length)[0]!;
    c.at = best.at;
    for (const dir of best.way) {
      const [put] = await walk(c.conn, [dir]);
      if (!put || !("x" in put)) continue;
      c.at = [put.x, put.y];
      break;
    }
  }
}

const inCar = (answer: CarAnswer) => {
  if ("notice" in answer) throw new Error(answer.notice);
  return answer;
};
/** Where `car` would be `tiles` further on the way it points. */
const onward = (car: { x: number; y: number; a: number }, tiles: number) => ({
  x: car.x + Math.cos(car.a) * tiles,
  y: car.y + Math.sin(car.a) * tiles,
  a: car.a,
  speed: 2,
  steer: 0,
  flags: 1,
});

describe("cars in town", () => {
  test("you buy one, take it out, drive it, give a lift and get out; a stranger can't drive it", async () => {
    const ada = await rich("car", 1000);
    const bo = await rich("car");
    await ada.town.buy("car.corollama");
    await expect(ada.town.buy("car.corollama")).rejects.toMatchObject({ code: "owned" });
    await expect(ada.town.buy("car.priors")).rejects.toMatchObject({ code: "not_for_sale" });

    const a = await inTown(ada);
    // The town's own cars stand in their bays for whoever comes.
    expect(readCars(a.snap.cars).cars.filter((c) => c.kind === "town")).toHaveLength(BAYS.length);
    expect(await a.conn.carTake("f40", 0)).toHaveProperty("notice");
    const { car, seat } = inCar(await a.conn.carTake("corollama", 3));
    expect(seat).toBe(0);
    expect(car).toMatchObject({ kind: "own", owner: ada.userId, paint: 3 });
    expect(await a.conn.step("left")).toMatchObject({ state: "drive" });

    await Bun.sleep(150);
    expect(await a.conn.carReport(onward(car, 0.4))).toBeNull();
    await eventually(() =>
      expect(a.heard.cars.findLast((c) => c.id === car.id)?.x).toBeCloseTo(onward(car, 0.4).x, 1),
    );
    // Further than it could have got: sent back to where it is.
    const back = await a.conn.carReport(onward(car, 40));
    expect(back?.x).toBeCloseTo(onward(car, 0.4).x, 1);
    expect(back?.speed).toBe(0);
    await a.conn.carHorn();
    await eventually(() => expect(a.heard.horns).toContain(car.id));

    const b = await inTown(bo);
    const stopped = { ...car, ...onward(car, 0.4) };
    expect(await a.conn.carReport({ ...stopped, speed: 0 })).toBeNull();
    await walkWhere(b, (x, y) => reachOf(stopped, x + 0.5, y + 0.5) <= REACH - 0.3);
    const lift = inCar(await b.conn.carEnter(car.id));
    expect(lift.seat).toBe(1);
    expect(lift.car.seats.slice(0, 2)).toEqual([ada.userId, bo.userId]);
    // The driver gets out; the passenger stays, and it isn't theirs to drive.
    expect(await a.conn.carLeave()).toMatchObject({ state: "idle", room: "town" });
    expect(await b.conn.carShift()).toHaveProperty("notice");
    expect(await b.conn.carLeave()).toMatchObject({ state: "idle" });
    expect(await b.conn.carEnter(car.id)).toEqual({ notice: `🔒 That's ${ada.name}'s Tokenota.` });
    // Closing the tab gets you out.
    const again = inCar(await a.conn.carTake("corollama", 0));
    await a.conn.dispose();
    await eventually(() =>
      expect(b.heard.cars.findLast((c) => c.id === again.car.id)?.seats?.[0]).toBeNull(),
    );
    await b.conn.dispose();
  });

  test("a bycykel is for whoever comes by, with a friend on the back, over the square, and into a race", async () => {
    const [ada, bo] = [await rich("bike", 500), await rich("bike", 500)];
    await expect(ada.town.buy("car.bycykel")).rejects.toMatchObject({ code: "not_found" });
    const [a, b] = [await inTown(ada), await inTown(bo)];
    const town = readCars(a.snap.cars).cars.filter((c) => c.kind === "town");
    expect(town.filter((c) => c.model === TOWN_CAR.model)).toHaveLength(1);
    // The rack on the square, by where everybody arrives.
    const near = (c: { x: number; y: number }) => Math.hypot(c.x - TOWN_SPAWN[0], c.y - TOWN_SPAWN[1]);
    const bikes = town.filter((c) => c.model === TOWN_BIKE.model && c.seats?.[0] === null);
    const bike = bikes.sort((p, q) => near(p) - near(q))[0]!;
    const where = { ...bike, model: bike.model!, kind: bike.kind!, owner: 0, paint: 0, seats: [] };
    const by = (x: number, y: number) => reachOf(where, x + 0.5, y + 0.5) <= REACH - 0.3;
    await walkWhere(a, by);
    await walkWhere(b, by);
    expect(inCar(await a.conn.carEnter(bike.id)).seat).toBe(0);
    expect(inCar(await b.conn.carEnter(bike.id)).seat).toBe(1);
    // Up over the paving, where no car is let.
    await Bun.sleep(150);
    expect(await a.conn.carReport(onward(bike, 0.5))).toBeNull();
    await eventually(() =>
      expect(b.heard.cars.findLast((c) => c.id === bike.id)?.y).toBeCloseTo(onward(bike, 0.5).y, 1),
    );

    let races: Race[] = [];
    a.conn.on("races", (now: Race[]) => {
      races = now;
    });
    const mine = () => races.find((r) => r.by === ada.userId);
    await a.conn.raceCall({ course: "ring", tune: "level", stake: 0, split: "all" });
    await eventually(() => expect(mine()).toBeDefined());
    await b.conn.raceEnter(mine()!.id);
    await a.conn.raceStart(mine()!.id);
    // Ada on the bycykel itself, brought to the grid; Bo, who sat behind, in a loaner of their own.
    await eventually(() => {
      const raced = [ada, bo].map((u) => a.heard.cars.findLast((c) => c.seats?.[0] === u.userId));
      expect(raced.map((c) => [c?.kind, c?.model])).toEqual([
        ["town", "bycykel"],
        ["own", "corollama"],
      ]);
      expect(raced[0]).toMatchObject({ id: bike.id, seats: [ada.userId, null] });
      const slot = slotOf(courseOf("ring")!, racerIn(mine()!, ada.userId)!.slot);
      expect(raced[0]!.x).toBeCloseTo(slot.x, 1);
      expect(raced[0]!.y).toBeCloseTo(slot.y, 1);
    });
    await Promise.all([a.conn.dispose(), b.conn.dispose()]);
  }, 30_000);

  test("the owner buys a company car from the wallet, and a colleague drives it", async () => {
    const owner = await rich("fleet");
    const co = await owner.town.createCompany("Motor Pool");
    const mate = await rich("fleet");
    await admit(owner, mate, co.id);
    await expect(owner.town.buyCompanyCar("priors")).rejects.toMatchObject({ code: "too_poor" });
    await admin().adminSetCompanyCoins(co.id, 5000);
    await expect(mate.town.buyCompanyCar("priors")).rejects.toMatchObject({ code: "not_owner" });
    await expect(owner.town.buyCompanyCar("f40")).rejects.toMatchObject({ code: "not_found" });
    await expect(owner.town.buyPiece("car.priors")).rejects.toMatchObject({ code: "not_found" });
    const { company } = await owner.town.buyCompanyCar("priors");
    expect(company.cars).toEqual([{ id: expect.any(Number), item: "car.priors" }]);
    expect(company.stored).toEqual([]);
    expect(company.wallet).toBe(5000 - 800);
    expect(company.log[0]).toMatchObject({ kind: "car", ref: "car.priors", amount: -800 });

    const m = await inTown(mate);
    const car = readCars(m.snap.cars).cars.find((c) => c.kind === "company" && c.owner === co.id)!;
    expect(car.model).toBe("priors");
    const where = { ...car, model: car.model!, kind: car.kind!, owner: car.owner!, paint: 0, seats: [] };
    await walkWhere(m, (x, y) => reachOf(where, x + 0.5, y + 0.5) <= REACH - 0.3);
    expect(inCar(await m.conn.carEnter(car.id)).seat).toBe(0);
    await Bun.sleep(150);
    expect(await m.conn.carReport(onward(car, 0))).toBeNull();
    expect(await m.conn.carLeave()).toMatchObject({ state: "idle" });
    await m.conn.dispose();
  });

  test("a thing of a quarter is used by whoever stands by it", async () => {
    const thing = DISTRICTS.flatMap((d) => d.things).find((t) => t.use);
    const u = await rich("thing");
    const c = await inTown(u);
    expect(await c.conn.useThing("nowhere.gong", 0)).toEqual(expect.any(String));
    // The quarters may have nothing to use yet.
    if (thing) {
      expect(await c.conn.useThing(thing.id, thing.use!.ways)).toEqual(expect.any(String));
      await walkWhere(c, (x, y) =>
        Object.values(DIRS).some(([dx, dy]) => {
          const [tx, ty] = [x + dx, y + dy];
          return tx >= thing.x && tx < thing.x + thing.w && ty >= thing.y && ty < thing.y + thing.h;
        }),
      );
      expect(await c.conn.useThing(thing.id, 0)).toBeNull();
      await eventually(() =>
        expect(c.heard.things).toContainEqual({ thing: thing.id, way: 0, userId: u.userId }),
      );
    }
    await c.conn.dispose();
  });
});

describe("Lille By", () => {
  const things = DISTRICTS.flatMap((d) => d.things);
  const flag = things.find((t) => t.id === "lille-by.flag")!;
  const table = things.find((t) => t.id === "lille-by.table")!;
  const bench = things.find((t) => t.id === "lille-by.bench-south")!;

  test("one toasts from one's seat at the table; the flag stays as it was left, and the toast does not", async () => {
    const [ada, bo] = [await rich("skaal"), await rich("skaal")];
    const a = await inTown(ada);
    // From south of the bench, facing it: E sits you down, and the table is right in front.
    await walkWhere(a, (x, y) => x >= bench.x && x < bench.x + bench.w && y === bench.y + 1);
    expect(await a.conn.useThing(table.id, 0)).toEqual(expect.any(String));
    expect(await a.conn.sit("up")).toMatchObject({ state: "sit", y: bench.y });
    expect(await a.conn.useThing(table.id, 1)).toBeNull();
    // Nothing further off than that from a seat.
    expect(await a.conn.useThing(flag.id, 1)).toEqual(expect.any(String));
    // Up, and back to where one came from.
    await a.conn.step("down");
    await walkWhere(a, (x, y) =>
      Object.values(DIRS).some(([dx, dy]) => x + dx === flag.x && y + dy === flag.y),
    );
    const before = Date.now();
    expect(await a.conn.useThing(flag.id, 1)).toBeNull();

    const b = await inTown(bo);
    expect(b.snap.things[flag.id]?.way).toBe(1);
    expect(b.snap.things[flag.id]!.at).toBeGreaterThanOrEqual(before);
    expect(b.snap.things[table.id]).toBeUndefined();
    await a.conn.useThing(flag.id, 0);
    await Promise.all([a.conn.dispose(), b.conn.dispose()]);
  });
});

describe("cars left standing", () => {
  test("go home after a while; your own goes back to the garage", () => {
    const fleet = newFleet();
    const town = [...fleet.cars.values()][0]!;
    Object.assign(town, { x: town.x + 5, emptyAt: 0 });
    const { car } = takeOut(fleet, 1, "veyrun", 0, { x: 0, y: 0, a: 0 }, 0);
    expect(board(fleet, car, { id: 2, companyId: null }, "ada", 0)).toEqual({ seat: 1 });
    car.seats = [null, null];
    car.emptyAt = 0;
    takeNews(fleet);
    beat(fleet, HOME_AFTER_MS - 1);
    expect(takeNews(fleet)).toBeNull();
    beat(fleet, HOME_AFTER_MS);
    expect(town).toMatchObject(town.home!);
    expect(fleet.cars.has(car.id)).toBe(false);
    const news = readCars(takeNews(fleet)!);
    expect(news.gone).toEqual([car.id]);
    expect(news.cars.map((c) => c.id)).toEqual([town.id]);
  });

  test("taking another car out sends the first one away, riders and all", () => {
    const fleet = newFleet();
    const first = takeOut(fleet, 1, "gpti", 0, { x: 0, y: 0, a: 0 }, 0).car;
    board(fleet, first, { id: 2, companyId: null }, "ada", 0);
    expect(shown(first).seats.slice(0, 2)).toEqual([1, 2]);
    expect(takeOut(fleet, 1, "gpti", 0, { x: 5, y: 0, a: 0 }, 1).left).toEqual([1, 2]);
    expect(fleet.cars.has(first.id)).toBe(false);
  });

  test("one of the town's is not sat in for ever; driving on, or a company's car, is another matter", () => {
    const fleet = newFleet();
    const [town, other] = [...fleet.cars.values()] as [TownCar, TownCar];
    board(fleet, town, { id: 1, companyId: null }, "", 0);
    board(fleet, other, { id: 2, companyId: null }, "", 0);
    other.usedAt = HOME_AFTER_MS;
    const { car: own } = takeOut(fleet, 3, "gpti", 0, { x: 0, y: 0, a: 0 }, 0);
    expect(beat(fleet, HOME_AFTER_MS - 1)).toEqual([]);
    expect(beat(fleet, HOME_AFTER_MS)).toEqual([town]);
    expect(riders(own)).toEqual([3]);
    alight(fleet, 1, HOME_AFTER_MS);
    expect(beat(fleet, HOME_AFTER_MS + 1)).toEqual([]);
  });
});

describe("the town's own people and a car that stands", () => {
  const at = { x: 10.5, y: 10.5, a: 0 };
  const parked = () => {
    const fleet = newFleet();
    return { fleet, car: takeOut(fleet, 1, "gpti", 0, at, 0).car };
  };

  test("it is on the tiles under it, and on none while it drives", () => {
    const { fleet, car } = parked();
    expect(carOn(fleet, 10, 10, 0)).toBe(car);
    expect(carOn(fleet, 11, 10, 0)).toBe(car);
    expect(carOn(fleet, 10, 12, 0)).toBeUndefined();
    car.speed = 5;
    expect(carOn(fleet, 10, 10, 0)).toBeUndefined();
    // Its driver gone quiet, it stands.
    expect(carOn(fleet, 10, 10, 60_000)).toBe(car);
  });

  test("one walks past what has two wheels: left in a gap in the wall it shuts nobody in", () => {
    const { fleet } = parked();
    const { car } = takeOut(fleet, 2, "r1", 0, { x: 0.5, y: 0.5, a: 0 }, 0);
    expect(reachOf(car, 0.5, 0.5)).toBe(0);
    expect(carOn(fleet, 0, 0, 0)).toBeUndefined();
  });

  test("whoever it stopped on walks out from under it, past what is in the way", () => {
    const { fleet } = parked();
    for (const isOpen of [() => true, (_x: number, y: number) => y >= 10]) {
      let spot: [number, number] = [11, 10];
      let steps = 0;
      for (let dir = stepOff(fleet, spot, 0, isOpen); dir; dir = stepOff(fleet, spot, 0, isOpen)) {
        spot = [spot[0] + DIRS[dir][0], spot[1] + DIRS[dir][1]];
        expect(isOpen(...spot)).toBe(true);
        expect(++steps).toBeLessThan(4);
      }
      expect(steps).toBeGreaterThan(0);
      expect(carOn(fleet, ...spot, 0)).toBeUndefined();
    }
    expect(stepOff(fleet, [10, 10], 0, () => false)).toBeUndefined();
  });
});

describe("where a driver says the car is", () => {
  const map = townMap([0, 1, 2]);
  const ground = groundOf(map, townSolids(map, []));
  const still = { a: 0, speed: 0, steer: 0, flags: 0 };

  test("on the road it is taken as said; on the square, on the other side of the wall, it is not", () => {
    const fleet = newFleet();
    // On the coast road, by the garage.
    const { car } = takeOut(fleet, 1, "veyrun", 0, { x: GARAGE_AT[0] + 4, y: 36, a: 0 }, 0);
    expect(report(car, { ...still, x: car.x + 2, y: 36 }, ground, 1_000)).toBe(true);
    // Slowly, as a patient cheat would, so that only the way there is in question.
    car.x = -2;
    car.y = TOWN_SPAWN[1];
    car.budget = 1_000;
    expect(report(car, { ...still, x: TOWN_SPAWN[0] + 0.5, y: TOWN_SPAWN[1] + 0.5 }, ground, 60_000)).toBe(
      false,
    );
    expect(report(car, { ...still, x: Number.NaN, y: 36 }, ground, 61_000)).toBe(false);
  });

  test("on two wheels it is taken as said there too, unless it is raced: then it counts as wide as a car", () => {
    const fleet = newFleet();
    const { car } = takeOut(fleet, 1, "r1", 0, { x: -2, y: 9.5, a: 0 }, 0);
    const there = { ...still, x: TOWN_SPAWN[0] + 0.5, y: TOWN_SPAWN[1] + 0.5 };
    car.budget = 1_000;
    expect(report(car, there, ground, 60_000, { top: 1_000, slack: 1, width: NARROWEST })).toBe(false);
    car.budget = 1_000;
    expect(report(car, there, ground, 120_000, { top: 1_000, slack: 1, width: 0.46 })).toBe(true);
    // Not into the middle of a wall, however narrow.
    expect(report(car, { ...still, x: 3.5, y: -10 }, ground, 180_000)).toBe(false);
  });
});
