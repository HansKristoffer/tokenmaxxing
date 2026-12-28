/**
 * Town Limits: the race course that grows with the town. The roads are where they were drawn, but a company that comes
 * to town builds further out than the last, and this one goes round all of them: along the coast road, and then by the
 * outermost streets on every side of town, over the grass where there is no road.
 *
 * Worked out from the town as it stands, walls, trees and all: the quickest way round for a car, where ground is dearer
 * the further in from the edge of town it lies. The ring road goes round too, so there always is one. The server works it
 * out when it is asked (`actors/world.ts`), and a race keeps the way it was called on however the town grows meanwhile.
 */
import type { DriveGround } from "./drive.ts";
import { COAST, ROAD_WIDTH, ROADS } from "./old-town.ts";
import { gatesAlong, Ways } from "./race-ways.ts";
import type { Route, Spot } from "./races.ts";
import type { Lot } from "./town-plan.ts";

const boxes = ROADS.map((r) => r.box);
/** The ring of roads from outside, its last tiles in it. */
const [WEST, NORTH, EAST, SOUTH] = [
  Math.min(...boxes.map((b) => b[0])),
  Math.min(...boxes.map((b) => b[1])),
  Math.max(...boxes.map((b) => b[2])),
  Math.max(...boxes.map((b) => b[3])),
];
const MIDDLE = { x: (WEST + EAST + 1) / 2, y: (NORTH + SOUTH + 1) / 2 };
/** The middle of the coast road, and where on it the course starts and ends, going west. */
const SHORE = SOUTH + 1 - ROAD_WIDTH / 2;
const START = 28;

/** So many tiles in from the edge of town a tile is twice as dear, twice as far in five times: nobody cuts across. */
const INWARD = 3.2;
/** About how far it is from gate to gate, and how far either way of that a better place is looked for. */
const GATE_EVERY = 20;
const GATE_SHIFT = 6;
/** Tiles off the road that make it a course of its own. */
const OFF_ROAD = 15;

/** How far out the ring road is, going from the middle of town at `a`. */
function ringAt(a: number): number {
  const wide = (EAST + 1 - WEST) / 2 / Math.abs(Math.cos(a) || 1e-9);
  const high = (SOUTH + 1 - NORTH) / 2 / Math.abs(Math.sin(a) || 1e-9);
  return Math.min(wide, high);
}

/** How many ways out from the middle of town its edge is known. */
const BEARINGS = 180;
const bearing = (a: number): number => Math.round(((a / (2 * Math.PI) + 1) % 1) * BEARINGS) % BEARINGS;

/** How far out the town goes at each bearing: past its last house there, and a little less so beside that. */
function edgeOf(houses: readonly Lot[]): number[] {
  const far = houses.map(({ x, y, w, h }) => {
    const [dx, dy] = [x + w / 2 - MIDDLE.x, y + h / 2 - MIDDLE.y];
    return { a: Math.atan2(dy, dx), d: Math.hypot(dx, dy) };
  });
  return Array.from({ length: BEARINGS }, (_, i) => {
    const a = (i / BEARINGS) * 2 * Math.PI;
    return Math.max(ringAt(a), ...far.map((f) => f.d * Math.cos(a - f.a)));
  });
}

/** On the ring of roads or outside it, and dry. */
const isRound = (x: number, y: number): boolean => {
  const isInside =
    x > WEST + ROAD_WIDTH &&
    x < EAST + 1 - ROAD_WIDTH &&
    y > NORTH + ROAD_WIDTH &&
    y < SOUTH + 1 - ROAD_WIDTH;
  return !isInside && y <= COAST - 0.5;
};
/** The coast road between its two corners: not the way round. */
const isShore = (x: number, y: number): boolean =>
  y > SOUTH + 1 - ROAD_WIDTH && x > WEST + ROAD_WIDTH && x < EAST + 1 - ROAD_WIDTH;

/**
 * The course round the town with these houses in it, or null while the town keeps within its roads: then it would be
 * the roads and nothing else.
 */
export function townLimits(ground: DriveGround, houses: readonly Lot[]): Route | null {
  const edge = edgeOf(houses);
  const ways = new Ways(ground, {
    goes: isRound,
    dearer(x, y) {
      const [dx, dy] = [x - MIDDLE.x, y - MIDDLE.y];
      const inward = Math.max(0, edge[bearing(Math.atan2(dy, dx))]! - Math.hypot(dx, dy));
      return 1 + (inward / INWARD) ** 2;
    },
  });
  const lane = ROAD_WIDTH / 2;
  const way = ways.way(ways.spot(WEST + lane, SHORE), ways.spot(EAST + 1 - lane, SHORE), { shuns: isShore });
  if (!way || ways.offRoad(way) < OFF_ROAD) return null;
  const line: Spot[] = [[START, SHORE], ...ways.corners(way), [START, SHORE]];
  return {
    line: line.flatMap(([x, y]) => [x * 4, y * 4]),
    gates: gatesAlong(line, ways, GATE_EVERY, GATE_SHIFT),
  };
}
