import { expect, test } from "bun:test";
import { CAR_MODELS, type Car, COMPANY_CARS, carItem, carModel } from "@tokenmaxxing/core/cars.ts";
import {
  baysOf,
  dealFor,
  FLEET,
  namesOf,
  ownedCars,
  RANGE,
  type Standing,
  secondsToHundred,
  shortOf,
  specsOf,
  versusOf,
} from "../src/hud/drive/garage.ts";

const mustang = carModel("mustang")!;
const me: Standing = {
  owned: false,
  balance: 5000,
  me: "afoot",
  atGarage: true,
  road: "Coast Road",
  out: null,
};

test("every car has a badge and a name that make its whole name", () => {
  for (const m of CAR_MODELS) {
    const [badge, name] = namesOf(m);
    expect(badge.length && name.length, m.name).toBeTruthy();
    expect([`${badge} ${name}`, `${badge}-${name}`]).toContain(m.name);
  }
  expect(namesOf(carModel("defuser")!)).toEqual(["Llama Rover", "Defuser"]);
  expect(namesOf(carModel("mergecedes")!)).toEqual(["Mergecedes", "Benchmark"]);
});

test("the range goes from the cheapest to the dearest, and a company's cars are apart", () => {
  expect(RANGE.map((m) => m.price)).toEqual(RANGE.map((m) => m.price).toSorted((a, b) => a - b));
  expect(RANGE.length + FLEET.length).toBe(CAR_MODELS.length);
  expect(
    ownedCars(["hat.1", carItem("mustang"), carItem("gpti"), carItem("priors")]).map((m) => m.id),
  ).toEqual(["gpti", "mustang"]);
});

test("the sticker says what the car does: every bar from nothing, none past the end", () => {
  for (const m of CAR_MODELS)
    for (const s of specsOf(m, mustang)) {
      expect(s.share, `${m.name} ${s.name}`).toBeGreaterThan(0.1);
      expect(s.share, `${m.name} ${s.name}`).toBeLessThanOrEqual(1);
    }
  // The mark is another car's: never the car's own.
  expect(specsOf(mustang, mustang).every((s) => s.versus === null)).toBe(true);
  expect(specsOf(mustang, carModel("vollmo")!).every((s) => s.versus !== null)).toBe(true);
  // Honest: the dearest car is not the best on the grass.
  const rough = (id: string) => specsOf(carModel(id)!, null)[3]!.share;
  expect(rough("defuser")).toBeGreaterThan(rough("veyrun"));
});

test("a hundred is timed on the same handling that drives it", () => {
  for (const m of CAR_MODELS) expect(secondsToHundred(m), m.name).toBeLessThan(4);
  expect(secondsToHundred(carModel("veyrun")!)).toBeLessThan(secondsToHundred(mustang));
  expect(secondsToHundred(mustang)).toBeLessThan(secondsToHundred(carModel("corollama")!));
});

test("a car is held up against the one that is out, else the dearest of yours, else the town's", () => {
  const mine = ownedCars([carItem("corollama"), carItem("vollmo")]);
  expect(versusOf(mine, "corollama")).toMatchObject({ model: { id: "corollama" }, isMine: true });
  expect(versusOf(mine, null)).toMatchObject({ model: { id: "vollmo" }, isMine: true });
  expect(versusOf([], null)).toMatchObject({ model: { id: "corollama" }, isMine: false });
});

test("how far off a price is", () => {
  expect(shortOf(3000, 1760)).toEqual({ coins: 1240, share: 1760 / 3000 });
  expect(shortOf(3000, 3000)).toEqual({ coins: 0, share: 1 });
  expect(shortOf(3000, 9000)).toEqual({ coins: 0, share: 1 });
  expect(shortOf(3000, 0)).toEqual({ coins: 3000, share: 0 });
});

test("the one button: buy at the door, walk there from afar, save up when short", () => {
  expect(dealFor(mustang, me)).toEqual({ does: "buy" });
  expect(dealFor(mustang, { ...me, atGarage: false })).toEqual({ does: "walk" });
  expect(dealFor(mustang, { ...me, balance: 3000 })).toEqual({ does: "buy" });
  expect(dealFor(mustang, { ...me, balance: 2999 })).toMatchObject({ does: "save", coins: 1 });
  expect(dealFor(mustang, { ...me, me: "indoors", atGarage: false })).toEqual({
    does: "wait",
    why: "indoors",
    to: "buy",
  });
  // Short of coins says so wherever one is.
  expect(dealFor(mustang, { ...me, balance: 0, me: "driving" })).toMatchObject({ does: "save" });
});

test("a car of yours comes to the road by you, and the one that was out goes home", () => {
  const mine = { ...me, owned: true, atGarage: false };
  expect(dealFor(mustang, mine)).toEqual({ does: "take", road: "Coast Road", home: null });
  expect(dealFor(mustang, { ...mine, out: { model: "vollmo", riders: [] } })).toEqual({
    does: "take",
    road: "Coast Road",
    home: "vollmo",
  });
  expect(dealFor(mustang, { ...mine, out: { model: "mustang", riders: ["Linus"] } })).toEqual({
    does: "bring",
    road: "Coast Road",
    riders: ["Linus"],
  });
  expect(dealFor(mustang, { ...mine, road: null })).toEqual({ does: "wait", why: "noRoad", to: "take" });
  expect(dealFor(mustang, { ...mine, me: "driving" })).toEqual({ does: "wait", why: "driving", to: "take" });
});

const standing = (id: number, model: string, x: number, y: number, seats: (number | null)[]): Car => ({
  id,
  model,
  paint: id % 10,
  kind: "company",
  owner: 3,
  x,
  y,
  a: 0,
  speed: 0,
  steer: 0,
  flags: 0,
  seats,
});

test("the company's bays: at home by its door, out elsewhere or with somebody in it, and the empty ones", () => {
  const items = [{ item: "car.priors" }, { item: "car.transit" }, { item: "car.priors" }];
  const cars = [
    standing(12, "priors", 20, 36.5, [null, null, null, null, null]),
    standing(11, "priors", 2, 3, [null, null, null, null, null]),
    standing(13, "transit", 1, 2, [7, null, 9]),
  ];
  const bays = baysOf(items, cars, [0, 0]);
  expect(bays).toHaveLength(COMPANY_CARS);
  expect(bays[0]).toMatchObject({ isHome: true, where: "by the house", paint: 1 });
  expect(bays[1]).toMatchObject({ isHome: false, where: "by the house", riders: [7, 9] });
  expect(bays[2]).toMatchObject({ isHome: false, where: "Coast Road" });
  expect(bays.slice(3)).toEqual([null, null, null]);
  // Not in town, nobody has said where they are: they are its cars all the same.
  expect(
    baysOf(items, [], null)
      .slice(0, 3)
      .every((b) => b?.where === null),
  ).toBe(true);
});
