import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ALL_CASE_ITEMS, CASE_BASE } from "@tokenmaxxing/core/case.ts";
import { CASES } from "@tokenmaxxing/core/cases.ts";
import { STALL_WEARABLES } from "@tokenmaxxing/core/julemarked-shop.ts";
import { PRESTIGE_ITEMS } from "@tokenmaxxing/core/prestige.ts";
import type { Item } from "@tokenmaxxing/core/shop.ts";
import type { Look } from "@tokenmaxxing/core/world.ts";
import { CASE_GLASSES, CASE_HATS } from "../src/art/case.ts";
import { CA_H, CA_MS, CA_W } from "../src/art/case-aura.ts";
import { CASE_BOX_FRAMES, CASE_BOX_SIZE } from "../src/art/case-box.ts";
import type { Pose, View } from "../src/art/characters.ts";
import { editionFrame } from "../src/art/editions.ts";
import { PET_H, PET_W, PETS } from "../src/art/pet-base.ts";
import type { Palette, Pen } from "../src/art/pixels.ts";
import { drawWardrobe, wardrobePalette } from "../src/art/wardrobe.ts";

/**
 * Every wearable a case, the pond or a coin stall gives, checked as the game draws it: hats and glasses from the
 * tables `editions.ts` reads, the rest through `drawWardrobe`, pets from `PETS` and auras through `caseAuraFrame`.
 * A new item is covered by being in its catalogue.
 */
const WEARABLES: readonly Item[] = [...ALL_CASE_ITEMS, ...STALL_WEARABLES];
const of = (slot: string) => WEARABLES.filter((i) => i.slot === slot);
const VIEWS = ["down", "side", "up"] as const satisfies readonly View[];
const LAST = Math.max(...WEARABLES.map((i) => i.index));
const SKIN = "#f0c8a0";
type Layer = Parameters<typeof drawWardrobe>[4];

const BARE: Look = {
  style: 0,
  skin: 1,
  hair: 2,
  outfit: 0,
  glasses: 0,
  hat: 0,
  pet: 0,
  held: 0,
  back: 0,
  aura: 0,
  petwear: 0,
  petVariant: 0,
  merch: 0,
  merchWorn: 0,
};
const wearing = (item: Item): Look => ({ ...BARE, [item.slot]: item.index });

/** Every letter of `rows` is a colour of `pal` (or `.`, nothing), and no row is wider than `width`. */
const fits = (what: string, rows: readonly string[], pal: Palette, width = 16) => {
  for (const [y, row] of rows.entries()) {
    expect(row.length, `${what} row ${y} is ${row.length} wide`).toBeLessThanOrEqual(width);
    for (const c of row)
      if (c !== ".") expect(pal[c], `${what} row ${y}: "${c}" is not in the palette`).toBeDefined();
  }
};

interface Grid {
  rows: readonly string[];
  pal: Palette;
}
/** The grids `drawWardrobe` lays for `look` on one layer that a bare look doesn't have: what the item adds. */
function worn(look: Look, view: View, pose: Pose, layer: Layer): Grid[] {
  const lay = (l: Look) => {
    const out: Grid[] = [];
    const pen = { grid: (rows: readonly string[], pal: Palette) => void out.push({ rows, pal }) };
    drawWardrobe(pen as unknown as Pen, l, view, pose, layer, SKIN, false);
    return out;
  };
  const bare = new Set(lay(BARE).map((g) => g.rows));
  return lay(look).filter((g) => !bare.has(g.rows));
}

/** A canvas that records every paint, and whether it lands on whole pixels inside the canvas. */
interface Recorded {
  width: number;
  height: number;
  paints: string[];
  bad: string[];
}
const realDocument = (globalThis as { document?: unknown }).document;
beforeAll(() => {
  (globalThis as { document?: unknown }).document = {
    createElement: () => {
      const canvas: Recorded = { width: 0, height: 0, paints: [], bad: [] };
      const g = {
        fillStyle: "",
        globalAlpha: 1,
        fillRect(x: number, y: number, w: number, h: number) {
          if (w <= 0 || h <= 0) return;
          canvas.paints.push(`${g.fillStyle}@${x},${y},${w},${h}`);
          if (
            ![x, y, w, h].every(Number.isInteger) ||
            x < 0 ||
            y < 0 ||
            x + w > canvas.width ||
            y + h > canvas.height
          )
            canvas.bad.push(`${x},${y} ${w}x${h}`);
        },
        clearRect() {},
        drawImage() {},
      };
      return Object.assign(canvas, { getContext: () => g });
    },
  };
});
afterAll(() => {
  (globalThis as { document?: unknown }).document = realDocument;
});

/** A copy of a module of its own (the query makes it a new instance): nothing another test baked is in its cache. */
const fresh = <T>(path: string): Promise<T> => import(`${path}?fresh`);

