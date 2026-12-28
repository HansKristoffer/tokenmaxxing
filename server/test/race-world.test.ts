/** One street race through a real server, driven in real time: called, entered, bet on, won, and paid. */
import { expect, test } from "bun:test";
import { type Car, carModel, REPORT_MS, readCars } from "@tokenmaxxing/core/cars.ts";
import { type CarBody, groundOf, stepCar } from "@tokenmaxxing/core/drive.ts";
import { townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import { townMap } from "@tokenmaxxing/core/maps.ts";
import { RaceDriver } from "@tokenmaxxing/core/race-driver.ts";
import { courseOf, layOf, type Race, racerIn, slotOf, tuned } from "@tokenmaxxing/core/races.ts";
import { eventually } from "./eventually.ts";
import { rich } from "./rivet.ts";
import { arrivedIn, connect } from "./world-client.ts";

const course = courseOf("drag")!;
const map = townMap([0, 1, 2]);
const ground = groundOf(map, townSolids(map, []));

/** A tab of a player with coins, out in town, and the races and cars as it last heard of them. */
async function inTown(name: string) {
  const user = await rich(name, 1_000);
  const c = await connect(user.token);
  const heard = { races: c.snap.races as Race[], cars: new Map<number, Partial<Car>>() };
  c.conn.on("races", (races: Race[]) => {
    heard.races = races;
  });
  c.conn.on("cars", (wire: string) => {
    for (const car of readCars(wire).cars) heard.cars.set(car.id, { ...heard.cars.get(car.id), ...car });
  });
  await c.conn.goTo("town");
  await arrivedIn(c, "town");
  const coins = async () => (await user.town.wallet()).balance;
  return { ...c, user, id: user.userId, heard, coins };
}

const speedOf = (b: CarBody) => b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a);

