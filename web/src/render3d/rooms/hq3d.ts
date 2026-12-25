/**
 * The company building (`hq`) as a 3D room: the 2D floor plan (`MAPS.hq`) turned into placed assets, the
 * company wallet's furniture dropped on its slots (`COMPANY_FURNITURE`), the game posters hung along the
 * wall row, and the desks at the house-wide fleet tier (laptop to battlestation). The pieces are the furniture
 * catalog's own (`furnitureAsset`), the same models the shop shows.
 */

import { DESKS } from "@tokenmaxxing/core/desks.ts";
import { MAPS } from "@tokenmaxxing/core/maps.ts";
import type { Rot } from "@tokenmaxxing/core/office.ts";
import { COMPANY_FURNITURE } from "@tokenmaxxing/core/office.ts";
import { POSTERS } from "@tokenmaxxing/core/posters.ts";
import * as THREE from "three";
import { C } from "../../art/palette.ts";
import { Pen } from "../../art/pixels.ts";
import { type Asset, assetById, light } from "../furniture/furniture.ts";
import { furnitureAsset } from "../furniture/furniture3d.ts";
import { canvasTexture, codeScreen, glow, Model, painted, ticks } from "../kit/kit.ts";
import { panel } from "../kit/panel.ts";
import { exitDoorway } from "./exits3d.ts";
import { houseTile } from "./hq-layout.ts";
import { Room, type Turn } from "./room.ts";

/** A small screen on a stand: a foot, a post and a lit code screen facing +z. */
function screen(
  model: Model,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  seed: number,
  turn = 0,
): void {
  const stand = model.part([x, y, z], turn);
  stand.box([0.1, 0.012, 0.08], C.metal, [0, 0, 0]);
  stand.box([0.025, h * 0.35, 0.025], C.metal, [0, 0, -0.01]);
  stand.box([w, h, 0.03], "#2b2433", [0, h * 0.3, 0]);
  stand.plane(w - 0.03, h - 0.03, glow("#fff", codeScreen(seed)), [0, h * 0.3 + h / 2, 0.017]);
}

/** One tile of desk with the setup the company fleet (or a sitter) has (`DESKS`, by index), facing +z. */
export function fleetDesk(tier: number, seed = 1, base = true): Model {
  const model = new Model();
  const level = Math.max(0, Math.min(tier, DESKS.length - 1));
  const [w, d, h] = [0.96, 0.66, 0.62];

  // `base` false is the setup alone, to stand on a desk of another make (the raid's war desks).
  if (base) {
    model.box([w, 0.05, d], C.woodLight, [0, h, 0], 0.015);
    for (const sx of [-1, 1]) model.box([0.05, h, d - 0.08], C.wood, [sx * (w / 2 - 0.05), 0, 0]);
    model.box([w - 0.12, 0.3, 0.02], C.wood, [0, h - 0.3, -d / 2 + 0.04]);
  }

  const top = h + 0.05;

  // Keyboard and a mouse, and a mug.
  model.box([0.32, 0.015, 0.1], "#3c4454", [0, top, 0.16], 0.006);
  model.box([0.05, 0.02, 0.07], "#3c4454", [0.26, top, 0.17], 0.01);
  model.cyl(0.035, 0.07, "#e25d5d", [-0.36, top, 0.0], 0.035, 10);

  if (level === 0) {
    // A laptop covered in stickers.
    model.box([0.38, 0.018, 0.26], C.metalLight, [0, top, 0.0], 0.008);
    const lid = model.part([0, top + 0.01, -0.12]);
    lid.rotation.x = -0.25;
    lid.box([0.38, 0.26, 0.015], C.metalLight, [0, 0, 0], 0.006);
    lid.plane(0.34, 0.22, glow("#fff", codeScreen(seed)), [0, 0.13, 0.009]);
  } else if (level === 1) {
    screen(model, -0.22, top, -0.14, 0.4, 0.26, seed, 0.15);
    screen(model, 0.22, top, -0.14, 0.4, 0.26, seed + 1, -0.15);
  } else if (level === 2) {
    screen(model, 0, top, -0.2, 0.3, 0.22, seed);
    screen(model, -0.3, top, -0.14, 0.28, 0.22, seed + 1, 0.5);
    screen(model, 0.3, top, -0.14, 0.28, 0.22, seed + 2, -0.5);
  } else if (level === 3) {
    // One long curved screen, edge to edge.
    const tex = codeScreen(seed);
    const thirds: THREE.Texture[] = [];
    model.box([0.07, 0.05, 0.09], C.metal, [0, top, -0.2]);
    model.box([0.025, 0.15, 0.025], C.metal, [0, top, -0.22]);
    for (const [i, x] of [-0.28, 0, 0.28].entries()) {
      const seg = model.part([x, top + 0.14, -0.24 + Math.abs(x) * 0.25], -x * 0.55);
      seg.box([0.3, 0.26, 0.025], "#1b1f2a", [0, 0, 0]);
      const face = seg.plane(0.28, 0.24, glow("#fff", tex.clone()), [0, 0.13, 0.014]);
      const map = (face.material as THREE.MeshBasicMaterial).map!;
      map.repeat.set(1 / 3, 1);
      map.offset.set(i / 3, 0);
      map.needsUpdate = true;
      thirds.push(map);
    }
    // The code scrolls on `tex`; each third is a texture of its own and has to be told.
    let drawn = tex.version;
    ticks.push(() => {
      if (tex.version === drawn) return;
      drawn = tex.version;
      for (const map of thirds) map.needsUpdate = true;
    });
  } else {
    // The battlestation: three screens, a glowing tower with a rainbow, RGB under the keys.
    screen(model, 0, top, -0.2, 0.32, 0.24, seed);
    screen(model, -0.31, top, -0.14, 0.28, 0.22, seed + 1, 0.5);
    screen(model, 0.31, top, -0.14, 0.28, 0.22, seed + 2, -0.5);
    const tower = model.part([0.36, top, 0.0]);
    tower.box([0.14, 0.34, 0.3], "#1b1f2a", [0, 0, 0], 0.01);
    const rgb = tower.plane(0.26, 0.28, glow("#8fe3ff"), [0.075, 0.17, 0]);
    rgb.rotation.y = Math.PI / 2;
    const strip = model.box([0.34, 0.012, 0.012], glow("#ff7ab6"), [0, top + 0.012, 0.22]);
    ticks.push((time) => {
      const colour = new THREE.Color().setHSL((time * 0.25) % 1, 0.9, 0.6);
      (strip.material as THREE.MeshBasicMaterial).color.copy(colour);
      (rgb.material as THREE.MeshBasicMaterial).color.copy(colour);
    });
    light(model, [0, top + 0.4, 0.2], "#b47cff", 0.6, 2);
  }
  return model;
}

