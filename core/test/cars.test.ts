import { describe, expect, test } from "bun:test";
import {
  BAYS,
  byGarage,
  CAR_MODELS,
  type Car,
  carItem,
  carModel,
  mayDrive,
  modelOfItem,
  onTwoWheels,
  PAINTS,
  readCars,
  TOWN_BIKE,
  TOWN_CAR,
  writeCars,
} from "../src/cars.ts";
import { carFree, couldBeAt, groundOf } from "../src/drive.ts";
import { festiveAt } from "../src/festive.ts";
import { propSolids } from "../src/fps/props.ts";
import { townSolids } from "../src/fps/solids.ts";
import { townMap } from "../src/maps.ts";
import { itemById, shopOf } from "../src/shop.ts";

const car: Car = {
  id: 7,
  model: "transit",
  paint: 3,
  kind: "company",
  owner: 12,
  x: -3.25,
  y: 40.5,
  a: -1.571,
  speed: -2.5,
  steer: 0.5,
  flags: 3,
  seats: [null, 4, null],
};

describe("cars", () => {
  test("go over the line as they are: whole, moved and gone", () => {
    const { cars, gone } = readCars(writeCars([{ ...car, id: 8 }], [car], [3, 4]));
    expect(gone).toEqual([3, 4]);
    expect(cars[1]).toEqual(car);
    const { x, y, a, speed, steer, flags } = car;
    expect(cars[0]).toEqual({ id: 8, x, y, a, speed, steer, flags });
    expect(readCars("")).toEqual({ cars: [], gone: [] });
  });

  test("the town's are anybody's, your own yours, a company's its people's", () => {
    expect(mayDrive({ kind: "town", owner: 0 }, 1, null)).toBe(true);
    expect(mayDrive({ kind: "own", owner: 1 }, 1, null)).toBe(true);
    expect(mayDrive({ kind: "own", owner: 1 }, 2, 5)).toBe(false);
    expect(mayDrive({ kind: "company", owner: 5 }, 2, 5)).toBe(true);
    expect(mayDrive({ kind: "company", owner: 5 }, 2, null)).toBe(false);
  });

  test("every model but the town's own is an item kept for good that no shop room sells", () => {
    for (const m of CAR_MODELS) {
      const item = itemById(carItem(m.id));
      if (m.town) {
        expect(item, m.id).toBeUndefined();
        continue;
      }
      expect(item).toMatchObject({ slot: "car", price: m.price, tradeable: false });
      expect(modelOfItem(item!.id)).toBe(m);
      expect(shopOf(item!)).toBeNull();
    }
  });

  test("in the town's bays one Bybil is left, by the garage, and bycykler everywhere else", () => {
    const cars = BAYS.filter((b) => b.what === TOWN_CAR);
    expect(cars).toHaveLength(1);
    expect(byGarage(Math.floor(cars[0]!.x), Math.floor(cars[0]!.y))).toBe(true);
    expect(BAYS.length).toBeGreaterThan(8);
    for (const { what } of BAYS) {
      expect(PAINTS[what.paint]).toBeDefined();
      expect(carModel(what.model)).toBeDefined();
    }
    expect(onTwoWheels(carModel(TOWN_BIKE.model)!)).toBe(true);
  });

  test("the town's own stand free of the town, of each other and of whatever a season puts out", () => {
    const map = townMap([0, 1, 2, 3, 4, 5, 6, 7]);
    const today = (day: number) => {
      const now = Date.UTC(2026, 0, 1, 19) + day * 86_400_000;
      return propSolids(now, festiveAt(now));
    };
    const seasons = Array.from({ length: 366 }, (_, day) => today(day)).flat();
    const once = [...new Map(seasons.map((s) => [`${s.x0},${s.z0}`, s])).values()];
    expect(once.length).toBeGreaterThan(20);
    const ground = groundOf(map, townSolids(map, [], once));
    for (const bay of BAYS) {
      const model = carModel(bay.what.model)!;
      const others = BAYS.filter((b) => b !== bay).map((b) => ({ ...b, ...carModel(b.what.model)! }));
      const at = `${bay.what.model} at ${bay.x}, ${bay.y}`;
      expect(carFree({ ...ground, others }, bay.x, bay.y, bay.a, model), at).toBe(true);
      expect(couldBeAt(ground, bay.x, bay.y, model.width), at).toBe(true);
    }
  });
});
