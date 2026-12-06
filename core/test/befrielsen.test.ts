import { describe, expect, test } from "bun:test";
import {
  CANDLE_SLOTS,
  FLAGPOLES,
  HENNING,
  inMemorial,
  isBefrielsenSolid,
  MAX_MINE,
  MEMORIAL,
  townCandles,
} from "../src/befrielsen.ts";
import { festiveAt } from "../src/festive.ts";
import { MAPS, PLAZA } from "../src/maps.ts";
import { copenhagenToMs } from "../src/sky.ts";

const at = (iso: string) => copenhagenToMs(iso)!;

describe("befrielsen", () => {
  test("the candles come by the evening of the 4th", () => {
    const early = festiveAt(at("2026-05-04T08:00"))!.intensity;
    const evening = festiveAt(at("2026-05-04T21:30"))!.intensity;
    expect(evening).toBeGreaterThan(early);
    expect(evening).toBe(1);
  });

  test("the tray fills with the evening and leaves room for four of your own", () => {
    expect(townCandles(0.5)).toBeLessThan(townCandles(1));
    expect(townCandles(1) + MAX_MINE).toBeLessThanOrEqual(CANDLE_SLOTS);
    expect(townCandles(0)).toBeGreaterThan(0);
  });

  test("Henning stands apart from the memorial, and blocks his tile", () => {
    expect(inMemorial(HENNING.x, HENNING.y)).toBe(false);
    expect(isBefrielsenSolid(HENNING.x, HENNING.y)).toBe(true);
  });

  test("everything stands on the square's paving, off its race edge and path, on free tiles", () => {
    const town = MAPS.town;
    const tiles: [number, number][] = [
      [HENNING.x, HENNING.y],
      ...FLAGPOLES.map((p) => [p.x, p.y] as [number, number]),
    ];
    for (let y = MEMORIAL.y; y < MEMORIAL.y + MEMORIAL.h; y++)
      for (let x = MEMORIAL.x; x < MEMORIAL.x + MEMORIAL.w; x++) tiles.push([x, y]);
    for (const [x, y] of tiles) {
      expect(town.walkable(x, y)).toBe(true);
      expect(town.at(x, y)).toBe(":");
      // The sprint race runs round the paving's edge (`PLAZA` in maps.ts).
      expect(x > PLAZA.left && x < PLAZA.right && y > PLAZA.top && y < PLAZA.bottom).toBe(true);
    }
    expect(new Set(tiles.map(([x, y]) => `${x},${y}`)).size).toBe(tiles.length);
  });
});