/** The rug under the tv and sofas, 6 by 3 tiles: the catalog's Persian rug is smaller. */
const bigRug = (): Model => {
  const [w, d] = [6, 3];
  const model = new Model();
  const tex = canvasTexture(w * 16, d * 16, (g) => {
    const W = w * 16;
    const H = d * 16;
    g.fillStyle = "#7a2e2a";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#e0a15a";
    g.fillRect(2, 2, W - 4, H - 4);
    g.fillStyle = "#2f4a7a";
    g.fillRect(4, 4, W - 8, H - 8);
    g.fillStyle = "#c4544b";
    g.beginPath();
    g.moveTo(W / 2, 6);
    g.lineTo(W - 8, H / 2);
    g.lineTo(W / 2, H - 6);
    g.lineTo(8, H / 2);
    g.fill();
    g.fillStyle = "#e0a15a";
    g.beginPath();
    g.moveTo(W / 2, H / 2 - 5);
    g.lineTo(W / 2 + 6, H / 2);
    g.lineTo(W / 2, H / 2 + 5);
    g.lineTo(W / 2 - 6, H / 2);
    g.fill();
    g.fillStyle = "#fbf7ef";
    for (let x = 6; x < W - 4; x += 5) g.fillRect(x, 3, 2, 1);
  });
  model.box([w - 0.1, 0.025, d - 0.1], painted(tex), [0, 0, 0], 0.008);
  return model;
};

/**
 * The office directory (`ς` on the floor, `MAPS.hq`): a wooden board on two posts, a little door per office
 * on its face and "OFFICES" over them. Facing south, where you stand to read it.
 */
export function directoryBoard(): Model {
  const board = new Model();
  for (const x of [-0.42, 0.42]) board.box([0.07, 1.2, 0.07], C.woodDark, [x, 0, 0], 0.015);

  const face = panel(
    1.15,
    0.8,
    (g, w, h) => {
      const pen = new Pen(g);
      pen.rect(0, 0, w, h, "#c89460");
      pen.rect(0, 0, w, 1, "#dcab76");
      const heading = "OFFICES";
      pen.text(heading, Math.round((w - (heading.length * 4 - 1)) / 2), 3, C.ink);
      for (let i = 0; i < 5; i++) {
        const x = 7 + i * 10;
        pen.rect(x, 11, 5, 9, C.woodDark);
        pen.rect(x + 1, 12, 3, 7, i % 2 ? "#f8c43a" : "#8a5a36");
        pen.px(x + 3, 16, C.ink);
      }
    },
    { frame: "#4a3a26", lift: 0.5, px: 52 },
  );
  face.position.z = 0.05;
  board.add(face);
  return board;
}

