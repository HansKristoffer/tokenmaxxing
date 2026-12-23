import { expect, test } from "bun:test";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

const { PLAZA } = await import("@tokenmaxxing/core/maps.ts");
const { townMap } = await import("../src/render3d/data/town.ts");
const { COAST, COBBLE, CROSSING, isPavement, isRoadway, ROAD, TOWNHOUSE } =
  await import("@tokenmaxxing/core/old-town.ts");
const { districtAt } = await import("@tokenmaxxing/core/district.ts");
const { kerbs, roadPaint } = await import("../src/render3d/town/roads3d.ts");
const { groundSheets, jettyRunsNorth, MARGIN, surfaceAt } = await import("../src/render3d/town/ground3d.ts");

const map = townMap([]);
const all = (ch: string) => map.find(ch);

test("a tree or a bush in the square stands on its paving, and flowers there are a bed", () => {
  const inRow = ([x, y]: [number, number]) => y === PLAZA.top + 1 && x > PLAZA.left && x < PLAZA.right;
  const planted = [...all("T"), ...all("^")].filter(inRow);
  expect(planted.length).toBeGreaterThanOrEqual(4);
  for (const [x, y] of planted) expect(surfaceAt(map, x, y)).toBe("plaza");
  const beds = all('"').filter(inRow);
  expect(beds.length).toBeGreaterThanOrEqual(2);
  for (const [x, y] of beds) expect(surfaceAt(map, x, y)).toBe("bed");
  // Out on the lawns they are what they were: a tree on grass, a meadow.
  const [mx, my] = all('"').find(([x, y]) => y < PLAZA.top - 1 && map.at(x, y + 1) !== ":")!;
  expect(surfaceAt(map, mx, my)).toBe("flowers");
});

test("the roads along the square are cobbled, the others are not", () => {
  expect(surfaceAt(map, 0, PLAZA.top + 2)).toBe("street");
  expect(surfaceAt(map, PLAZA.right + 1, PLAZA.top + 2)).toBe("street");
  expect(surfaceAt(map, 5, 18)).toBe("path");
  expect(surfaceAt(map, -5, 0)).toBe("path");
});

test("a jetty is a path with its pond on both sides, out from the bank; a dam between two ponds is land", () => {
  const jetty: [number, number][] = [];
  for (const [x, y] of all(",")) if (surfaceAt(map, x, y) === "jetty") jetty.push([x, y]);
  expect(jetty.length).toBeGreaterThanOrEqual(1);
  const own = jetty.filter(([x, y]) => !districtAt(x, y));
  expect(own.length).toBeGreaterThanOrEqual(1);
  for (const [x, y] of own) expect(jettyRunsNorth(map, x, y)).toBe(false);
  for (const [x, y] of jetty) {
    const [dx, dy] = jettyRunsNorth(map, x, y) ? [1, 0] : [0, 1];
    expect(map.at(x - dx, y - dy)).toBe("~");
    expect(map.at(x + dx, y + dy)).toBe("~");
    expect(map.walkable(x, y)).toBe(true);
  }
  // Nusantara Mini's way between its lake and its pool.
  expect([67, 69].map((x) => map.at(x, 26))).toEqual(["~", "~"]);
  expect(surfaceAt(map, 68, 26)).toBe("path");
});

test("roads, pavements, cobbles, sand and sea are each their own ground, past the map's edge too", () => {
  for (const [x, y] of [...all(ROAD), ...all(CROSSING)]) {
    expect(isRoadway(x, y)).toBe(true);
    expect(surfaceAt(map, x, y)).toBe("road");
  }
  for (const [x, y] of all(",")) if (isPavement(x, y)) expect(surfaceAt(map, x, y)).toBe("pavement");
  for (const [x, y] of [...all(COBBLE), ...all(TOWNHOUSE)]) expect(surfaceAt(map, x, y)).toBe("street");
  expect(surfaceAt(map, map.x0 - 2, 0)).toBe("grass");
  expect(surfaceAt(map, map.x0 - 2, COAST)).toBe("sand");
  expect(surfaceAt(map, map.x0 - 2, COAST + 9)).toBe("sea");
});

test("Medium's sheets cover all of the land once, none bigger than a texture may be, however big the town", () => {
  for (const n of [0, 12, 60]) {
    const town = townMap(Array.from({ length: n }, (_, i) => i));
    const { sheets } = groundSheets(town, 1024);
    const [w, d] = [Math.max(...sheets.map((s) => s.x1)), Math.max(...sheets.map((s) => s.z1))];
    expect(w).toBe(town.width + MARGIN * 2);
    expect(d).toBe(COAST + 2 - town.y0 + MARGIN);
    expect(sheets.reduce((sum, s) => sum + (s.x1 - s.x0) * (s.z1 - s.z0), 0)).toBe(w * d);
    for (const { texture } of sheets) {
      expect(texture.image.width).toBeLessThanOrEqual(1024);
      expect(texture.image.height).toBeLessThanOrEqual(1024);
    }
  }
}, 20_000);

test("no lane line runs into a crossing or over another road, and every kerb is a pavement's edge", () => {
  const lines = roadPaint();
  const bars = lines.filter((f) => Math.min(f.w, f.d) > 0.2);
  for (const l of lines) {
    expect(isRoadway(Math.floor(l.x), Math.floor(l.z)), `${l.x},${l.z}`).toBe(true);
    if (bars.includes(l)) continue;
    for (const b of bars) {
      const apart = Math.abs(l.x - b.x) > (l.w + b.w) / 2 || Math.abs(l.z - b.z) > (l.d + b.d) / 2;
      expect(apart).toBe(true);
    }
  }
  for (const k of kerbs()) expect(isPavement(Math.floor(k.x), Math.floor(k.z)), `${k.x},${k.z}`).toBe(true);
});
