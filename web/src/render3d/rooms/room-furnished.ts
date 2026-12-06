import { ALL_CASE_PIECES } from "@tokenmaxxing/core/case-furniture.ts";
import { HOME_PIECES } from "@tokenmaxxing/core/home.ts";
import { type GameMap, LEGEND } from "@tokenmaxxing/core/maps.ts";
import { COMPANY_FURNITURE, FURNITURE, pieceOf, sideways, turnAt } from "@tokenmaxxing/core/office.ts";
import { ownerOfOffice, type RoomId } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { C } from "../../art/palette.ts";
import { DUNGEON_ASSETS, trophyShelf } from "../dungeon/dungeon3d.ts";
import { applyDecor } from "../furniture/decor3d.ts";
import { type Asset, assetById } from "../furniture/furniture.ts";
import { extraAssetById } from "../furniture/furniture3d.ts";
import { earnedBy } from "../furniture/trophies3d.ts";
import { beginTickScope, canvasTexture, endTickScope, Model, painted, seeded, tint } from "../kit/kit.ts";
import { PETS_ASSETS } from "../pets/pets3d.ts";
import { DeskSetups } from "./desk-setups.ts";
import { exitDoorway, exitStairs } from "./exits3d.ts";
import { type Placed, Room, type Turn } from "./room.ts";
import { viewOf } from "./room-skin.ts";
import { type RoomCtx, type RoomSkin, type RoomView, registerRoom, withTicks } from "./rooms.ts";
import { TAVERN_ASSETS } from "./tavern3d.ts";

/**
 * The rooms whose furniture is the players': an Office (its owner's drops) and a company's common room. The map
 * says what stands where (every dropped piece is a character on the floor, `office.ts`), so the room is a plain
 * `Room` (walls, windows, the owner's wallpaper and floor) with each piece placed from its character.
 */

