import { plotId, setTown } from "@tokenmaxxing/core/maps.ts";
import { doorsFor, setHq, setOffice } from "@tokenmaxxing/core/office.ts";
import { SHOP_ROOM } from "@tokenmaxxing/core/shoprooms.ts";
import { TROPHIES, type Trophy } from "@tokenmaxxing/core/trophies.ts";
import { type CompanyInfo, mapOf, type RoomId } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { batchRoom } from "../engine/stage3d.ts";
import { watchShelf } from "../furniture/trophies3d.ts";
import { buildRoom, prepareRoom, type RoomView } from "../rooms/rooms.ts";
import "../rooms/room-loaders.ts";
import "../town/room-town.ts";
import { type BakeMode, bakePending, freezeLayer, syncBaked } from "./bake.ts";
import { sceneStats } from "./stats.ts";

/** A little SVG monogram as a data URL, so the sample companies have logos without any files. */
function logo(letter: string, fg: string, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="18" fill="${bg}"/><circle cx="48" cy="48" r="34" fill="${fg}"/><text x="48" y="64" font-family="system-ui,sans-serif" font-weight="900" font-size="46" text-anchor="middle" fill="${bg}">${letter}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const brand = (roof: string, wall: string, trim: string, plaque: string, letter: string, fg: string) => ({
  roof,
  wall,
  trim,
  plaque,
  logo: logo(letter, fg, plaque),
});

const company = (
  id: number,
  name: string,
  plot: number,
  members: number,
  tokens30d: number,
  b: CompanyInfo["brand"],
  deskFleet = 0,
): CompanyInfo => ({
  id,
  name,
  plot,
  members,
  todayTokens: tokens30d / 30,
  tokens30d,
  website: null,
  brand: b,
  deskFleet,
});

/** The town the headless counts build: one company of each house tier round the square, most of them branded. */
export const SAMPLE_COMPANIES: readonly CompanyInfo[] = [
  company(
    1,
    "Nightshift Labs",
    plotId(2, 0),
    4,
    400e9,
    brand("#3f7a78", "#f6ecd6", "#d4a93a", "#1f2a3c", "N", "#d4a93a"),
  ),
  company(
    2,
    "Pixel Forge",
    plotId(2, 1),
    6,
    150e9,
    brand("#4f8fe0", "#fbf4e6", "#8a6d3b", "#ffffff", "P", "#4f8fe0"),
    3,
  ),
  company(
    3,
    "Rubber Duck",
    plotId(-1, 0),
    3,
    30e9,
    brand("#e25d5d", "#ffffff", "#3b62a8", "#f5d14a", "D", "#e25d5d"),
    1,
  ),
  company(4, "Solo", plotId(-1, 1), 1, 3e9, null),
  company(5, "Hobby Hackers", plotId(0, 2), 5, 1e9, null),
  company(
    6,
    "Cellar Dwellers",
    plotId(3, 0),
    9,
    0.2e9,
    brand("#7a5a9a", "#d49c67", "#5b3fbf", "#e4f5fd", "C", "#5b3fbf"),
  ),
];

/**
 * The rooms players see, by budget name, as the sample world has them: Pixel Forge's house with a hallway of nine
 * offices, and the first player's Office.
 */
export const SAMPLE_ROOMS: Record<string, RoomId> = {
  town: "town",
  hq: "hq:2",
  office: "office:1",
  inn: "inn",
  upstairs: "upstairs",
  basement: "basement",
  dungeon: "dungeon",
  ...Object.fromEntries(Object.values(SHOP_ROOM).map((id) => [id, id as RoomId])),
  julemarked: "julemarked",
};

let ready: Promise<void> | null = null;

/**
 * Sets up the sample world (its town, the company house's hallway, two Offices, a shelf of trophies) and fetches every
 * room's code, as the game would on walking in.
 */
export function loadSampleWorld(): Promise<void> {
  ready ??= (async () => {
    setTown(SAMPLE_COMPANIES.map((c) => c.plot));
    const owners = Array.from({ length: 9 }, (_, i) => ({
      userId: i + 1,
      name: `P${i + 1}`,
      open: i % 3 !== 0,
      slot: i,
    }));
    setHq(2, doorsFor(owners));
    setOffice(1, 1, {});
    setOffice(2, 2, { wall: "#cfe0ee", floor: "#9a7b55" });
    // Most trophies earned: a shelf of unearned ones is flat dark boxes and costs less.
    const earned = TROPHIES.filter((_, i) => i % 4 !== 3).map((t) => ({ id: t.id }) as Trophy);
    await watchShelf(1, 0, async () => earned);
    await Promise.all(Object.values(SAMPLE_ROOMS).map(prepareRoom));
  })();
  return ready;
}

/** While a room is batched: the hour its schedules are asked to show (`StageHooks.clock`). */
let probeMinutes: number | null = null;
const hooks = {
  clock: (m: number | null) => {
    probeMinutes = m;
  },
};

/** Room `id` of the sample world (a `RoomId`, or a budget name), built as the game builds it. */
export function buildSampleRoom(id: string): RoomView {
  const room = (SAMPLE_ROOMS[id] ?? id) as RoomId;
  return buildRoom(room, {
    map: mapOf(room),
    companies: SAMPLE_COMPANIES,
    minutes: () => probeMinutes ?? 720,
  });
}

export interface RoomCost {
  drawCalls: number;
  triangles: number;
  materials: number;
  textureMB: number;
  /** Canvas textures a room holds (after atlasing) and its largest edge in pixels. */
  textures: number;
  biggest: number;
  geometryMB: number;
  lights: number;
  buildMs: number;
}

const MIB = 1_048_576;

interface MeasureOptions {
  actors?: "frozen" | "live";
  variant?: BakeMode;
}

/**
 * Counts a fresh room at noon so street animation cannot change which parts the samples consider static.
 */
export function measureRoom(id: string, options: MeasureOptions = {}): RoomCost {
  const page = globalThis.location as { search: string };
  const search = page.search;
  page.search = "?clock=12:00";
  try {
    return measure(id, options);
  } finally {
    page.search = search;
  }
}

/** Batches a room as its stage does (`batchRoom`, then the pipeline's `syncBaked` until its walls have settled). */
export function batchSampleRoom(view: RoomView, variant: BakeMode = "smooth"): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(view.group);
  batchRoom(view, hooks);
  // The room is batched at once; the walls that lower are watched a few frames first, as on screen.
  for (let frame = 0; frame === 0 || (bakePending(scene) && frame < 60); frame++) syncBaked(scene, variant);
  return scene;
}

