/**
 * The town outside, drawn from the same tile map as the 2D game (`data/town.ts`, a snapshot of
 * `core/src/maps.ts`): every tile character becomes ground or a prop, every `H` block a building (the
 * Tavern at `I`, a company house at each `D`). Its doors are `TownDoor`s, for their signs and live boards.
 * What is drawn by hand round the square comes from its own builders: the old town and the harbour (`oldtown3d.ts`), the
 * paint on the roads (`roads3d.ts`), and the quarters (`quarter3d.ts`).
 * World units are tiles: tile (tx, ty) covers x from `tx - x0 + MARGIN`, z from `ty - y0 + MARGIN`.
 */

import {
  DISTRICTS,
  type District,
  districtAt,
  isPond,
  OLD_TOWN_THINGS,
} from "@tokenmaxxing/core/district.ts";
import { trunkAt } from "@tokenmaxxing/core/fps/solids.ts";
import { JULE_GATE_DOOR } from "@tokenmaxxing/core/julemarked.ts";
import { frontOf, type GameMap, PLAZA, plotAt, TOWN_SPAWN } from "@tokenmaxxing/core/maps.ts";
import {
  BEACH_ENDS,
  BOLLARDS,
  CAFE_CHAIR,
  CAFE_TABLE,
  COAST,
  GARAGE_SITE,
  HALL,
  HARBOUR,
  inOldTown,
  SEA,
  SIGNS,
  TOWNHOUSES,
} from "@tokenmaxxing/core/old-town.ts";
import { bakedLook, type SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import { CALM, type Weather } from "@tokenmaxxing/core/sky.ts";
import {
  CART,
  deliveredAt,
  PAPER,
  paperboyAt,
  paperRound,
  paperSpot,
  SNAIL,
} from "@tokenmaxxing/core/street.ts";
import { type Front, inWoods } from "@tokenmaxxing/core/town-plan.ts";
import {
  BOULDER,
  CAMPFIRE,
  LOG_SEAT,
  SHELTER,
  STONE_WALL,
  STREET_LAMP,
  WOODPILE,
} from "@tokenmaxxing/core/town-tiles.ts";
import { WINDMILL } from "@tokenmaxxing/core/windmill.ts";
import { houseTier, houseTierName } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { C } from "../../art/palette.ts";
import { seasonLookNow } from "../../game/seasons.ts";
import { clockPin } from "../../game/sky.ts";
import { type Company, type TownMap, townMap } from "../data/town.ts";
import type { WaterView } from "../engine/post.ts";
import {
  canvasTexture,
  geometryDetail,
  glass,
  Model,
  painted,
  seeded,
  textureCap,
  ticks,
  toon,
} from "../kit/kit.ts";
import { SHOP_DOOR_CHAR, SHOP_IDS, SHOP_SPECS, type ShopId } from "../shops/catalog.ts";
import { coast, pondside } from "./coast3d.ts";
import { ICE } from "./cold3d.ts";
import { growPlants, type PlantKind, plant } from "./foliage3d.ts";
import { type Footprint, sow, takenBy } from "./grass3d.ts";
import {
  groundSheets,
  hash,
  jettyRunsNorth,
  MARGIN,
  SEA_REPEATS,
  type Surface,
  seaTexture,
  soilTexture,
  surfaceAt,
} from "./ground3d.ts";
import { julemarkedGate3d } from "./julemarked-parts.ts";
import type { LifeSpots } from "./life3d.ts";
import { lilleBy3d } from "./lilleby3d.ts";
import { nusantaraMini3d } from "./nusantaramini3d.ts";
import { oldTown3d } from "./oldtown3d.ts";
import { bollard, lime, oldLamp, townBench } from "./oldtown3d-street.ts";
import {
  bush,
  castTree,
  flowerBed,
  grandFountain,
  hedge,
  LEAF,
  lanternPillar,
  parkBench,
  type Species,
  streetLamp,
  stripLights,
  TREE_PLANTER_H,
  treePlanter,
} from "./props.ts";
import type { BuildQuarter, Quarter3d } from "./quarter3d.ts";
import { roadsAndSlabs, signpost } from "./roads3d.ts";
import { drift, Island, type Land, TURF_ENDS, terrain, WATER_LEVEL } from "./terrain3d.ts";
import { companyHouse, houseFootprint, tavernBuilding } from "./town3d-houses.ts";
import {
  type Board,
  buildSnail,
  type Chalkboard,
  chalkboard,
  coffeeStand,
  dungeonGate,
  goalFlag,
  leaderboard,
  paperBike,
  paperRoll,
  polseCart,
  type StarCounter,
  starCounter,
} from "./town3d-props.ts";
import { boulder, campfire, logSeat, shelter, stoneWall, woodpile } from "./wild3d.ts";
import { type Windmill, windmill } from "./windmill3d.ts";

export { MARGIN };

/** Who draws each quarter. */
const QUARTERS: Partial<Record<District["id"], BuildQuarter>> = {
  "lille-by": lilleBy3d,
  "nusantara-mini": nusantaraMini3d,
};
/** On a quarter's ground these are its builder's to draw, as its things are. */
const QUARTERS_OWN = new Set(["^", "T", STONE_WALL]);

/** How thick the island's slab of soil is. */
const SLAB_DEPTH = 1.5;

interface TownDoor {
  /** `inn`, `dungeon`, or `hq:<plot>`. */
  id: string;
  kind: "inn" | "hq" | "dungeon" | "shop" | "julemarked";
  label: string;
  plot?: number;
  shop?: ShopId;
  companyId?: number;
  /** The tile you step on to go through, and its middle in world units (x, z). */
  tile: [number, number];
  at: [number, number];
  /** Which way it faces. */
  front: Front;
}

interface TownSpots {
  /** Paths walked back and forth or round (world x, z). */
  routes: { points: [number, number][]; loop: boolean }[];
  /** Seats: where, how high one sits, which way one faces. */
  seats: { at: [number, number]; y: number; turn: number }[];
  start: [number, number];
}

export interface Town3d {
  group: THREE.Group;
  /** World size, margin included. */
  size: [number, number];
  /** The tiles drawn. */
  map: TownMap;
  doors: TownDoor[];
  /** A company's door by plot. */
  doorOf: (plot: number) => TownDoor | undefined;
  /** Tile -> world (middle of the tile) and back. */
  toWorld: (tx: number, ty: number) => [number, number];
  toTile: (x: number, z: number) => [number, number];
  spots: TownSpots;
  boards: { leaderboard: Board; chalkboard: Chalkboard; stars: StarCounter };
  /** The houses by plot, so a caller can wave at a window or restyle one. */
  houses: Map<number, Model>;
  /** Street life, worked out from the clock (minutes since midnight in Aarhus). */
  setClock: (minutes: () => number) => void;
  /** The crowns of the broadleaf trees (world x, height, z): where autumn's leaves fall from. */
  canopies: readonly (readonly [number, number, number])[];
  /** The windmills' wind (the game's weather); calm until it is set. */
  setWeather: (weather: () => Weather) => void;
  /** The windmills, by their top-left tile ("x,y"). */
  windmills: Map<string, Windmill>;
  /** Where the full tiers' small life lives (`life3d.ts`). */
  life: LifeSpots | null;
  /** On the full tiers: the island the town stands on, and the water round and in it. */
  island: Island | null;
  water: WaterView | null;
  /** The quarters and the old town, for what they do every frame. */
  quarters: readonly Pick<Quarter3d, "update">[];
  /** Lets go of what the group does not hold. */
  dispose: () => void;
}

/**
 * The bushes' green on the day: bronzing a little in autumn, dull in winter. Only a little: the Voxel style draws a
 * bush as a cube, and a brown one reads as a cardboard box.
 */
function hedgeColour(look: SeasonLook): string {
  const c = new THREE.Color(LEAF[1]!);
  c.lerp(new THREE.Color("#8f8a35"), look.turn * 0.5);
  c.lerp(new THREE.Color("#5b7f4c"), look.dormant * (1 - look.turn) * 0.7);
  return `#${c.getHexString()}`;
}

const SIDES = [
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
] as const;

/**
 * Which way a bench on tile (tx, ty) faces: on the square the fountain, square-on, along whichever axis it lies further;
 * by the water the water; and elsewhere the way it stands beside.
 */
function benchTurn(map: TownMap, tx: number, ty: number, fountain: readonly [number, number] | null): number {
  const facing = (dx: number, dz: number) => Math.atan2(dx, dz);
  if (fountain && surfaceAt(map, tx, ty) === "plaza") {
    const [dx, dz] = [fountain[0] - tx, fountain[1] - ty];
    return Math.abs(dx) > Math.abs(dz) ? facing(Math.sign(dx), 0) : facing(0, Math.sign(dz) || 1);
  }
  // South and east first: that is where the harbour looks out.
  for (const [dx, dy] of SIDES)
    for (let far = 1; far <= SEES_WATER; far++)
      if (map.at(tx + dx * far, ty + dy * far) === SEA) return facing(dx, dy);
  if (ty >= COAST - SEES_WATER * 2 && inOldTown(tx, ty)) return 0;
  // Klostergården's looks back into the yard; one by a road, at the road.
  const way = SIDES.find(([dx, dy]) => map.at(tx + dx, ty + dy) === ",");
  return way ? facing(way[0], way[1]) : Math.PI;
}
/** Tiles from which the water is what one looks at. */
const SEES_WATER = 5;

/** How high one sits on a bench or a log, and on a café's chair. */
const BENCH_Y = 0.3;
const CHAIR_Y = 0.32;

/** The town's trees, picked by tile: two in six blossom in spring, two are evergreen. */
const SPECIES: Species[] = ["round", "cherry", "pine", "oak", "apple", "pine"];
/** What seeds itself where nobody gardens: spruce, with beech and birch among them. An oak costs three spruces. */
const WILD: Species[] = ["pine", "round", "pine", "pine", "round", "pine", "round", "pine"];
/** Tiles from the nearest lane or house at which a tree is a wild one. */
const WILD_FROM = 3;

/** Out of reach of any garden: no house, lane or paving within `WILD_FROM` tiles. */
function isWild(map: TownMap, tx: number, ty: number): boolean {
  for (let dy = -WILD_FROM; dy <= WILD_FROM; dy++)
    for (let dx = -WILD_FROM; dx <= WILD_FROM; dx++)
      if (",:HĦD".includes(map.at(tx + dx, ty + dy))) return false;
  return true;
}

/** Aarhus's wall clock, in minutes since midnight (`?clock=HH:MM` moves it). */
function aarhusMinutes(): number {
  if (clockPin !== null) return clockPin;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Copenhagen",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0) % 24;
  return part("hour") * 60 + part("minute") + part("second") / 60;
}

/** Medium's ground: the map painted once, in sheets, on a slab of soil whose layers show on the edge. */
function paintedSlab(map: TownMap, width: number, depth: number) {
  const soil = soilTexture();
  const edge = (along: number) => {
    const t = soil.clone();
    t.repeat.set(along / (SLAB_DEPTH * 2), 1);
    return painted(t);
  };
  const [alongX, alongZ] = [edge(depth), edge(width)];
  const group = new THREE.Group();
  const under = toon("#4f3727");
  const box = new THREE.Mesh(new THREE.BoxGeometry(width, SLAB_DEPTH, depth), [
    alongX,
    alongX,
    under,
    under,
    alongZ,
    alongZ,
  ]);
  // Its top is a hair under the sheets that lie on it.
  box.position.set(width / 2, -SLAB_DEPTH / 2 - 0.01, depth / 2);
  group.add(box);
  const lay = (x0: number, z0: number, x1: number, z1: number, map: THREE.Texture): THREE.Mesh => {
    const flat = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
    const sheet = new THREE.Mesh(flat, painted(map));
    sheet.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    sheet.receiveShadow = true;
    group.add(sheet);
    return sheet;
  };
  const { sheets, shade } = groundSheets(map, textureCap());
  for (const { texture, x0, z0, x1, z1, inset } of sheets) {
    const uv = lay(x0, z0, x1, z1, texture).geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, inset[0] + uv.getX(i) * (1 - 2 * inset[0]), inset[1] + uv.getY(i) * (1 - 2 * inset[1]));
  }
  const beach = Math.max(...sheets.map((s) => s.z1));
  const sea = seaTexture(depth - beach);
  sea.repeat.set(width / SEA_REPEATS, 1);
  lay(0, beach, width, depth, sea);
  return { group, shade };
}