test("called for coins, driven, and won: the pot and the bets are paid, and the time is in the book", async () => {
  const [ada, bo, cy] = await Promise.all([inTown("race"), inTown("race"), inTown("race")]);
  const race = () => cy.heard.races.find((r) => r.by === ada.id)!;

  await expect(ada.conn.raceCall({ course: "drag" })).rejects.toMatchObject({ code: "bad_race" });
  // Three houses or so are no town to go round.
  if ((await ada.conn.raceRoute()) === null)
    await expect(
      ada.conn.raceCall({ course: "limits", tune: "level", stake: 0, split: "all" }),
    ).rejects.toMatchObject({ code: "bad_race" });
  // One's own drawing, worked out here from where somebody pointed: round Lille By, and one through the old town.
  const terms = { course: "drawn", tune: "level", stake: 0, split: "all" };
  const points = [60, 5, 76, 5, 76, -21, 45, -21, 45, 5].map((v) => v * 2);
  await expect(ada.conn.raceCall(terms)).rejects.toMatchObject({ code: "bad_race" });
  await expect(
    ada.conn.raceCall({ ...terms, drawing: { points: [18, 22, 90, 10], laps: 1 } }),
  ).rejects.toMatchObject({ code: "bad_race" });
  await ada.conn.raceCall({ ...terms, drawing: { points, laps: 2 } });
  await eventually(() =>
    expect(race()).toMatchObject({ course: "drawn", route: { name: `${ada.user.name}'s course`, laps: 2 } }),
  );
  // The same again while it is on is the same course; another drawing is another, and may be on beside it.
  await expect(bo.conn.raceCall({ ...terms, drawing: { points, laps: 2 } })).rejects.toMatchObject({
    code: "taken",
  });
  await bo.conn.raceCall({ ...terms, drawing: { points, laps: 1 } });
  await eventually(() => expect(cy.heard.races).toHaveLength(2));
  await bo.conn.raceLeave(cy.heard.races.find((r) => r.by === bo.id)!.id);
  await ada.conn.raceLeave(race().id);
  await eventually(() => expect(cy.heard.races).toEqual([]));

  const call = { course: "drag", tune: "level", stake: 100, split: "all" };
  await ada.conn.raceCall(call);
  await eventually(() => expect(race()).toMatchObject({ phase: "open", stake: 100 }));
  expect(await ada.coins()).toBe(900);
  await expect(bo.conn.raceCall(call)).rejects.toMatchObject({ code: "taken" });
  await expect(ada.conn.raceStart(race().id)).rejects.toMatchObject({ code: "too_few" });

  // In, out with the stake back, and in again.
  await bo.conn.raceEnter(race().id);
  await expect(bo.conn.raceEnter(race().id)).rejects.toMatchObject({ code: "no_entry" });
  await bo.conn.raceLeave(race().id);
  expect(await bo.coins()).toBe(1_000);
  await bo.conn.raceEnter(race().id);
  expect(await bo.coins()).toBe(900);

  await expect(bo.conn.raceBet(race().id, ada.id, 10)).rejects.toMatchObject({ code: "bad_bet" });
  await cy.conn.raceBet(race().id, ada.id, 40);
  await expect(cy.conn.raceBet(race().id, bo.id, 40)).rejects.toMatchObject({ code: "bad_bet" });
  expect(await cy.coins()).toBe(960);
  await expect(bo.conn.raceStart(race().id)).rejects.toMatchObject({ code: "not_yours" });
  await ada.conn.raceStart(race().id);

  // On the grid, each at the wheel of a loaner, and held there.
  await eventually(() => expect(race()).toMatchObject({ phase: "grid" }));
  const slot = slotOf(course, racerIn(race(), ada.id)!.slot);
  await eventually(() => {
    const car = [...cy.heard.cars.values()].find((c) => c.seats?.[0] === ada.id);
    expect(car).toMatchObject({ model: "corollama", kind: "own" });
    expect(car!.x).toBeCloseTo(slot.x, 1);
  });
  const jumped = await ada.conn.carReport({ ...slot, x: slot.x + 2, speed: 5, steer: 0, flags: 0 });
  expect(jumped).toMatchObject({ x: slot.x, y: slot.y, speed: 0 });

  const { goAt } = race();
  await Bun.sleep(goAt! - Date.now() + 30);
  // Bo thinks better of it.
  await bo.conn.carLeave();
  await eventually(() => expect(racerIn(race(), bo.id)).toMatchObject({ isOut: true }));

  const model = tuned(carModel("corollama")!, "level", course);
  const body: CarBody = { ...slot, vx: 0, vy: 0, steer: 0 };
  const driver = new RaceDriver(course);
  let last = Date.now();
  for (let i = 0; i < 200 && racerIn(race(), ada.id)?.ms === null; i++) {
    await Bun.sleep(REPORT_MS);
    const now = Date.now();
    for (let ms = now - last; ms > 0; ms -= 10)
      stepCar(body, driver.steer(body), Math.min(10, ms) / 1000, model, ground);
    last = now;
    const { x, y, a, steer } = body;
    expect(await ada.conn.carReport({ x, y, a, speed: speedOf(body), steer, flags: 0 })).toBeNull();
  }
  await eventually(() => expect(race()).toMatchObject({ phase: "over", isPaid: true }));
  const { ms } = racerIn(race(), ada.id)!;
  expect(ms).toBeGreaterThan(5_000);
  expect(ms).toBeLessThan(10_000);
  expect(race().result).toMatchObject({ places: [[ada.id], [bo.id]], pot: [{ id: ada.id, coins: 200 }] });
  expect(await Promise.all([ada.coins(), bo.coins(), cy.coins()])).toEqual([1_100, 900, 1_000]);
  const best = (await cy.user.town.raceTimes([layOf(course)])).find((t) => t.userId === ada.id);
  expect(best).toMatchObject({ lay: layOf(course), tune: "level", ms, car: "corollama" });
  await Promise.all([ada, bo, cy].map((c) => c.conn.dispose()));
}, 60_000);