interface HqOptions {
  /**
   * The company's dropped pieces and posters, by map character and tile (`rot`: turned). None: the plain floor.
   */
  placed?: { ch: string; x: number; y: number; rot?: Rot }[];
  /** An opening in the north wall (room tiles: x, width) where the passage to the hallways leaves the floor. */
  gap?: [number, number];
}

export interface Hq {
  room: Room;
  /** Convert a map tile of the 2D `hq` to a room tile. */
  tile: (x: number, y: number) => [number, number];
}

const flatBig: Asset = { id: "rug", name: "Rug", price: 15, w: 6, d: 3, build: bigRug };

/** The 2D `hq` floor as a `Room`. Room tile (x, z) is map tile (x + 1, y + 2): the walls are the room's own. */
export function buildHq(opts: HqOptions = {}): Hq {
  const rows = MAPS.hq.rows;
  const W = rows[0]!.length - 2;
  const D = rows.length - 3;
  const room = new Room(W, D, {
    floor: "#c9a574",
    wall: "#efe4cf",
    stripe: "#e1d3b6",
    north: [],
    door: null,
    west: [3.5, 7.5],
    gap: opts.gap,
  });
  const tile = houseTile;

  const put = (id: string, x: number, y: number, turn: Turn = 0): void => {
    const asset = assetById.get(id);
    if (!asset) return;
    const [rx, rz] = tile(x, y);
    if (room.fits(asset, rx, rz, turn)) room.place(asset, rx, rz, turn);
  };

  // The base floor plan.
  // `DeskSetups` puts the desk and its screens on it, and changes them.
  const deskAsset: Asset = { id: "desk", name: "Desk", price: 0, w: 1, d: 1, build: () => new Model() };
  const seen = new Set<string>();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row.charAt(x);
      const key = `${x},${y}`;
      if (seen.has(key)) continue;

      switch (ch) {
        case "k":
          put("shelf", x, y);
          break;
        case "b":
          // A bed is two tiles deep: the map writes `b` on both.
          put("bed", x, y);
          seen.add(`${x},${y + 1}`);
          break;
        case "p":
          put("plant", x, y);
          break;
        case "o":
          put("coffee", x, y);
          break;
        case "d": {
          const [rx, rz] = tile(x, y);
          if (room.fits(deskAsset, rx, rz, 0)) room.place(deskAsset, rx, rz, 0);
          break;
        }
        case "c":
          put("chair", x, y, 2);
          break;
        case "t":
          put("tv", x, y);
          seen.add(`${x + 1},${y}`);
          break;
        case "s":
          put("sofa", x, y, 2);
          seen.add(`${x + 1},${y}`);
          break;
      }
    }
  });

  // The rug under the tv and sofas, drawn as one.
  const [rugX, rugZ] = tile(3, 9);
  room.place(flatBig, rugX, rugZ, 0);

  // The company's own pieces and posters.
  for (const p of opts.placed ?? []) {
    const poster = POSTERS.find((entry) => entry.ch === p.ch);
    if (poster) {
      const model = furnitureAsset(poster.art)?.build();
      if (model) room.hang(model, p.x - 1 + (poster.w ?? 1) / 2, 0.95);
      continue;
    }

    const piece = COMPANY_FURNITURE.find((entry) => entry.ch === p.ch);
    if (!piece) continue;
    const asset = furnitureAsset(piece.art);
    if (!asset) continue;

    const [rx, rz] = tile(p.x, p.y);
    // Turned (F): a quarter turn lies it down its column. Half or three quarters round, it stays along its row.
    const rot = p.rot ?? 0;
    const tiles = piece.w ?? 1;
    const [footW, footD] = rot % 2 ? [1, tiles] : Room.footprint(asset, 0);
    if (!room.fits({ ...asset, w: footW, d: footD }, rx, rz, 0)) continue;
    room.placeTurned(asset, rx, rz, 0, rot, tiles);
  }

  // The exit: the front door in the south wall's door tile, opening on daylight, with its lamp and mat.
  const [ex, ez] = tile(11, 13);
  const front = exitDoorway({ outside: true, wall: "#efe4cf" });
  front.position.set(ex + 0.5, 0, ez + 0.5);
  front.rotation.y = Math.PI;
  room.group.add(front);
  return { room, tile };
}
