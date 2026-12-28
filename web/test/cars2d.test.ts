import { describe, expect, test } from "bun:test";
import { CAR_MODELS, carModel } from "@tokenmaxxing/core/cars.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { type CarLook, TURNS } from "../src/art/car-inks.ts";
import { carLamps, carPixels, carSprite } from "../src/art/cars2d.ts";
import { recordingDocument } from "./support.ts";

const PAINT = "#d8392f";
const colours = (id: string, turn: number, look?: CarLook): Set<string> =>
  new Set(carPixels(carModel(id)!, PAINT, turn, look).rows.flat());
/** How wide and how high what is painted is. */
const extent = (rows: readonly (readonly string[])[]): [number, number] => {
  const at = rows.flatMap((row, y) => row.flatMap((c, x) => (c ? [[x, y] as const] : [])));
  const span = (k: 0 | 1) => Math.max(...at.map((p) => p[k])) - Math.min(...at.map((p) => p[k])) + 1;
  return [span(0), span(1)];
};

describe.each(CAR_MODELS.map((m) => [m.id, m] as const))("%s", (_, model) => {
  test("is as long as the catalogue says whichever way it points, and never cut off", () => {
    for (let turn = 0; turn < TURNS; turn++) {
      const { rows, size, y } = carPixels(model, PAINT, turn);
      for (const row of rows) expect(row).toHaveLength(size);
      // The ink goes round it, so nothing is painted on the very edge.
      for (const row of [rows[0]!, rows.at(-1)!]) expect(row.some(Boolean)).toBe(false);
      expect(rows.some((row) => row[0] || row.at(-1))).toBe(false);
      expect(y).toBeLessThan(rows.length);
    }
    const [across] = extent(carPixels(model, PAINT, 0).rows);
    const [narrow] = extent(carPixels(model, PAINT, TURNS / 4).rows);
    expect(Math.abs(across - model.length * TILE)).toBeLessThanOrEqual(3);
    expect(Math.abs(narrow - model.width * TILE)).toBeLessThanOrEqual(3);
  });
});

test("the paint is the car's, the town's own has its band and a company's its colour, and brakes light up", () => {
  expect(colours("corollama", 0)).toContain(PAINT);
  expect(colours("corollama", 0, { town: true })).toContain("#2f9a52");
  expect(colours("transit", 0, { firm: "#4f8fe0" })).toContain("#4f8fe0");
  const away = (TURNS * 3) / 4;
  expect(colours("gpti", away, { brake: true })).not.toEqual(colours("gpti", away));
});

test("a sprite is baked once for each way a car points, and its lamps go round with it", () => {
  const made = recordingDocument();
  const model = carModel("mustang")!;
  const east = carSprite(model, PAINT, 0);
  expect(carSprite(model, PAINT, 0.01)).toBe(east);
  expect(carSprite(model, PAINT, Math.PI * 2)).toBe(east);
  expect(carSprite(model, PAINT, Math.PI)).not.toBe(east);
  expect(made).toHaveLength(2);
  for (const canvas of made) expect(canvas.bad).toEqual([]);
  expect(carLamps(model, 0).head[0]![0]).toBeGreaterThan(0);
  expect(carLamps(model, Math.PI).head[0]![0]).toBeLessThan(0);
});