function measure(id: string, options: MeasureOptions): RoomCost {
  const start = performance.now();
  const view = buildSampleRoom(id);
  const buildMs = performance.now() - start;
  const variant = options.variant ?? "smooth";
  const scene = batchSampleRoom(view, variant);
  // People and pets that stand about are merged at run time (see `freeze.ts`), so count them as the player sees
  // them.
  const actors: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (o.userData.actor) actors.push(o);
  });
  if (options.actors !== "live") for (const a of actors) freezeLayer(a, variant);
  const after = sceneStats(scene);
  let texBytes = 0;
  let biggest = 0;
  const seen = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    const slots = (Array.isArray(m) ? m : [m]).flatMap((x) => Object.values(x ?? {}));
    for (const v of slots) {
      const t = v as THREE.Texture;
      const img = t?.isTexture ? (t.image as { width?: number; height?: number } | null) : null;
      if (!img || seen.has(t)) continue;
      seen.add(t);
      biggest = Math.max(biggest, img.width ?? 0, img.height ?? 0);
      if (t.mipmaps.length > 0) {
        for (const mip of t.mipmaps) {
          if ("width" in mip && "height" in mip) texBytes += mip.width * mip.height * 4;
        }
      } else {
        // Without the mip levels in hand, estimate: a full mip chain adds about a third (4/3) to the base level.
        const mipChain = t.generateMipmaps ? 1.34 : 1;
        texBytes += (img.width ?? 0) * (img.height ?? 0) * 4 * mipChain;
      }
    }
  });
  let geometryBytes = 0;
  const geometries = new Set<THREE.BufferGeometry>();
  scene.traverse((o) => {
    const geometry = (o as THREE.Mesh).geometry;
    if (!geometry || geometries.has(geometry)) return;
    geometries.add(geometry);
    geometryBytes += geometry.index?.array.byteLength ?? 0;
    for (const a of Object.values(geometry.attributes)) geometryBytes += a.array.byteLength;
  });
  view.dispose();
  return {
    drawCalls: after.drawables,
    triangles: Math.round(after.triangles),
    materials: after.materials,
    textureMB: Math.round((texBytes / MIB) * 10) / 10,
    textures: seen.size,
    biggest,
    geometryMB: Math.round((geometryBytes / MIB) * 10) / 10,
    lights: after.lights,
    buildMs: Math.round(buildMs * 10) / 10,
  };
}