describe("hats and glasses", () => {
  test("every one has art for each view it has, on the character's 16 columns, in its palette, and an icon", () => {
    // Hats are drawn from the top row of the 16x16 frame, glasses from row 5.
    for (const [slot, table, tallest] of [
      ["hat", CASE_HATS, 16],
      ["glasses", CASE_GLASSES, 11],
    ] as const)
      for (const item of of(slot)) {
        const art = table[item.id];
        expect(art, `${item.name} (${item.id}): art`).toBeDefined();
        for (const view of VIEWS) {
          const rows = art![view];
          if (!rows) continue;
          expect(rows.length, `${item.name} ${view}: rows`).toBeLessThanOrEqual(tallest);
          for (const row of rows) expect(row, `${item.name} ${view}: row width`).toHaveLength(16);
          fits(`${item.name} ${view}`, rows, art!.pal);
        }
        // The bag, the shop and the floor draw it through `editionFrame`.
        expect(editionFrame(item), `${item.name}: icon`).not.toBeNull();
        // The Julemarked's second walking frame, where one is drawn.
        for (const view of VIEWS)
          for (const g of worn(wearing(item), view, "walkB", "front"))
            fits(`${item.name} walk ${view}`, g.rows, g.pal);
      }
  });

  test("the tables hold nothing beyond the catalogues", () => {
    for (const [slot, table] of [
      ["hat", CASE_HATS],
      ["glasses", CASE_GLASSES],
    ] as const) {
      const ids = new Set(of(slot).map((i) => i.id));
      for (const id of Object.keys(table)) expect(ids.has(id), `${id} is in a catalogue`).toBe(true);
    }
  });
});

