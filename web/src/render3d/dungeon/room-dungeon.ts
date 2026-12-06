import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import type { RoomId } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { C } from "../../art/palette.ts";
import { CAPS } from "../../game/raidfx.ts";
import { canvasTexture, geometryDetail, Model, seeded, tint, withTicks } from "../kit/kit.ts";
import { floorSlab, WALL_H } from "../rooms/room.ts";
import { skinned, viewOf } from "../rooms/room-skin.ts";
import { type RoomCtx, type RoomSkin, type RoomView, registerRoom } from "../rooms/rooms.ts";
import { wallEase } from "../rooms/walls.ts";
import { DungeonLive } from "./dungeon-live.ts";
import { DUNGEON_ASSETS } from "./dungeon3d.ts";

/** The pieces on the dungeon's map: the dais, torches, war desks and seats, and the way out. */
const PIECES: Record<string, string> = {
  Z: "tile:Z",
  j: "tile:j",
  l: "tile:l",
  r: "tile:r",
  x: "dungeon:exit",
};

type Edge = "n" | "s" | "w" | "e";
const FACING: Record<Edge, number> = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };
const NORMALS: Record<Edge | "none", THREE.Vector3> = {
  n: new THREE.Vector3(0, 0, 1),
  s: new THREE.Vector3(0, 0, -1),
  w: new THREE.Vector3(1, 0, 0),
  e: new THREE.Vector3(-1, 0, 0),
  none: new THREE.Vector3(),
};

/**
 * The stone room, tile by tile from the core map: a painted floor, stone walls in a group per edge (they lower
 * together when the camera looks through them) and a piece on every tile that has one.
 */
function stoneRoom(map: GameMap): RoomSkin & { group: THREE.Group; torches: Model[] } {
  const W = map.width;
  const D = map.height;
  const ch = (x: number, y: number) => map.at(x + map.x0, y + map.y0);
  const edgeOf = (x: number, y: number): Edge | null => {
    if (y <= 1) return "n";
    if (y === D - 1) return "s";
    if (x === 0) return "w";
    if (x === W - 1) return "e";
    return null;
  };
  const group = new THREE.Group();

  const px = 8;
  const rnd = seeded(1325192403);
  const floor = canvasTexture(W * px, D * px, (g) => {
    for (let y = 0; y < D; y++) {
      for (let x = 0; x < W; x++) {
        g.fillStyle = ch(x, y) === "W" ? "#4a4452" : (x + y) % 2 ? "#6b6f80" : "#60647a";
        g.fillRect(x * px, y * px, px, px);
        if (ch(x, y) === "q") {
          g.fillStyle = "#555a6e";
          g.fillRect(x * px + Math.floor(rnd() * 6), y * px + Math.floor(rnd() * 6), 2, 1);
        }
      }
    }
  });
  group.add(floorSlab(W, D, floor, tint(C.floor, -0.4)));

  const walls = new Map<Edge | "none", Model>();
  for (const k of Object.keys(NORMALS) as (Edge | "none")[]) {
    const side = new Model();
    side.userData.rigid = true;
    group.add(side);
    walls.set(k, side);
  }
  for (let y = 0; y < D; y++) {
    for (let x = 0; x < W; x++) {
      if (ch(x, y) !== "W") continue;
      const side = walls.get(edgeOf(x, y) ?? "none")!;
      // The two top rows are the stone's colour; the walls further down the room are a shade darker.
      side.box([1, WALL_H, 1], y <= 1 ? "#3a3446" : tint("#3a3446", -0.03), [x + 0.5, 0, y + 0.5], 0);
      side.box([1.02, 0.1, 1.02], "#1c1924", [x + 0.5, WALL_H, y + 0.5], 0.01);
      side.box([1.01, 0.12, 1.01], "#2a2533", [x + 0.5, 0, y + 0.5], 0.01);
    }
  }

  const torches: Model[] = [];
  const claimed = new Uint8Array(W * D);
  for (let y = 0; y < D; y++) {
    for (let x = 0; x < W; x++) {
      const c = ch(x, y);
      const asset = PIECES[c] ? DUNGEON_ASSETS.find((a) => a.id === PIECES[c]) : undefined;
      if (claimed[y * W + x] || !asset) continue;
      // A block of equal tiles (the dais) is one piece when all of it fits, unclaimed.
      let fits = x + asset.w <= W && y + asset.d <= D;
      for (let j = 0; fits && j < asset.d; j++) {
        for (let i = 0; fits && i < asset.w; i++)
          fits = ch(x + i, y + j) === c && !claimed[(y + j) * W + x + i];
      }
      const [w, d] = fits ? [asset.w, asset.d] : [1, 1];
      for (let j = 0; j < d; j++) {
        for (let i = 0; i < w; i++) claimed[(y + j) * W + x + i] = 1;
      }
      const piece = new Model();
      piece.add(asset.build());
      if (w !== asset.w || d !== asset.d) piece.scale.set(w / asset.w, 1, d / asset.d);
      piece.position.set(x + w / 2, 0, y + d / 2);
      const edge = edgeOf(x, y);
      if (edge) piece.rotation.y = FACING[edge];
      // Things in an edge wall lower with it; the way out stays up, so it is seen through the skirting.
      (edge && c !== "x" ? walls.get(edge)! : group).add(piece);
      if (c === "j") torches.push(piece);
    }
  }

  return {
    group,
    offset: [0, 0],
    torches,
    facing(view) {
      for (const [k, side] of walls) {
        const normal = NORMALS[k];
        const front = normal.lengthSq() > 0 && normal.dot(view) < -0.01;
        side.scale.y += ((front ? 0.06 : 1) - side.scale.y) * wallEase.k;
        side.visible = side.scale.y > 0.02;
      }
    },
  };
}

/**
 * The raid dungeon: the stone room, and over it the live raid (`dungeon-live.ts`): the boss, the raiders at their
 * desks, the missiles, the loot. The torches move to the wall they hang on; Medium thins the crowd (`CAPS.lean`).
 */
function buildDungeon(id: RoomId, ctx: RoomCtx): RoomView {
  const map: GameMap = ctx.map;
  const caps = geometryDetail() === 0 ? CAPS.lean : CAPS.full;
  const built = skinned(() => stoneRoom(map));
  const room = built.value;

  // The torches' brackets stand against the wall: the back row's tile is a half-tile in front of it.
  for (const m of room.torches) m.position.z -= 0.5;

  const made = withTicks(() => new DungeonLive(map, caps));
  const live = made.value;
  room.group.add(live.group);

  // The dungeon is wide: its own framing (9), closer than the other rooms', so the bosses and clones read.
  const view = viewOf(
    id,
    map,
    room,
    [...built.ticks, ...made.ticks],
    {
      extra: live,
      keepers: new Set(),
      free: built.free,
      live: (now) => live.update(now),
    },
    9,
  );
  const dispose = view.dispose;
  return Object.assign(view, {
    liveSigns: () => live.signs(),
    dispose() {
      live.dispose();
      dispose();
    },
  });
}

registerRoom("dungeon", buildDungeon);