/** A small number from a string, for seeding the random look of a placeholder. */
function hash(s: string): number {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

const labelCache = new Map<string, THREE.CanvasTexture>();
/** A small sign for a placeholder: the tile's name on its colour. */
function nameTexture(name: string, colour: string): THREE.CanvasTexture {
  const key = name + colour;
  let texture = labelCache.get(key);
  if (!texture) {
    texture = canvasTexture(
      128,
      48,
      (g) => {
        g.fillStyle = tint(colour, -0.35);
        g.fillRect(0, 0, 128, 48);
        g.fillStyle = "#fbf7ef";
        g.font = "bold 18px ui-monospace, Menlo, monospace";
        g.textAlign = "center";
        g.textBaseline = "middle";
        const words = name.split(" ");
        const lines =
          words.length > 1 && name.length > 9 ? [words.slice(0, -1).join(" "), words.at(-1)!] : [name];
        for (const [i, line] of lines.entries()) {
          g.fillText(line.slice(0, 11), 64, 24 + (i - (lines.length - 1) / 2) * 20);
        }
      },
      true,
    );
    labelCache.set(key, texture);
  }
  return texture;
}

/** The stand-in for a character the legend names but nobody has drawn: a coloured box with its name on it. */
function placeholder(ch: string): Model {
  const kind = LEGEND[ch];
  const name = kind?.name ?? ch;
  const rnd = seeded(hash(ch));
  const colour = `#${new THREE.Color().setHSL(rnd(), 0.45, 0.55).getHexString()}`;

  // Seats are low and portals tall; anything else gets a random height, so placeholders differ.
  let h: number;
  if (kind?.seat) h = 0.45;
  else if (kind?.portal) h = 1.9;
  else h = 0.8 + rnd() * 0.3;

  const model = new Model();
  model.box([0.84, h, 0.84], colour, [0, 0, 0], 0.04);
  const mat = new THREE.MeshBasicMaterial({ map: nameTexture(name, colour) });
  const front = model.plane(0.7, 0.26, mat, [0, h * 0.5, 0.43]);
  front.castShadow = false;
  const side = model.plane(0.7, 0.26, mat, [0.43, h * 0.5, 0]);
  side.rotation.y = Math.PI / 2;
  return model;
}

/** The 3D piece for each map character that is furniture. */
const ASSET_OF = new Map<string, Asset>();
const bind = (ch: string, id: string) => {
  const asset = assetById.get(id) ?? extraAssetById.get(id);
  if (asset) ASSET_OF.set(ch, asset);
};
for (const [ch, id] of Object.entries({
  p: "plant",
  L: "lamp",
  c: "chair",
  k: "shelf",
  B: "bench",
  d: "office-desk",
  o: "coffee",
  b: "office-bed",
  s: "office-sofa",
  t: "tv",
  // Earned at an outage picnic (`picnic.ts`), a patch of sod two tiles wide.
  g: "touched-grass",
}))
  bind(ch, id);
for (const f of COMPANY_FURNITURE) bind(f.ch, f.art);
for (const h of [...HOME_PIECES, ...ALL_CASE_PIECES]) bind(h.ch, h.art);
for (const asset of [...DUNGEON_ASSETS, ...PETS_ASSETS]) {
  if (/^tile:[UYVQ]$/u.test(asset.id)) ASSET_OF.set(asset.id.slice(5), asset);
}
// The rug is a flat tile of the floor (`furnish` draws it with `flat`); the ghost shows the same.
ASSET_OF.set("=", flat("="));
const stool = TAVERN_ASSETS.find((a) => a.id === "tile:v");
if (stool) ASSET_OF.set("v", stool);

/** The 3D piece for a map character, if it has one. */
export const assetOfChar = (ch: string): Asset | undefined => ASSET_OF.get(ch);

/** Pieces that face the room's south (a chair at a desk, a sofa in front of the TV). */
const TURN: Record<string, Turn> = { c: 2, s: 2, v: 2, μ: 2, Σ: 2 };

export const turnOfChar = (ch: string): Turn => TURN[ch] ?? 0;

/** A flat tile of rug or stage floor: `rug` is the id the room treats as walkable. */
export function flat(ch: string): Asset {
  const colour = ch === "e" ? "#8c5c36" : C.rug;
  return {
    id: "rug",
    name: "Rug",
    price: 0,
    w: 1,
    d: 1,
    build: () => {
      const model = new Model();
      const tex = canvasTexture(16, 16, (g) => {
        g.fillStyle = colour;
        g.fillRect(0, 0, 16, 16);
        g.fillStyle = ch === "e" ? "#9a6a40" : C.rugLight;
        g.fillRect(2, 2, 12, 12);
      });
      model.box([1, 0.025, 1], painted(tex), [0, 0, 0], 0.005);
      return model;
    },
  };
}

/** Furniture characters: what is placed from the map, with the footprint width of each. */
const WIDTH = new Map<string, number>(
  [...FURNITURE, ...COMPANY_FURNITURE, ...HOME_PIECES, ...ALL_CASE_PIECES].map((p): [string, number] => [
    p.ch,
    p.w ?? 1,
  ]),
);
/** Characters drawn flat on the floor (the rug and the stage floor), not as a model. */
const FLAT = new Set(["=", "e"]);

/**
 * Fills `room` with what the map has on its floor. A map tile (x, y) is room tile (x - inset[0], y - inset[1]),
 * because the room's walls sit outside the floor.
 */
export function furnish(
  room: Room,
  map: GameMap,
  inset: [number, number],
  models: Partial<Record<string, () => Model>> = {},
): Placed[] {
  const placed: Placed[] = [];
  const done = new Set<string>();
  map.rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row.charAt(rx);
      const key = `${rx},${ry}`;
      if (done.has(key)) continue;
      const x = rx + map.x0 - inset[0];
      const z = ry + map.y0 - inset[1];
      // Wall tiles sit outside the floor inset; hang them before the floor bounds check.
      const piece = pieceOf(ch);
      if (piece?.wall) {
        const asset = ASSET_OF.get(ch);
        const width = piece.w ?? 1;
        for (let i = 1; i < width; i++) done.add(`${rx + i},${ry}`);
        if (asset && x >= 0 && x + width <= room.W) {
          const model = models[ch]?.() ?? asset.build();
          room.hang(model, x + width / 2, 0.95);
          placed.push({ asset, x, z, turn: 0, model });
        }
        continue;
      }
      if (x < 0 || z < 0 || x >= room.W || z >= room.D) continue;
      if (FLAT.has(ch)) {
        placed.push(room.place(flat(ch), x, z));
        continue;
      }
      const asset = ASSET_OF.get(ch);
      if (!asset) {
        // Things the legend names but no one has drawn: a labelled block, so the tile is not empty.
        const legend = LEGEND[ch];
        const isLabelledBlock = !"WΨΘπ".includes(ch) && ch !== "_" && WIDTH.has(ch);
        if (legend?.name && !legend.walk && !legend.portal && isLabelledBlock) {
          const block = {
            id: `ph:${ch}`,
            name: legend.name,
            price: 0,
            w: 1,
            d: 1,
            build: () => placeholder(ch),
          };
          placed.push(room.place(block, x, z));
        }
        continue;
      }

      // A piece several tiles wide writes its character on each.
      const width = Math.max(1, Math.round(WIDTH.get(ch) ?? asset.w));
      // Turned a quarter (F), it lies down its column instead, from this top tile.
      const turned = turnAt(map, rx + map.x0, ry + map.y0);
      for (let i = 1; i < width; i++) {
        const covered = sideways(turned?.rot) ? `${rx},${ry + i}` : `${rx + i},${ry}`;
        done.add(covered);
      }

      placed.push(
        turned
          ? room.placeTurned(asset, x, z, TURN[ch] ?? 0, turned.rot, width, models[ch]?.())
          : room.place(asset, x, z, TURN[ch] ?? 0, models[ch]?.()),
      );
    }
  });
  return placed;
}