describe("outfits", () => {
  test("every one has colours, and marks for all three views on the body below row 9, in its palette", () => {
    for (const item of of("outfit")) {
      const colours = wardrobePalette(item.index);
      for (const k of ["c", "C", "p"]) expect(colours[k], `${item.name}: ${k}`).toMatch(/^#[0-9a-f]{6}$/i);
      for (const view of VIEWS) {
        const [marks, ...rest] = worn(wearing(item), view, "stand", "body");
        expect(rest, `${item.name} ${view}: one set of marks`).toEqual([]);
        expect(marks!.rows.length, `${item.name} ${view}: rows`).toBeGreaterThanOrEqual(3);
        expect(marks!.rows.length, `${item.name} ${view}: rows`).toBeLessThanOrEqual(16 - 9);
        for (const row of marks!.rows) expect(row, `${item.name} ${view}: row width`).toHaveLength(16);
        fits(`${item.name} ${view}`, marks!.rows, marks!.pal);
        // The second walking frame, the beard and the brows, where an outfit has them.
        for (const g of [
          ...worn(wearing(item), view, "walkB", "body"),
          ...worn(wearing(item), view, "stand", "front"),
        ])
          fits(`${item.name} ${view} extras`, g.rows, g.pal);
      }
    }
  });
});

describe("held things", () => {
  /** Held things are drawn behind the body from behind, in front of it otherwise. */
  const layerOf = (view: View): Layer => (view === "up" ? "behind" : "front");

  test("every one lands on one hand, is at most 9 pixels wide, in its palette, walking too", () => {
    for (const item of of("held"))
      for (const view of VIEWS) {
        const [held, ...rest] = worn(wearing(item), view, "stand", layerOf(view));
        expect(held, `${item.name} ${view}: drawn`).toBeDefined();
        expect(rest).toEqual([]);
        const hands = (rows: readonly string[]) => rows.join("").split("h").length - 1;
        expect(hands(held!.rows), `${item.name} ${view}: hands`).toBe(1);
        // Padded to the frame as drawn: what is painted spans at most 9 columns.
        fits(`${item.name} ${view}`, held!.rows, held!.pal, Number.POSITIVE_INFINITY);
        const cols = held!.rows.flatMap((r) => [...r].flatMap((c, x) => (c === "." ? [] : [x])));
        expect(Math.max(...cols) - Math.min(...cols) + 1, `${item.name} ${view}: width`).toBeLessThanOrEqual(
          9,
        );
        // The second walking frame keeps the hand where it was.
        const [walk] = worn(wearing(item), view, "walkB", layerOf(view));
        expect(walk!.rows.length, `${item.name} walk: rows`).toBe(held!.rows.length);
        const handRow = (rows: readonly string[]) => rows.findIndex((r) => r.includes("h"));
        expect(handRow(walk!.rows), `${item.name} walk keeps the hand`).toBe(handRow(held!.rows));
        fits(`${item.name} walk ${view}`, walk!.rows, walk!.pal, Number.POSITIVE_INFINITY);
      }
  });
});

describe("back items", () => {
  const grids = (item: Item, view: View, pose: Pose) => [
    ...worn(wearing(item), view, pose, "behind"),
    ...worn(wearing(item), view, pose, "front"),
  ];

  test("a prestige track's back item moves as its wearer walks away", () => {
    for (const item of PRESTIGE_ITEMS.filter((i) => i.slot === "back"))
      expect(grids(item, "up", "walkB"), item.name).not.toEqual(grids(item, "up", "stand"));
  });

  test("every one is drawn in every view, walking too, inside 16x16 and its palette", () => {
    for (const item of of("back"))
      for (const view of VIEWS)
        for (const pose of ["stand", "walkB"] as const) {
          const drawn = grids(item, view, pose);
          expect(drawn.length, `${item.name} ${view} ${pose}: drawn`).toBeGreaterThan(0);
          for (const g of drawn) {
            expect(g.rows.length, `${item.name} ${view}: rows`).toBeLessThanOrEqual(16);
            fits(`${item.name} ${view} ${pose}`, g.rows, g.pal);
          }
        }
  });
});

describe("pets", () => {
  test("every one has two different 12x10 frames at its look index, in its palette", () => {
    for (const item of of("pet")) {
      const pet = PETS[item.index];
      expect(pet, `${item.name}: pet`).toBeTruthy();
      expect(pet!.frames).toHaveLength(2);
      for (const rows of pet!.frames) {
        expect(rows, `${item.name}: rows`).toHaveLength(PET_H);
        for (const row of rows) expect(row, `${item.name}: row width`).toHaveLength(PET_W);
        fits(item.name, rows, pet!.pal, PET_W);
      }
      // The hop moves it: the frames differ.
      expect(pet!.frames[0], item.name).not.toEqual(pet!.frames[1]);
    }
  });
});

describe("auras", () => {
  // These glows spill past the canvas, clipped and mostly unseen, so they are held to everything but the bounds.
  const SPILLS = new Set(["Lantern Sky", "Mega Mendung", "Gamelan Echo", "Wayang Shadows"]);

  test("every one paints every frame on whole pixels inside its 28x28 canvas, moves, and has an icon", async () => {
    const { caseAuraFrame, caseAuraIcon } =
      await fresh<typeof import("../src/art/case-aura.ts")>("../src/art/case-aura.ts");
    for (const item of of("aura")) {
      const frames: string[] = [];
      for (let f = 0; f < 8; f++) {
        const c = caseAuraFrame(item.index, f * CA_MS) as unknown as Recorded | null;
        expect(c, `${item.name}: frame ${f}`).not.toBeNull();
        expect([c!.width, c!.height]).toEqual([CA_W, CA_H]);
        if (!SPILLS.has(item.name))
          expect({ name: item.name, f, bad: c!.bad }).toEqual({ name: item.name, f, bad: [] });
        expect(c!.paints.length, `${item.name}: frame ${f} paints`).toBeGreaterThanOrEqual(10);
        frames.push(c!.paints.join("|"));
      }
      expect(new Set(frames).size, `${item.name} moves`).toBeGreaterThan(1);
      expect(caseAuraIcon(item.index), `${item.name}: icon`).not.toBeNull();
    }
  });
});

test("only catalogued items have art: no index from CASE_BASE up draws in a slot it isn't sold in", async () => {
  const { caseAuraFrame } = await fresh<typeof import("../src/art/case-aura.ts")>("../src/art/case-aura.ts");
  const sold = (slot: string) => new Set(of(slot).map((i) => i.index));
  const [outfits, held, backs, pets, auras] = ["outfit", "held", "back", "pet", "aura"].map(sold);
  for (let index = CASE_BASE; index <= LAST + 20; index++) {
    const draws = (slot: string, layers: readonly Layer[]) =>
      layers.some((layer) => worn({ ...BARE, [slot]: index }, "down", "stand", layer).length > 0);
    expect(draws("outfit", ["body"]), `outfit ${index}`).toBe(outfits!.has(index));
    expect(draws("held", ["front"]), `held ${index}`).toBe(held!.has(index));
    expect(draws("back", ["behind", "front"]), `back ${index}`).toBe(backs!.has(index));
    expect(!!PETS[index], `pet ${index}`).toBe(pets!.has(index));
    expect(caseAuraFrame(index, 0) !== null, `aura ${index}`).toBe(auras!.has(index));
  }
});

test("each case has its own box, open box and key, on their canvases, and the open box animates", async () => {
  const box = await fresh<typeof import("../src/art/case-box.ts")>("../src/art/case-box.ts");
  for (const kind of ["closed", "open", "key"] as const) {
    const night = box.caseBoxSprite(kind) as unknown as Recorded;
    for (const { id } of CASES) {
      const frames: string[] = [];
      for (let f = 0; f < CASE_BOX_FRAMES[kind]; f++) {
        const c = box.caseBoxSprite(kind, f, id) as unknown as Recorded;
        expect([c.width, c.height]).toEqual([CASE_BOX_SIZE[kind].w, CASE_BOX_SIZE[kind].h]);
        expect({ id, kind, f, bad: c.bad }).toEqual({ id, kind, f, bad: [] });
        expect(c.paints.length, `${id} ${kind} ${f}`).toBeGreaterThan(30);
        frames.push(c.paints.join("|"));
      }
      expect(new Set(frames).size, `${id} ${kind}: every frame differs`).toBe(CASE_BOX_FRAMES[kind]);
      // Left out, the case is the Night Market's; every other case draws its own.
      expect(frames[0] === night.paints.join("|"), `${id} ${kind}`).toBe(id === "night-market");
    }
  }
});