/** Builds the town for these companies. `made` is its map, for whoever has it. */
export function buildTown3d(companies: readonly Company[], made?: GameMap): Town3d {
  const map = townMap(
    companies.map((c) => c.plot),
    made,
  );

  // The shops stand where the game's town has them: the map has each 5x4 front (`Ħ`) with its door tile.
  const shopSlots: { id: ShopId; door: [number, number] }[] = SHOP_IDS.flatMap((id) => {
    const door = map.find(SHOP_DOOR_CHAR[id])[0];
    return door ? [{ id, door }] : [];
  });
  const width = map.width + MARGIN * 2;
  const depth = map.height + MARGIN * 2;
  const wx = (tx: number) => tx - map.x0 + MARGIN;
  const wz = (ty: number) => ty - map.y0 + MARGIN;
  const toWorld = (tx: number, ty: number): [number, number] => [wx(tx) + 0.5, wz(ty) + 0.5];
  const toTile = (x: number, z: number): [number, number] => [
    Math.floor(x) + map.x0 - MARGIN,
    Math.floor(z) + map.y0 - MARGIN,
  ];

  const g = new THREE.Group();
  // High and Ultra stand the town on an island (`terrain3d.ts`). Medium keeps the light one: a painted slab.
  const island = geometryDetail() ? new Island(map) : null;
  let shade: (x: number, z: number, rx: number, rz?: number) => void;
  let land: Land | null = null;
  if (island) {
    const made = terrain(island);
    land = made;
    g.add(land.mesh);
    shade = (x, z, rx, rz = rx) => made.shade(x, z, Math.max(rx, rz));
  } else {
    const slab = paintedSlab(map, width, depth);
    g.add(slab.group);
    shade = slab.shade;
  }

  const add = (m: THREE.Object3D, x: number, z: number, turn = 0, scale = 1) => {
    m.position.set(x, 0, z);
    m.rotation.y = turn;
    m.scale.setScalar(scale);
    g.add(m);
    return m;
  };
  // The season's look, as baked (`core/src/seasons.ts`): the town is built again when it changes.
  const season = bakedLook(seasonLookNow().look);
  const hedgeGreen = hedgeColour(season);
  const canopies: [number, number, number][] = [];
  /** Where the buildings stand, for the grass to grow up to. */
  const footprints: Footprint[] = [];
  /** A tree for the season; a broadleaf's crown is where leaves fall from. */
  const tree = (species: Species, seed: number, size: number, x: number, z: number, y = 0) => {
    // The full tiers grow it from leaves; every third of the round ones is a birch.
    const kind: PlantKind =
      species === "round" ? (seed % 3 ? "beech" : "birch") : species === "pine" ? "spruce" : species;
    const model = island ? plant(kind, seed, size * 1.12) : castTree(species, seed, size, season);
    model.position.set(x, y, z);
    g.add(model);
    shade(x, z, size * (species === "oak" ? 1.35 : 0.96));
    if (species !== "pine") canopies.push([x, y + 1.35 * size * (species === "oak" ? 1.6 : 1), z]);
  };
  const doors: TownDoor[] = [];
  const seats: TownSpots["seats"] = [];
  const quarters: Quarter3d[] = [];
  const houses = new Map<number, Model>();
  const papers: Model[] = [];
  const byPlot = new Map(companies.map((c) => [c.plot, c]));

  // Each tile of the map, and what it is made of, is collected here and placed once below.
  const flowers: [number, number, string][] = [];
  const beds: [number, number, number][] = [];
  const stones: [number, number, number][] = [];
  const water: [number, number][] = [];
  const sea = map.find(SEA).length > 0;
  const mills: [number, number][] = [];
  const fountains = map.find("F");
  const fxs = fountains.map(([x]) => x);
  const fys = fountains.map(([, y]) => y);
  // The middle of its 2x2 tiles.
  const fountainTile = [
    (Math.min(...fxs) + Math.max(...fxs)) / 2,
    (Math.min(...fys) + Math.max(...fys)) / 2,
  ] as const;
  const [fountainX, fountainZ] = [wx(fountainTile[0] + 0.5), wz(fountainTile[1] + 0.5)];
  const boards = { leaderboard: leaderboard(), chalkboard: chalkboard(), stars: starCounter() };
  const jetties: [number, number, boolean][] = [];
  for (let ty = map.y0; ty < map.y0 + map.height; ty++)
    for (let tx = map.x0; tx < map.x0 + map.width; tx++) {
      const ch = map.at(tx, ty);
      const [cx, cz] = toWorld(tx, ty);
      const r = hash(tx, ty, 77);
      const border =
        tx === map.x0 || ty === map.y0 || tx === map.x0 + map.width - 1 || ty === map.y0 + map.height - 1;
      // What it stands on: a tree, a bush or a flower tile on the square's paving is a planter.
      const surface: Surface = surfaceAt(map, tx, ty);
      if (surface === "water") {
        water.push([cx, cz]);
        for (const [dx, dy, a] of [
          [0, -1, 0],
          [0, 1, 1],
          [-1, 0, 2],
          [1, 0, 3],
        ] as const) {
          const next = surfaceAt(map, tx + dx, ty + dy);
          if (next !== "water" && next !== "jetty") stones.push([cx + dx * 0.5, cz + dy * 0.5, a]);
        }
        continue;
      }
      const quarter = districtAt(tx, ty);
      if (quarter && QUARTERS[quarter.id] && QUARTERS_OWN.has(ch)) continue;
      switch (ch) {
        case "T": {
          if (surface === "plaza") {
            // One kind all along the square, so the row reads as planted: cherries, in blossom every spring.
            add(treePlanter(), cx, cz);
            tree("cherry", Math.floor(r * 1e6), 1, cx, cz, TREE_PLANTER_H);
            break;
          }
          if (surface === "street") {
            shade(cx, cz, 0.9);
            add(lime(Math.floor(r * 1e6)), cx, cz);
            break;
          }
          const kinds = border || inWoods(tx, ty) || isWild(map, tx, ty) ? WILD : SPECIES;
          tree(
            kinds[Math.floor(hash(tx, ty, 3) * kinds.length)]!,
            Math.floor(r * 1e6),
            (border ? 1.1 : 1) + hash(tx, ty, 4) * 0.3,
            // Where the shooter has its trunk: what you hide behind is what stops the bullet.
            cx + trunkAt(tx, ty)[0] - tx - 0.5,
            cz + trunkAt(tx, ty)[1] - ty - 0.5,
          );
          break;
        }
        case "^":
          shade(cx, cz, 0.82, 0.66);
          if (surface === "plaza" || surface === "street") add(hedge(0.96, 0.62, 0.5, hedgeGreen), cx, cz);
          else add(bush(Math.floor(r * 1e6), hedgeGreen), cx, cz, 0, 1.3);
          break;
        case ",":
          if (surface === "jetty") jetties.push([cx, cz, jettyRunsNorth(map, tx, ty)]);
          break;
        case "L":
          shade(cx, cz, 0.62);
          add(lanternPillar(), cx, cz);
          break;
        case STREET_LAMP: {
          if (inOldTown(tx, ty) || surface === "planks") {
            add(oldLamp(), cx, cz);
            break;
          }
          // Its arm reaches out over the lane it stands by.
          const [dx, dz] = SIDES.find(([a, b]) => map.at(tx + a, ty + b) === ",") ?? [0, 1];
          const lamp = streetLamp();
          stripLights(lamp);
          add(lamp, cx, cz, Math.atan2(dx, dz));
          break;
        }
        case BOULDER:
          shade(cx, cz, 0.86);
          add(boulder(Math.floor(r * 1e6)), cx, cz);
          break;
        case STONE_WALL: {
          const joins = {
            left: map.at(tx - 1, ty) === ch,
            right: map.at(tx + 1, ty) === ch,
            up: map.at(tx, ty - 1) === ch,
            down: map.at(tx, ty + 1) === ch,
          };
          const upright = joins.up || joins.down;
          shade(cx, cz, upright ? 0.4 : 0.8, upright ? 0.8 : 0.4);
          add(stoneWall(Math.floor(r * 1e6), joins), cx, cz);
          break;
        }
        case WOODPILE: {
          const alongZ = map.at(tx, ty - 1) === ch || map.at(tx, ty + 1) === ch;
          shade(cx, cz, 0.8);
          add(woodpile(Math.floor(r * 1e6), alongZ), cx, cz);
          break;
        }
        case CAMPFIRE:
          shade(cx, cz, 0.6);
          add(campfire(), cx, cz);
          break;
        case LOG_SEAT: {
          // Drawn up to the fire.
          const [fx, fy] = map.find(CAMPFIRE)[0] ?? [tx, ty + 1];
          const turn = Math.atan2(fx - tx, fy - ty);
          shade(cx, cz, 0.6);
          add(logSeat(turn), cx, cz);
          seats.push({ at: [cx, cz], y: BENCH_Y, turn });
          break;
        }
        case SHELTER:
          if (map.at(tx - 1, ty) === ch) break;
          shade(cx + 1, cz, 1.9, 0.9);
          add(shelter(), cx + 1, cz);
          break;
        case "B": {
          const turn = benchTurn(map, tx, ty, fountains.length ? [fountainTile[0], fountainTile[1]] : null);
          const across = Math.abs(Math.sin(turn)) > 0.5;
          // The square keeps its own.
          const isOld = surface === "planks" || (inOldTown(tx, ty) && surface !== "plaza");
          add(isOld ? townBench() : parkBench(), cx, cz, turn);
          shade(cx, cz, across ? 0.54 : 0.96, across ? 0.96 : 0.54);
          seats.push({ at: [cx + Math.sin(turn) * 0.05, cz + Math.cos(turn) * 0.05], y: BENCH_Y, turn });
          break;
        }
        case CAFE_CHAIR: {
          const [dx, dy] = SIDES.find(([a, b]) => map.at(tx + a, ty + b) === CAFE_TABLE) ?? [0, 1];
          seats.push({ at: [cx, cz], y: CHAIR_Y, turn: Math.atan2(dx, dy) });
          break;
        }
        case "N":
          add(boards.leaderboard, cx, cz + 0.2);
          shade(cx, cz + 0.2, 1, 0.45);
          break;
        case "★":
          add(boards.stars, cx, cz + 0.2);
          shade(cx, cz + 0.2, 0.81, 0.45);
          break;
        case "K":
          add(boards.chalkboard, cx, cz);
          break;
        case "o":
          shade(cx, cz, 0.96);
          add(coffeeStand(), cx, cz + 0.1);
          break;
        case WINDMILL:
          if (map.at(tx - 1, ty) !== ch && map.at(tx, ty - 1) !== ch) mills.push([tx, ty]);
          break;
        case "G":
          shade(cx, cz + 0.25, 1.26, 0.78);
          add(dungeonGate(), cx, cz + 0.25);
          doors.push({
            id: "dungeon",
            kind: "dungeon",
            label: "Raid dungeon",
            tile: [tx, ty],
            at: [cx, cz],
            front: "down",
          });
          break;
        case '"':
          // A bed in the paving is planted thick, in rows.
          if (surface === "bed") beds.push([cx, cz, tx * 31 + ty * 17]);
          else flowers.push([cx, cz, `${tx},${ty}`]);
          break;
      }
    }

  // The fountain, over its 2x2 tiles.
  if (fountains.length) {
    add(grandFountain(), fountainX, fountainZ, 0, 0.66);
    shade(fountainX, fountainZ, 1.7);
  }

  // The beds in the square's paving, in bloom from spring to autumn.
  for (const [x, z, seed] of beds) add(flowerBed(seed, season.dormant), x, z);

  // The jetty: a post at each corner of its boards, standing in the water (the full tiers build theirs).
  for (const [x, z, north] of island ? [] : jetties) {
    const posts = new Model();
    for (const side of [-0.47, 0.47]) {
      for (const along of [-0.42, 0.42]) {
        posts.cyl(0.055, 0.42, C.woodDark, north ? [side, -0.14, along] : [along, -0.14, side], 0.05, 7);
      }
    }
    add(posts, x, z);
  }

  // The windmills, each in the middle of its 2x2 tiles, turning with the weather's wind.
  const windmills = new Map<string, Windmill>();
  for (const [tx, ty] of mills) {
    windmills.set(`${tx},${ty}`, add(windmill(), wx(tx) + 1, wz(ty) + 1) as Windmill);
  }
  let weather: () => Weather = () => CALM;
  let windAt: number | null = null;
  if (windmills.size)
    ticks.push((t) => {
      const dt = windAt === null ? 0 : Math.min(0.5, Math.max(0, t - windAt));
      windAt = t;
      const w = weather();
      for (const mill of windmills.values()) mill.update(dt, w);
    });

  // Flower meadows: a few blossoms on every flower tile, one instanced mesh (the full tiers sow theirs).
  if (flowers.length && !island) {
    const colours = ["#e8584f", "#f5d14a", "#fbf7ef", "#c86bd8", "#ff8a5c", "#ff7ab6", "#8fb8ff"];
    const per = 6;
    const blossoms = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.055, 6, 5),
      toon("#ffffff"),
      flowers.length * per,
    );
    const tufts = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.08, 6, 5),
      toon(C.leaf),
      flowers.length * per,
    );
    const m4 = new THREE.Matrix4();
    flowers.forEach(([x, z], i) => {
      const rnd = seeded(i * 97 + 3);
      for (let k = 0; k < per; k++) {
        const fx = x + (rnd() - 0.5) * 0.85;
        const fz = z + (rnd() - 0.5) * 0.85;
        const n = i * per + k;
        // In winter the meadows rest: the blossoms go, a tile at a time, and the tufts stay.
        m4.makeTranslation(fx, 0.2, fz);
        if (hash(i, 0, 9) < season.dormant) m4.scale(new THREE.Vector3(0, 0, 0));
        blossoms.setMatrixAt(n, m4);
        blossoms.setColorAt(n, new THREE.Color(colours[Math.floor(rnd() * colours.length)]!));
        m4.makeScale(1, 0.7, 1).setPosition(fx, 0.08, fz);
        tufts.setMatrixAt(n, m4);
      }
    });
    blossoms.castShadow = tufts.castShadow = false;
    g.add(tufts, blossoms);
  }

  // Medium's ponds: shallow water with a sparkle that drifts, a rim of stones, lily pads. The full tiers dig them.
  if (water.length && !island) {
    const glint = canvasTexture(
      128,
      128,
      (c) => {
        const rnd = seeded(8);
        for (let i = 0; i < 48; i++) {
          const x = Math.floor(rnd() * 112);
          const y = Math.floor(rnd() * 124);
          const w = 3 + Math.floor(rnd() * 9);
          c.fillStyle = i % 4 ? "rgba(155,255,240,0.48)" : "rgba(255,255,252,0.9)";
          c.fillRect(x, y, w, 1.5);
          c.fillRect(x + w - 2, y + 1.5, 4, 1);
        }
      },
      true,
    );
    glint.wrapS = THREE.RepeatWrapping;
    glint.wrapT = THREE.RepeatWrapping;
    const mat = new THREE.MeshBasicMaterial({
      map: glint,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    });
    ticks.push((t) => glint.offset.set((t * 0.012) % 1, Math.sin(t * 0.55) * 0.014));
    const sheet = glass("#3db6cd", 0.28);
    for (const [x, z] of water) {
      const waterTile = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sheet);
      waterTile.rotation.x = -Math.PI / 2;
      waterTile.position.set(x, 0.03, z);
      g.add(waterTile);
    }
    // The sea the same, in one piece, and lower: the harbour's boards are laid over it.
    const seaDepth = depth - wz(BEACH_ENDS + 1);
    const seaPlane = (y: number) =>
      new THREE.PlaneGeometry(width, seaDepth)
        .rotateX(-Math.PI / 2)
        .translate(width / 2, y, depth - seaDepth / 2);
    if (sea) g.add(new THREE.Mesh(seaPlane(0.008), sheet));
    // The sparkle drifts, so the batching leaves it alone: one mesh for the whole pond rather than one per tile.
    // It sits in the middle of the pond (blended things sort by where they are), drawn after the water sheet as
    // the tiles were.
    const [cx, cz] = water.reduce(([a, b], [x, z]) => [a + x / water.length, b + z / water.length], [0, 0]);
    const glints = new THREE.Mesh(
      mergeGeometries([
        ...water.map(([x, z]) =>
          new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(x - cx, 0.035, z - cz),
        ),
        ...(sea ? [seaPlane(0.014).translate(-cx, 0, -cz)] : []),
      ])!,
      mat,
    );
    glints.position.set(cx, 0, cz);
    // A continuous reflection across the pond, with ripples parallel to the default screen horizon.
    const vertices = glints.geometry.getAttribute("position");
    const reflection = glints.geometry.getAttribute("uv");
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i);
      const z = vertices.getZ(i);
      reflection.setXY(i, (x - z) / 4.5, (x + z) / 4.5);
    }
    glints.renderOrder = 1;
    g.add(glints);
    // Ice, below freezing (`cold3d.ts`): a pale sheet over the water with glare and cracks. The sparkle is gone under it.
    const cracks = canvasTexture(96, 96, (c) => {
      const rnd = seeded(12);
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, 96, 96);
      c.fillStyle = "#f2f9fd";
      for (let i = 0; i < 6; i++) c.fillRect(0, Math.floor(rnd() * 96), 96, 2);
      c.strokeStyle = "#8fb8d6";
      c.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        let [x, y] = [rnd() * 96, rnd() * 96];
        c.beginPath();
        c.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (rnd() - 0.5) * 30;
          y += (rnd() - 0.5) * 30;
          c.lineTo(x, y);
        }
        c.stroke();
      }
    });
    cracks.wrapS = THREE.RepeatWrapping;
    cracks.wrapT = THREE.RepeatWrapping;
    const iceMat = glass("#a9d4ee", 0);
    iceMat.map = cracks;
    const sheetOfIce = mergeGeometries(
      water.map(([x, z]) =>
        new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(x - cx, 0.04, z - cz),
      ),
    )!;
    // Texture by where it is, not per tile, so the cracks run on across the pond.
    const at = sheetOfIce.attributes.position!;
    const uv = sheetOfIce.attributes.uv!;
    for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) + cx) / 3, (at.getZ(i) + cz) / 3);
    const ice = new THREE.Mesh(sheetOfIce, iceMat);
    ice.position.set(cx, 0, cz);
    ice.renderOrder = 2;
    ice.userData.nobatch = true;
    ice.visible = false;
    g.add(ice);
    ticks.push(() => {
      ice.visible = ICE.value > 0.01;
      iceMat.opacity = 0.85 * ICE.value;
      mat.opacity = 0.8 * (1 - ICE.value);
    });
    const rock = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.17, 8, 6),
      toon(C.stoneLight),
      stones.length * 2,
    );
    const m4 = new THREE.Matrix4();
    stones.forEach(([x, z, side], i) => {
      for (let k = 0; k < 2; k++) {
        const along = (k - 0.5) * 0.5 + (hash(i, k, 9) - 0.5) * 0.1;
        const horizontal = side < 2;
        m4.makeScale(horizontal ? 1.5 : 0.9, 0.55, horizontal ? 0.9 : 1.5).setPosition(
          horizontal ? x + along : x,
          0.06,
          horizontal ? z : z + along,
        );
        rock.setMatrixAt(i * 2 + k, m4);
        rock.setColorAt(i * 2 + k, new THREE.Color((i + k) % 3 ? C.stoneLight : C.stone));
      }
    });
    rock.castShadow = rock.receiveShadow = true;
    g.add(rock);
    for (let i = 0; i < Math.min(5, water.length); i++) {
      const [x, z] = water[Math.floor(hash(i, 1, 2) * water.length)]!;
      const pad = new Model();
      pad.cyl(0.18, 0.012, "#58b36a", [0, 0.045, 0], 0.18, 12);
      if (i % 2) pad.ball(0.05, "#ff9ac4", [0, 0.09, 0]);
      add(pad, x + (hash(i, 3, 3) - 0.5) * 0.5, z + (hash(i, 4, 4) - 0.5) * 0.5);
    }
  }

  // The forest in the margin round the town. Trees are sparser the nearer a tile is to the town.
  const rnd = seeded(21);
  for (let cy = 0; cy < wz(COAST) && !island; cy++) {
    for (let cx = 0; cx < width; cx++) {
      const ring = Math.min(cx, cy, width - 1 - cx, depth - 1 - cy);
      if (ring >= MARGIN) continue;
      if (rnd() < 0.5 + ring * 0.15) continue;
      const species = WILD[Math.floor(rnd() * WILD.length)]!;
      const seed = Math.floor(rnd() * 1e6);
      const size = 1 + rnd() * 0.4;
      const tx = cx + 0.5 + (rnd() - 0.5) * 0.6;
      const tz = cy + 0.5 + (rnd() - 0.5) * 0.6;
      tree(species, seed, size, tx, tz);
    }
  }

  // What is drawn by hand: the old town with the garage and the harbour, the signposts, and posts in the ways in.
  const old = oldTown3d();
  old.model.position.set(wx(0), 0, wz(0));
  g.add(old.model);
  seats.push(...old.seats.map((s) => ({ ...s, at: toWorld(...s.at) })));
  g.add(roadsAndSlabs([wx(0), wz(0)], !island));
  for (const s of SIGNS) add(signpost(s), ...toWorld(s.x, s.y));
  // Lille By has granite ones of its own.
  const posts = DISTRICTS.flatMap((d) => (d.id === "lille-by" ? [] : (d.posts ?? [])));
  for (const [x, y] of [...BOLLARDS, ...posts]) add(bollard(), wx(x), wz(y));
  for (const s of [...TOWNHOUSES, HALL, GARAGE_SITE, ...OLD_TOWN_THINGS])
    footprints.push([wx(s.x), wz(s.y), wx(s.x + s.w), wz(s.y + s.h)]);
  for (const [x0, y0, x1, y1] of HARBOUR)
    footprints.push([wx(x0) - 0.2, wz(y0) - 0.2, wx(x1 + 1) + 0.2, wz(y1 + 1) + 0.2]);
  for (const d of DISTRICTS) {
    const quarter = QUARTERS[d.id]?.({
      toWorld,
      look: season,
      shade: (x, z, r) => shade(x, z, r),
      footprint: (...f) => void footprints.push(f),
    });
    if (!quarter) continue;
    g.add(quarter.group);
    seats.push(...quarter.seats.map((s) => ({ ...s })));
    quarters.push(quarter);
  }

  // The Tavern, on tile I.
  const inn = map.find("I")[0];
  if (inn) {
    const [ix, iy] = inn;
    const [cx] = toWorld(ix, iy);
    add(tavernBuilding(), cx, wz(iy) + 0.4);
    footprints.push([cx - 3.5, wz(iy) - 2.95, cx + 3.5, wz(iy) + 0.5]);
    shade(cx, wz(iy) - 0.9, 4.8, 2.45);
    doors.push({
      id: "inn",
      kind: "inn",
      label: "The Tavern",
      tile: [ix, iy],
      at: toWorld(ix, iy),
      front: "down",
    });
  }

  // Company houses, on tile D.
  for (const [dx, dy] of map.find("D")) {
    const plot = plotAt(dx, dy);
    if (plot === null) continue;
    const c = byPlot.get(plot);
    const front = frontOf(dx, dy);
    const tier = c ? houseTier(c.topTokens30d ?? c.tokens30d, c.members) : 0;
    const model = companyHouse(tier, c?.name ?? "Vacant", c?.brand ?? null);
    const [cx, cz] = toWorld(dx, dy);
    // Its front wall stands a quarter of a tile in on its door's own row, or column.
    const foot = houseFootprint(tier);
    const [deep, wide] = [foot.d + 0.05, foot.w / 2];
    if (front === "down") {
      const wall = wz(dy) + 0.25;
      add(model, cx, wall);
      footprints.push([cx - wide, wall - deep, cx + wide, wall + foot.front]);
      shade(cx, wz(dy) - 1, tier >= 4 ? 4.75 : 3.6, 2.4);
    } else {
      const wall = wx(dx) + 0.25;
      add(model, wall, cz, Math.PI / 2);
      footprints.push([wall - deep, cz - wide, wall + foot.front, cz + wide]);
      shade(wx(dx) - 1, cz, 2.4, tier >= 4 ? 4.75 : 3.6);
    }
    houses.set(plot, model);
    doors.push({
      id: `hq:${plot}`,
      kind: "hq",
      label: c ? `${c.name} (${houseTierName(tier)})` : "Vacant lot",
      plot,
      companyId: c?.id,
      tile: [dx, dy],
      at: toWorld(dx, dy),
      front,
    });
    // The morning paper's spot, on the grass beside the step.
    const paper = paperRoll();
    paper.visible = false;
    paper.userData.door = [dx, dy];
    add(paper, ...toWorld(...paperSpot([dx, dy])), 0.5);
    papers.push(paper);
  }

  // The shops, on tiles ƒ ç ß π.
  for (const slot of shopSlots) {
    const [dx, dy] = slot.door;
    const [cx] = toWorld(dx, dy);
    add(SHOP_SPECS[slot.id].exterior(), cx, wz(dy) + 0.95);
    footprints.push([cx - 2.55, wz(dy) - 3.1, cx + 2.55, wz(dy) + 1.2]);
    doors.push({
      id: `shop:${slot.id}`,
      kind: "shop",
      label: SHOP_SPECS[slot.id].name,
      shop: slot.id,
      tile: [dx, dy],
      at: toWorld(dx, dy),
      front: "down",
    });
  }

  // The Julemarked's gate, on tiles Ǻ and Ȣ. Its middle opening tile is the door,
  // and the gate stands behind it.
  const gateDoors = map.find(JULE_GATE_DOOR);
  const gateDoor = gateDoors[1] ?? gateDoors[0];
  if (gateDoor) {
    const [gx, gy] = gateDoor;
    const [cx] = toWorld(gx, gy);
    add(julemarkedGate3d(), cx, wz(gy) + 1);
    doors.push({
      id: "julemarked",
      kind: "julemarked",
      label: "Julemarked",
      tile: [gx, gy],
      at: toWorld(gx, gy),
      front: "down",
    });
  }

  // Street life: the cart, the snail, the goal flag and the paperboy, all on the clock.
  const cart = polseCart();
  add(cart, wx(CART[0]![0]) + 1, wz(CART[0]![1]) + 0.5);
  const snail = buildSnail();
  g.add(snail);
  const flag = goalFlag();
  add(flag, wx(SNAIL.to) + 0.5, wz(SNAIL.y) + 0.5);
  const bike = paperBike();
  bike.visible = false;
  g.add(bike);
  let clock = aarhusMinutes;
  const round = paperRound(map, [...map.find("D"), ...map.find("I")]);
  let lastOpen: boolean | null = null;
  ticks.push((t) => {
    const minutes = clock();
    const open = minutes >= 11 * 60 && minutes < 14 * 60;
    if (open !== lastOpen) {
      lastOpen = open;
      cart.setOpen(open);
    }
    // The snail: 07:00 to 17:00 along its row.
    const p = Math.min(1, Math.max(0, (minutes - SNAIL.leaves) / (SNAIL.arrives - SNAIL.leaves)));
    snail.position.set(wx(SNAIL.from + (SNAIL.to - SNAIL.from) * p) + 0.5, 0, wz(SNAIL.y) + 0.5);
    snail.inch(t);
    // The paperboy, turned the way he rides.
    const boy = minutes >= PAPER.at ? paperboyAt(round, minutes) : null;
    bike.visible = !!boy;
    if (boy) {
      const [bx, bz] = toWorld(boy.x, boy.y);
      const [ox, oz] = [bx - bike.position.x, bz - bike.position.z];
      if (Math.abs(ox) + Math.abs(oz) > 1e-4) bike.rotation.y = -Math.atan2(oz, ox);
      bike.position.set(bx, 0, bz);
      bike.pedal(t);
    }
    for (const paper of papers) {
      const at = deliveredAt(round, paper.userData.door as [number, number]);
      paper.visible = at !== null && minutes >= at;
    }
  });

  if (island && land) {
    // Woods out by the coast: clumps, thinning towards the beach, with bushes at their hems.
    const wood = seeded(21);
    const taken: [number, number][] = [];
    // As many tries as the ring round the land is long. Not in the south: that is beach.
    const south = wz(COAST);
    for (let i = 0; i < (width + south) * 4; i++) {
      const [x, z] = [wood() * (width + 12) - 6, wood() * (south + 6) - 6];
      const [species, size, roll] = [wood(), wood(), wood()];
      const out = Math.max(MARGIN - x, x - (width - MARGIN), MARGIN - z);
      const s = island.shore(x, z);
      if (out < 0.35 || s < TURF_ENDS + 0.5 || z > south - 0.8) continue;
      const thick = drift(x * 0.17, z * 0.17, 9) + 0.18 - out * 0.05;
      if (thick < 0) continue;
      const low = thick < 0.16 || s < TURF_ENDS + 1.1;
      const room = low ? 0.75 : 1.25;
      if (taken.some(([a, b]) => Math.hypot(a - x, b - z) < room)) continue;
      taken.push([x, z]);
      if (low) {
        const b = plant(roll < 0.35 ? "bloom" : "bush", Math.floor(roll * 1e6), 1.1 + size * 0.7);
        b.position.set(x, island.height(x, z), z);
        g.add(b);
        shade(x, z, 0.5);
      } else {
        tree(WILD[Math.floor(species * WILD.length)]!, Math.floor(roll * 1e6), 0.95 + size * 0.45, x, z);
      }
    }
    // Everything marked to grow, wherever it was put down (gardens and planters too), then the grass round it all.
    const plants = growPlants(g, season);
    g.add(plants.group, sow(island, season, land.pathAt, land.shadeAt, footprints));
    const built = takenBy(footprints);
    const shoreline = coast(island, built);
    g.add(pondside(island, jetties, season.dormant, built), shoreline.still, shoreline.afloat);
  }

  // Where people walk: round the square.
  const ring: [number, number][] = [
    toWorld(PLAZA.left, PLAZA.top),
    toWorld(PLAZA.right, PLAZA.top),
    toWorld(PLAZA.right, PLAZA.bottom),
    toWorld(PLAZA.left, PLAZA.bottom),
  ];
  const spots: TownSpots = {
    routes: [{ points: ring, loop: true }],
    seats,
    start: toWorld(...TOWN_SPAWN),
  };

  return {
    group: g,
    size: [width, depth],
    map,
    doors,
    doorOf: (plot) => doors.find((d) => d.plot === plot),
    toWorld,
    toTile,
    spots,
    boards,
    houses,
    setClock: (f) => {
      clock = f;
      old.setClock(f);
    },
    canopies,
    life: island && {
      meadows: [...flowers, ...beds].map(([x, z]) => [x, z] as const),
      // The square's own.
      pond: water.filter(([x, z]) => !isPond(...toTile(x, z))),
      chimneys: smokeSpots(g),
      size: [width, depth],
    },
    island,
    water: island
      ? {
          level: WATER_LEVEL,
          ponds: island.ponds.map((p) => p.box),
          ice: 0,
          rain: 0,
          wet: 0,
          fall: new THREE.Vector3(0, -1, 0),
          streaks: 0,
        }
      : null,
    setWeather: (f) => {
      weather = f;
    },
    windmills,
    quarters: [...quarters, old],
    dispose: () => {
      for (const q of quarters) q.dispose();
    },
  };
}

/** The chimney tops marked in the town, in world units. */
function smokeSpots(root: THREE.Object3D): [number, number, number][] {
  const out: [number, number, number][] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o.userData.smoke) out.push(o.getWorldPosition(new THREE.Vector3()).toArray());
  });
  return out;
}
