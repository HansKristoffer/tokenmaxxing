import { afterAll, beforeAll, expect, test } from "bun:test";
import { PET_VARIANTS } from "@tokenmaxxing/core/pets.ts";
import { petCrown } from "../src/art/aura.ts";
import { petTop } from "../src/art/pets.ts";
import {
  PETWEAR,
  petwearRank,
  petwearRise,
  prestigePetwear,
  wornAtNeck,
} from "../src/art/prestige-petwear.ts";
import { petHatRows, petNeck } from "../src/art/wardrobe.ts";

/** A canvas that only has a size. */
const realDocument = (globalThis as { document?: unknown }).document;
beforeAll(() => {
  const g = { fillStyle: "", fillRect() {}, clearRect() {}, drawImage() {} };
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => g }),
  };
});
afterAll(() => {
  (globalThis as { document?: unknown }).document = realDocument;
});

test("the accessory follows the badge: the current run from level 30, else the last finished track", () => {
  expect(petwearRank(undefined)).toBe(0);
  expect(petwearRank({ rank: 0, runLevel: 0 })).toBe(0);
  expect(petwearRank({ rank: 1, runLevel: 29 })).toBe(0);
  expect(petwearRank({ rank: 1, runLevel: 30 })).toBe(1);
  expect(petwearRank({ rank: 3, runLevel: 12 })).toBe(2);
  expect(petwearRank({ rank: 3, runLevel: 50 })).toBe(3);
  expect(petwearRank({ rank: 99, runLevel: 50 })).toBe(0);
});

test("only the collar sits at the neck", () => {
  expect(PETWEAR.map((_, i) => wornAtNeck(i + 1))).toEqual([false, true, false, false, false]);
});

test("the floating ranks rise further than the pet's headroom", () => {
  expect(petwearRise(3)).toBe(7);
  expect(petwearRise(4)).toBe(5);
  expect(petwearRise(0)).toBe(0);
});

test("the collar sits on the species' neck row; others have it fall back", () => {
  expect(petNeck(2, false)).toEqual({ x: 8, y: 6 });
  expect(petNeck(2, true)).toEqual({ x: 8, y: 5 });
  expect(petNeck(6, false)).toBeNull();
  expect(petNeck(0, false)).toBeNull();
});

test("a hat raises the over-the-head wears and not the collar", () => {
  expect(petHatRows(4)).toBe(3);
  expect(petHatRows(1)).toBe(0);
  const flat = prestigePetwear(3, 2, false, false, 0)!;
  const hatted = prestigePetwear(3, 2, false, false, 0, 3)!;
  expect(hatted[2]).toBe(flat[2] - 3);
  expect(prestigePetwear(2, 2, false, false, 0, 3)![2]).toBe(prestigePetwear(2, 2, false, false, 0)![2]);
  expect(prestigePetwear(2, 2, false, false, 0)![2]).toBe(6);
});

test("the crown and the accessory sit on the head of the look the pet wears", () => {
  const look = (pet: number, id: string) => PET_VARIANTS[pet]!.indexOf(id) + 1;
  const dachshund = look(3, "dachshund");
  expect(petCrown(3, false, false, dachshund)![2]).toBe(petCrown(3, false, false)![2] + 2);
  const [, , plain] = prestigePetwear(1, 3, false, false)!;
  expect(prestigePetwear(1, 3, false, false, 0, 0, dachshund)![2]).toBe(plain + 2);
  // A wing or a tail as high as the head is not the head.
  expect(petTop(4, false)).toEqual({ x: 9.5, y: 1 });
  expect(petTop(4, false, look(4, "baby"))).toEqual({ x: 6, y: 1 });
  expect(petTop(2, false, look(2, "sphynx"))).toEqual({ x: 7.5, y: 1 });
  expect(petTop(5, false, look(5, "red"))).toEqual({ x: 7.5, y: 1 });
});
