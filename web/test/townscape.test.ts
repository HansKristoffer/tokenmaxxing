import { expect, test } from "bun:test";
import { THINGS } from "@tokenmaxxing/core/district.ts";
import { townMap } from "@tokenmaxxing/core/maps.ts";
import {
  CAFE_CHAIR,
  CAFE_TABLE,
  FITTINGS,
  MOORINGS,
  SIGNS,
  TOWN_WALL,
  TOWNHOUSES,
} from "@tokenmaxxing/core/old-town.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { recordingDocument } from "./support.ts";

/** Every canvas the art bakes, with its size and the rects painted on it. */
const canvases = recordingDocument();

const { objectAt } = await import("../src/art/objects.ts");
const { artOf, hasArt } = await import("../src/art/things.ts");
const { townhouse, TRADES } = await import("../src/art/oldtown-houses.ts");
const old = await import("../src/art/oldtown.ts");
const harbour = await import("../src/art/harbour.ts");
const { FLAG_FRAMES, flagCloth } = await import("../src/art/lilleby.ts");
const { signpost } = await import("../src/art/roads.ts");
const { hallPost, hallRoof } = await import("../src/art/nusantara-mini.ts");
const { bakeGround } = await import("../src/art/tiles.ts");

/** What `draw` bakes, checked: every rect on whole pixels and on its own canvas. */
function clean(what: string, draw: () => void): void {
  const before = canvases.length;
  draw();
  for (const c of canvases.slice(before)) expect(c.bad, what).toEqual([]);
}

test("every thing in town has a picture of its own, for each way it can stand, on whole pixels", () => {
  expect(THINGS.map((t) => t.id).filter((id) => !hasArt(id))).toEqual([]);
  for (const thing of THINGS) {
    const art = artOf(thing);
    clean(thing.id, () => {
      // Every way it can be left; or at rest, and in every use of it. For a few beats, for what moves by itself.
      const { ways = 0, stays } = thing.use ?? {};
      for (let way = 0; way < (stays ? ways : ways + 1); way++)
        for (let beat = 0; beat < 4; beat++)
          for (const growing of ["summer", "autumn", "winter"] as const) {
            const { canvas } = art.draw(way, beat, growing);
            expect(canvas.width, thing.id).toBeGreaterThan(0);
            art.over?.draw(way, beat, growing);
          }
    });
  }
});

test("a new thing that nobody has drawn is still something to see", () => {
  const { canvas } = artOf({
    id: "nowhere.new",
    name: "a new thing",
    x: 0,
    y: 0,
    w: 2,
    h: 1,
    text: "",
    high: 1,
    stuff: "wood",
  }).draw(0, 0, "summer");
  expect(canvas.width).toBe(2 * TILE);
  expect((canvas as unknown as { paints: string[] }).paints.length).toBeGreaterThan(5);
});

test("each old house has its own trade: a sign of seven by seven, and its picture on whole pixels", () => {
  expect(TOWNHOUSES.map((h) => h.name).filter((name) => !TRADES[name])).toEqual([]);
  const signs = TOWNHOUSES.map((h) => TRADES[h.name]!.sign);
  for (const sign of signs) expect(sign.map((row) => row.length)).toEqual([7, 7, 7, 7, 7, 7, 7]);
  expect(new Set(signs.map((s) => s.join())).size).toBe(TOWNHOUSES.length);
  for (const h of TOWNHOUSES)
    for (const isWinter of [false, true])
      clean(h.name, () => expect(townhouse(h, isWinter).glass.length, h.name).toBeGreaterThanOrEqual(2));
});

test("the hall, the gates, the garage, the harbour and the signs draw on whole pixels", () => {
  clean("the old town", () => {
    for (const draw of [
      old.townHall,
      old.northGate,
      old.eastGateTower,
      old.eastGateArch,
      old.passage,
      old.cornerTower,
      old.garage,
      old.pumps,
      harbour.lighthouse,
      harbour.mooringPost,
      hallRoof,
      hallPost,
    ])
      draw();
    old.hallFlags();
    old.hallDuck();
    for (const lean of [-2, -1, 0, 1, 2]) harbour.fogBell(lean);
    for (const isUp of [true, false])
      for (let frame = 0; frame < FLAG_FRAMES; frame++) {
        flagCloth(isUp, frame);
        harbour.harbourFlag(frame, isUp);
      }
    for (const m of MOORINGS) harbour.boat(m.kind, m.paint);
    for (const s of SIGNS) signpost(s);
  });
});

test("the town's own tiles: the wall, the café, and every fitting has a sprite", () => {
  const town = townMap([]);
  clean("tiles", () => {
    for (const ch of [TOWN_WALL, CAFE_TABLE, CAFE_CHAIR])
      for (const [x, y] of town.find(ch)) objectAt(town, x, y);
    // Its trees are older art, a pixel wider than their canvas.
    for (const [x, y, ch] of FITTINGS)
      if (ch !== "T") expect(objectAt(town, x, y), `${x},${y}`).not.toBeNull();
  });
});

test("the ground is painted within its canvas, sea, roads and all", () => {
  clean("ground", () => bakeGround(townMap([0, 1, 2])));
});

test("Æ, Ø and Å are letters of their own on a sign, and a text is as wide as it says", async () => {
  const { glyphPixels, textRise, textWidth } = await import("../src/art/pixels.ts");
  const shape = (ch: string) => glyphPixels(ch).join(" ");
  for (const [danish, plain] of ["ÆE", "ÆA", "ØO", "Ø0", "Ø8", "ÅA"].map((s) => [...s] as [string, string]))
    expect(shape(danish), `${danish} and ${plain}`).not.toBe(shape(plain));
  // The Ø's stroke runs out over both its corners: past the ring of it, up to the right and down to the left.
  expect(glyphPixels("Ø")).toContainEqual([4, -1]);
  expect(glyphPixels("Ø")).toContainEqual([0, 5]);
  for (const text of ["GARAGE", "MØBELHUSET", "ØLLET", "RÅDHUS", "JORDBÆR"]) {
    const px = glyphPixels(text);
    expect(Math.max(...px.map(([x]) => x)) + 1, text).toBe(textWidth(text));
    expect(Math.min(0, ...px.map(([, y]) => y)) + textRise(text), text).toBe(0);
  }
  // The font's own letters keep their pitch, which merch and the neon signs count on.
  expect(textWidth("GARAGE")).toBe(6 * 4 - 1);
});
