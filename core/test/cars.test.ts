import { describe, expect, test } from "bun:test";
import {
  BAYS,
  CAR_MODELS,
  type Car,
  carItem,
  mayDrive,
  modelOfItem,
  PAINTS,
  readCars,
  TOWN_CAR,
  writeCars,
} from "../src/cars.ts";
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

  test("every model is an item kept for good that no shop room sells", () => {
    for (const m of CAR_MODELS) {
      const item = itemById(carItem(m.id))!;
      expect(item).toMatchObject({ slot: "car", price: m.price, tradeable: false });
      expect(modelOfItem(item.id)).toBe(m);
      expect(shopOf(item)).toBeNull();
    }
    expect(PAINTS[TOWN_CAR.paint]).toBeDefined();
    expect(BAYS.length).toBeGreaterThan(8);
  });
});
