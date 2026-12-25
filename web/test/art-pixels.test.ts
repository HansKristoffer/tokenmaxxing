import { expect, test } from "bun:test";
import { drawJulemarkedBox } from "../src/art/case-julemarked-box.ts";
import { drawRagnarokBox } from "../src/art/case-ragnarok-box.ts";
import { fancyPiece } from "../src/art/furniture-fancy.ts";
import { C } from "../src/art/palette.ts";
import { Pen } from "../src/art/pixels.ts";

/** What a drawing leaves on each pixel, by "x,y": the last colour painted there. */
function pixels(draw: (p: Pen) => void): Map<string, string> {
  const seen = new Map<string, string>();
  const g = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) seen.set(`${i},${j}`, this.fillStyle);
    },
  };
  draw(new Pen(g as unknown as CanvasRenderingContext2D));
  return seen;
}

test("the Julemarked chest's two panels keep their whole border round the hearts", () => {
  const at = pixels((p) => drawJulemarkedBox(p, "closed", 0));
  for (const x of [3, 8, 15, 20]) for (let y = 17; y < 23; y++) expect(at.get(`${x},${y}`)).toBe(C.ink);
});

test("icicles hang under the Ragnarok chest's lid, clear of the clasp", () => {
  const at = pixels((p) => drawRagnarokBox(p, "closed", 0));
  for (const x of [7, 21]) expect(at.get(`${x},14`)).toBe(at.get(`${x},13`)!);
});

test("the ducks on the duck shelf have yellow heads with an eye", () => {
  const at = pixels((p) => fancyPiece("duck-shelf")!.draw(p, 0, "#ffffff"));
  // Each duck's top-left corner.
  for (const [x, y] of [
    [3, 4],
    [6, 12],
    [2, 20],
  ] as const) {
    expect(at.get(`${x + 3},${y + 1}`)).toBe("#f5d14a");
    expect(at.get(`${x + 4},${y + 1}`)).toBe(C.ink);
  }
});

test("the Prismatic trophy's rainbow runs on where its loop starts again", () => {
  const trophy = fancyPiece("prestige-trophy-5")!;
  // The groove's rightmost pixel.
  const hue = (frame: number) => pixels((p) => trophy.draw(p, frame, "#ffffff")).get("26,19");
  expect(hue(1)).not.toBe(hue(0));
  expect(hue(trophy.frames)).toBe(hue(0));
});
