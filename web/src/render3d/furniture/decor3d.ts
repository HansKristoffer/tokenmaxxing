/**
 * Office decor in 3D: every wallpaper and floor of the 2D game (`core/src/decor.ts`) as a texture, painted by the
 * 2D tile painters (`web/src/art/tiles.ts`), 16 texels per tile. Ids are decor.ts's.
 */
import { RepeatWrapping, type Texture } from "three";
import { C } from "../../art/palette.ts";
import { Pen } from "../../art/pixels.ts";
import { FLOOR_ART, WALL_ART } from "../../art/tiles.ts";
import { canvasTexture, planks, tint, wallpaper } from "../kit/kit.ts";
import type { Room } from "../rooms/room.ts";

const TILE = 16;

// MARK: Tables

interface Look {
  id: string;
  /** A fresh texture. */
  texture(): Texture;
  /** World tiles one repeat of the texture covers. */
  span: number;
}

interface FloorLook extends Look {
  /** The colour of the slab's sides. */
  color: string;
}

const FLOOR_SPAN = 4;
const floorLook = (id: string, color: string): FloorLook => ({
  id,
  color,
  span: FLOOR_SPAN,
  texture: () => {
    const art = FLOOR_ART[id]!;
    const t = canvasTexture(TILE * FLOOR_SPAN, TILE * FLOOR_SPAN, (g) => {
      const p = new Pen(g);
      for (let y = 0; y < FLOOR_SPAN; y++) {
        for (let x = 0; x < FLOOR_SPAN; x++) art(p, x * TILE, y * TILE, x, y);
      }
    });
    t.wrapS = t.wrapT = RepeatWrapping;
    return t;
  },
});

export const FLOORS: readonly FloorLook[] = [
  {
    id: "boards",
    color: C.floor,
    span: FLOOR_SPAN,
    texture: () => planks(C.floor, FLOOR_SPAN),
  },
  floorLook("linoleum", "#7fa88a"),
  floorLook("parquet", "#8a5733"),
  floorLook("fiskebenet", "#dcc08e"),
  floorLook("checker", "#8d8d90"),
  floorLook("terrazzo", "#e9e2d6"),
  floorLook("klinker", "#b4634a"),
  floorLook("datacentre", "#9aa3ae"),
  floorLook("douglas", "#e3cba3"),
  floorLook("bornholm", "#6a6f78"),
];

const WALL_COLS = 2;
const wallLook = (id: string): Look => ({
  id,
  span: WALL_COLS,
  texture: () => {
    // The wall is ~3 tiles tall in 2D terms: paint three rows of tiles, two columns wide (some papers alternate).
    const t = canvasTexture(TILE * WALL_COLS, TILE * 3, (g) => {
      const p = new Pen(g);
      const art = WALL_ART[id]!;
      for (let y = 0; y < 3; y++) for (let x = 0; x < WALL_COLS; x++) art(p, x * TILE, y * TILE, x, y);
      // A light lip along the top of the wall, as in 2D.
      p.rect(0, 0, TILE * WALL_COLS, 2, C.wallTopLight);
    });
    t.wrapS = RepeatWrapping;
    return t;
  },
});

export const WALLPAPERS: readonly Look[] = [
  {
    id: "plain",
    span: 1,
    texture: () => wallpaper(C.wall, C.wallDark),
  },
  wallLook("hygge"),
  wallLook("nyhavn"),
  wallLook("rundetaarn"),
  wallLook("jacobsen"),
  wallLook("skagen"),
  wallLook("hammershoi"),
  wallLook("terminal"),
  wallLook("kanban"),
  wallLook("tivoli"),
];

// MARK: Applying

const cache = new Map<string, Texture>();
const cached = (kind: string, look: Look) => {
  const key = `${kind}.${look.id}`;
  let t = cache.get(key);
  if (!t) {
    t = look.texture();
    cache.set(key, t);
  }
  return t;
};

/** An id nobody knows is the plain one, as in 2D. */
const wallpaperOf = (id?: string | null) => WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0]!;
const floorOf = (id?: string | null) => FLOORS.find((f) => f.id === id) ?? FLOORS[0]!;

/** Re-skins a room live. Furniture stays. */
export function applyDecor(room: Room, d: { wall?: string; floor?: string }): void {
  const wall = d.wall === undefined ? undefined : wallpaperOf(d.wall);
  const floor = d.floor === undefined ? undefined : floorOf(d.floor);
  if (!wall && !floor) return;
  room.setDecor({
    wall: wall && { texture: cached("wall", wall), span: wall.span },
    floor: floor && { texture: cached("floor", floor), span: floor.span, color: tint(floor.color, 0) },
  });
}
