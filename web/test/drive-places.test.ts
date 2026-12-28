import { expect, test } from "bun:test";
import { BAYS } from "@tokenmaxxing/core/cars.ts";
import { townMap } from "@tokenmaxxing/core/maps.ts";
import { CAR_PARKS, FIXED_SITES, HALL, ROADS, STREETS, TOWNHOUSES } from "@tokenmaxxing/core/old-town.ts";
import { route } from "@tokenmaxxing/core/world.ts";
import {
  find,
  type Label,
  labelBox,
  layLabels,
  PLACES,
  SIGHTS,
  signKind,
  standsAt,
  targetAt,
  whereabouts,
} from "../src/hud/drive/places.ts";

const map = townMap([0, 1, 2]);
const boxOf = (s: { x: number; y: number; w: number; h: number }) => ({
  x0: s.x,
  y0: s.y,
  x1: s.x + s.w,
  y1: s.y + s.h,
});
const roofs = [...TOWNHOUSES, ...Object.values(FIXED_SITES), HALL].map(boxOf);
const pins = [...PLACES, ...SIGHTS].map((p) => ({
  x0: p.x - 1.4,
  y0: p.y - 1.4,
  x1: p.x + 1.4,
  y1: p.y + 1.4,
}));

test("every place is on the map, and one can walk up to it", () => {
  for (const p of [...PLACES, ...SIGHTS]) {
    const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
    expect(map.contains(x, y), p.name).toBe(true);
    const by = [...Array(13 * 13).keys()].map((i): [number, number] => [
      x - 6 + (i % 13),
      y - 6 + Math.floor(i / 13),
    ]);
    expect(
      by.some(([bx, by_]) => map.walkable(bx, by_) && route(map, [9, 11], [bx, by_]) !== null),
      p.name,
    ).toBe(true);
  }
  expect(new Set([...PLACES, ...SIGHTS].map((p) => p.id)).size).toBe(PLACES.length + SIGHTS.length);
});

test("every street is named once, on itself, and no name lies on another", () => {
  const scale = 7.7;
  const labels = layLabels(scale, roofs, pins);
  const names = labels.filter((l) => l.kind === "road" || l.kind === "street").map((l) => l.name);
  expect(names.toSorted()).toEqual([...new Set([...ROADS, ...STREETS].map((s) => s.name))].toSorted());
  for (const l of labels.filter((l) => l.kind === "road" || l.kind === "street"))
    expect(whereabouts(l.x, l.y), l.name).toBe(l.name);
  const cover = (a: Label, b: Label) => {
    const [p, q] = [labelBox(a, scale), labelBox(b, scale)];
    return (
      Math.max(0, Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0)) *
      Math.max(0, Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0))
    );
  };
  for (const [i, a] of labels.entries())
    for (const b of labels.slice(i + 1)) expect(cover(a, b), `${a.name} on ${b.name}`).toBeLessThan(0.6);
});

test("a click finds the person, then the pin, then the house, then the street under it", () => {
  const people = [{ id: 4, name: "Ada", x: 31, y: 42.6 }];
  const houses = [{ id: 9, name: "Latent Space", x: 0, y: -30, w: 7, h: 5 }];
  const at = (x: number, y: number) => targetAt(x, y, { people, houses });
  expect(at(31.2, 42.5)).toMatchObject({ id: "person:4", name: "Ada" });
  const harbour = PLACES.find((p) => p.id === "harbour")!;
  expect(targetAt(harbour.x + 0.5, harbour.y, { houses }).id).toBe("harbour");
  expect(at(2, -28)).toMatchObject({ id: "company:9", name: "Latent Space" });
  expect(at(20.4, 36.9)).toMatchObject({ id: "ground", name: "Coast Road", x: 20.5, y: 36.5 });
  expect(at(CAR_PARKS[0]!.box[0] + 1, CAR_PARKS[0]!.box[1] + 4).icon).toBe("🅿️");
});

test("everywhere has a name, and the town's own cars stand somewhere that has one", () => {
  for (const b of BAYS) expect(whereabouts(b.x, b.y)).not.toBe("the grass");
  // Each car park says what one may borrow there; the last Bybil is at the garage.
  for (const { name, box } of CAR_PARKS) {
    const { line } = targetAt(box[0] + 0.5, box[1] + 0.5, { people: [], houses: [] });
    expect(line, name).toStartWith(name.startsWith("Garage") ? "The last Bybil" : "Bycykler");
  }
  expect(whereabouts(9.5, 11)).toBe("the square");
  expect(whereabouts(60, -8)).toBe("Lille By");
  expect(whereabouts(-30, -40)).toBe("the grass");
});

test("where something stands is said the way one would", () => {
  expect(standsAt(20, 36.5)).toBe("on Coast Road");
  expect(standsAt(-30, -40)).toBe("on the grass");
  expect(standsAt(9.5, 11)).toBe("on the square");
  expect(standsAt(60, -8)).toBe("in Lille By");
  expect(standsAt(-4, 33)).toBe("in the garage forecourt");
  expect(standsAt(-17, 14)).toBe("in the West Gate car park");
  expect(standsAt(-9, -8)).toBe("in the woods");
});

test("a sign looks like what it names", () => {
  expect(signKind("Møllestien")).toBe("street");
  expect(signKind("Coast Road")).toBe("road");
  expect(signKind("Harbour car park")).toBe("place");
  expect(signKind("Lille By")).toBe("place");
});

test("the map finds streets, places and people by a bit of their name, marks or none", () => {
  const people = [{ id: 7, name: "Linus", x: 9, y: 10 }];
  expect(find("rad", people)[0]).toMatchObject({ name: "Rådhuspladsen" });
  expect(find("oster")[0]).toMatchObject({ name: "Østergade" });
  expect(find("harb").map((p) => p.name)).toContain("The harbour");
  expect(find("lin", people)[0]).toMatchObject({ id: "person:7", name: "Linus" });
  expect(find("  ")).toEqual([]);
  expect(find("zzz")).toEqual([]);
  const ids = find("a", people, 99).map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});