/** The window columns of a map's top wall row (`Ψ`), as the room's `north` list (a tile's middle, inset applied). */
function windowsOf(map: GameMap, row: number, inset: number): number[] {
  const out: number[] = [];
  const rowText = map.rows[row - map.y0] ?? "";
  for (let x = 0; x < rowText.length; x++) {
    if (rowText[x] === "Ψ") out.push(x + map.x0 - inset + 0.5);
  }
  return out;
}

interface Furnished {
  room: Room;
  placed: Placed[];
}

/** An Office or a common room, with its owner's wallpaper and floor. */
function buildFurnished(id: RoomId, ctx: RoomCtx): RoomView {
  const map = ctx.map;
  const office = id.startsWith("office");
  const inset: [number, number] = office ? [1, 1] : [1, 2];
  const W = map.width - 2;
  const D = map.height - inset[1] - 1;

  const scope = beginTickScope();
  const built = withTicks(() => {
    const room = new Room(W, D, {
      north: office ? [3, 7] : windowsOf(map, 1, inset[0]),
      door: null,
      west: [],
      ...(office ? {} : { floor: "#c9a574", wall: "#efe4cf", stripe: "#e1d3b6" }),
    });
    if (map.decor) applyDecor(room, map.decor);

    // The owner's trophies are on the shelf: the real ones (the room is built again when they change).
    const owner = ownerOfOffice(id);
    const placed = furnish(
      room,
      map,
      inset,
      owner === null ? {} : { U: () => trophyShelf(earnedBy(owner), true) },
    );

    // The way out, which `furnish` leaves to the room: the Office's door in its south wall, the common room's
    // stairs down. A door stands on its wall tile; stairs on the floor tile in front (the Room's wall is thin).
    for (const [ex, ey] of map.find("x")) {
      const x = ex + map.x0 - inset[0];
      const z = ey + map.y0 - inset[1];
      const exit = office ? exitDoorway() : exitStairs("down");
      exit.position.set(x + 0.5, 0, office ? z + 0.5 : z - 0.5);
      exit.rotation.y = Math.PI;
      room.group.add(exit);
    }
    return { room, placed } satisfies Furnished;
  });

  const { room } = built.value;
  endTickScope(scope, room.group);
  const skin: RoomSkin = { group: room.group, offset: inset, facing: (v) => room.facing(v) };
  const desks = new DeskSetups(map, built.value.placed, inset);
  return viewOf(id, map, skin, built.ticks, {
    extra: built.value,
    keepers: new Set(),
    frame: (f) => desks.update(f.now),
  });
}

registerRoom("office", buildFurnished);
registerRoom("common", buildFurnished);
