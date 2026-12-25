import { describe, expect, test } from "bun:test";
import { townMap } from "../src/maps.ts";
import {
  BALTALER_TILE,
  blanketCount,
  blanketSpots,
  flagCount,
  flagSpots,
  wormAt,
  wreathDoors,
} from "../src/midsommer.ts";
import { BONFIRE } from "../src/sankthans.ts";

const town = townMap([]);
const grassy = (x: number, y: number) => [".", '"'].includes(town.at(x, y));

describe("Sankt Hans scenery", () => {
  test("poles, blankets and the speaker stand on grass, off the bonfire", () => {
    const onFire = (x: number, y: number) => y === BONFIRE.y && x >= BONFIRE.x && x < BONFIRE.x + BONFIRE.w;
    expect(flagSpots(town).length).toBe(6);
    for (const [x, y] of flagSpots(town)) expect(onFire(x, y)).toBe(false);
    expect(blanketSpots(town).length).toBe(3);
    for (const [x, y] of blanketSpots(town)) {
      expect(grassy(x, y) && grassy(x + 1, y)).toBe(true);
      expect(onFire(x, y) || onFire(x + 1, y)).toBe(false);
    }
    expect(grassy(BALTALER_TILE.x, BALTALER_TILE.y)).toBe(true);
    expect(
      blanketSpots(town).some(([x, y]) => y === BALTALER_TILE.y && [x, x + 1].includes(BALTALER_TILE.x)),
    ).toBe(false);
    const blankets = blanketSpots(town).flatMap(([x, y]) => [`${x},${y}`, `${x + 1},${y}`]);
    for (const [x, y] of flagSpots(town)) expect(blankets).not.toContain(`${x},${y}`);
    expect(wreathDoors(town).length).toBeGreaterThan(2);
  });

  test("more shows as the 23rd comes on, never fewer", () => {
    let flags = 0;
    let blankets = 0;
    for (let k = 0.4; k <= 1; k += 0.05) {
      expect(flagCount(k)).toBeGreaterThanOrEqual(flags);
      expect(blanketCount(k)).toBeGreaterThanOrEqual(blankets);
      flags = flagCount(k);
      blankets = blanketCount(k);
    }
    expect(flagCount(1)).toBe(6);
  });

  test("a glow-worm stays over the lawn and blinks between 0 and 1", () => {
    for (let i = 0; i < 20; i++)
      for (let t = 0; t < 60; t += 3) {
        const [x, y, blink] = wormAt(i, t);
        expect(x).toBeGreaterThan(-1);
        expect(x).toBeLessThan(16);
        expect(y).toBeGreaterThan(-1);
        expect(y).toBeLessThan(9);
        expect(blink).toBeGreaterThanOrEqual(0);
        expect(blink).toBeLessThanOrEqual(1);
      }
  });
});
