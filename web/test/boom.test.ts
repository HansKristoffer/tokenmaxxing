import { describe, expect, test } from "bun:test";
import { type Solid, Solids, townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import { GameMap, townMap } from "@tokenmaxxing/core/maps.ts";
import * as THREE from "three";
import {
  ChaseCamera,
  type ChaseTarget,
  type Obstructed,
  obstructedBy,
  roomObstructed,
} from "../src/render3d/engine/chase.ts";

/** The follow view on foot in town, as `render3d/index.ts` asks for it. */
const ON_FOOT = {
  eye: 1.2,
  distance: 3,
  rise: 0.75,
  lead: 1,
  side: 0.45,
  close: 2.4,
  followMs: 35,
  wide: 0,
  speed: 0,
};
/** Its full length, and the near plane's corners: anything nearer the lens than this is cut open. */
const FULL = Math.hypot(ON_FOOT.distance, ON_FOOT.rise);
const NEAR_CORNERS = 0.14;
const FRAME = 1000 / 60;
const FACING_X = 0;

const box = (x0: number, z0: number, x1: number, z1: number, y1: number, y0 = 0): Solid => ({
  ...{ x0, z0, x1, z1, y0, y1 },
  stuff: "plaster",
});
const post = (x: number, z: number, r: number): Solid => ({ ...box(x - r, z - r, x + r, z + r, 2.3), r });
const among = (...solids: Solid[]): Obstructed =>
  obstructedBy(new Solids(solids, { x0: -30, z0: -30, x1: 30, z1: 30 }), [0, 0]);

interface Shot {
  /** Of the camera from the figure's head, and how far it went since the last frame, over what the figure did. */
  far: number;
  jolt: number;
  at: THREE.Vector3;
  /** How far the picture is off the heading, and how steeply it looks down; radians. */
  off: number;
  down: number;
  hit: boolean;
}

/** Follows a figure along `path` (x, z and the heading, by frame) and says what each frame was like. */
function film(
  obstructed: Obstructed,
  frames: number,
  path: (i: number) => [x: number, z: number, yaw: number],
  target: Partial<ChaseTarget> = {},
  ms = FRAME,
): Shot[] {
  const c = new ChaseCamera();
  const shots: Shot[] = [];
  const last = new THREE.Vector3();
  const look = new THREE.Vector3();
  for (let i = 0; i < frames; i++) {
    const [x, z, yaw] = path(i);
    if (i > 0) c.orbitBy((yaw - c.yaw) / 0.006, 0);
    // The first frame starts to one side of what is behind; `close` left out, it starts right behind.
    const { close, ...first } = ON_FOOT;
    c.update(ms, { ...(i > 0 ? { ...first, close } : first), ...target, x, z, a: yaw }, obstructed, false);
    const at = c.camera.position.clone();
    const from = at.clone().sub(new THREE.Vector3(x, 0, z));
    c.camera.getWorldDirection(look);
    const off = Math.atan2(look.z, look.x) - yaw;
    shots.push({
      far: Math.hypot(from.x, from.y - 1.2, from.z),
      jolt: i > 0 ? from.distanceTo(last) : 0,
      at,
      off: Math.abs(Math.atan2(Math.sin(off), Math.cos(off))),
      down: Math.asin(-look.y),
      hit: obstructed(at.x, at.y, at.z, NEAR_CORNERS),
    });
    last.copy(from);
  }
  return shots;
}
const most = (shots: Shot[], of: (s: Shot) => number) => Math.max(...shots.map(of));
const least = (shots: Shot[], of: (s: Shot) => number) => Math.min(...shots.map(of));
const turning = (x: number, z: number) => (i: number) =>
  [x, z, (i / 360) * Math.PI * 2] as [number, number, number];

describe("the follow camera by a house", () => {
  const town = obstructedBy(townSolids(townMap([]), []), [0, 0]);

  test.each([
    ["the lane", 28.5, 5.5],
    ["the town hall", 24.5, -7.5],
    ["a shop", 25.5, 7.5],
    ["the terrace", 32.5, -8.5],
    ["a cottage", 14.5, -8.5],
  ])("looking all the way round beside %s, it neither jumps nor cuts a wall open", (_, x, z) => {
    const shots = film(town, 360, turning(x, z));
    expect(most(shots, (s) => s.jolt)).toBeLessThan(0.45);
    expect(shots.filter((s) => s.hit)).toHaveLength(0);
  });

  test("as the view turns past the pillory, a corner brushing the arm doesn't pull it all the way in", () => {
    const shots = film(town, 360, (i) => [22.5, -6.5, (i * Math.PI) / 90]);
    expect(most(shots.slice(180), (s) => s.jolt)).toBeLessThan(0.5);
    expect(shots.some((s) => s.hit)).toBe(false);
  });

  test.each([
    [36.5, 6.5],
    [37.5, 7.5],
    [37.5, 8.5],
    [37.5, 9.5],
    [37.5, 12.5],
    [30.5, 10.5],
    [29.5, 14.5],
    [8.5, 7.5],
    [8.5, 9.5],
  ])("turning past a gate, roof or post at (%s, %s) keeps the lens clear without a jump", (x, z) => {
    for (const fps of [24, 60, 120]) {
      const lap = fps * 3;
      for (const direction of [-1, 1]) {
        // Start measuring once the arm is already in motion, including the turn through the starting heading.
        const path = (i: number): [number, number, number] => [x, z, direction * (i / lap) * 2 * Math.PI];
        const shots = film(town, lap * 2, path, {}, 1000 / fps).slice(lap);
        expect(most(shots, (s) => s.jolt)).toBeLessThan(0.6);
        expect(shots.some((s) => s.hit)).toBe(false);
      }
    }
  });

  test("turning one's back to the cottage leaves room to see the figure past the eaves", () => {
    const c = new ChaseCamera();
    const at = { ...ON_FOOT, x: 14.5, z: -8.5, a: 0 };
    c.update(FRAME, at, town, false);
    c.orbitBy((Math.PI / 2 - c.yaw) / 0.006, 0);
    for (let i = 0; i < 120; i++) c.update(FRAME, at, town, false);
    const head = new THREE.Vector3(at.x, at.eye, at.z);
    expect(c.camera.position.distanceTo(head)).toBeGreaterThan(2);
    expect(Math.abs(head.project(c.camera).y)).toBeLessThan(0.5);
  });

  test("along a front with gaps between the houses, it keeps its tilt and doesn't go in and out", () => {
    // Houses down the right of a figure that walks close by them, looking a little toward them.
    const houses = [0, 5, 10, 15].map((x) => box(x, 1, x + 3.5, 4, 2.3));
    const shots = film(among(...houses), 240, (i) => [i * 0.075, 0.7, -0.06]);
    expect(most(shots, (s) => s.jolt)).toBeLessThan(0.15);
    expect(least(shots, (s) => s.far)).toBeGreaterThan(2);
    expect(most(shots, (s) => s.down) - least(shots, (s) => s.down)).toBeLessThan(0.1);
  });

  test("a wall that brushes the shoulder moves the camera aside, not into the figure's head", () => {
    const wall = among(box(-20, 0.25, 20, 1, 3));
    const shots = film(wall, 90, () => [0, 0, FACING_X]);
    const { far, at, hit } = shots.at(-1)!;
    expect(far).toBeGreaterThan(FULL * 0.95);
    expect(at.z).toBeLessThan(0.1);
    expect(hit).toBe(false);
  });

  test("a wall over the edge of a walkable tile leaves even a fully retracted lens outside", () => {
    const wall = obstructedBy(
      new Solids([box(-4, -4, 0.05, 4, 6)], { x0: -5, z0: -5, x1: 5, z1: 5 }),
      [7, -3],
    );
    const shots = film(wall, 120, (i) => [7, -4 + i / 60, FACING_X]);
    expect(least(shots, (s) => s.at.x)).toBeGreaterThan(7.05 + NEAR_CORNERS);
    expect(most(shots, (s) => s.off)).toBeLessThan(0.01);
  });

  test("clearing a stall's counter still leaves room for its overhanging canopy", () => {
    const stall = among(box(-11, -11.07, -8, -10.93, 1.06), box(-11, -11.24, -8, -9.76, 1.4, 1.2));
    const shots = film(stall, 60, () => [-9, -11.25, -Math.PI / 2]);
    expect(shots.some((s) => s.hit)).toBe(false);
  });

  test("with a low house at one's back it rises to look over it, and comes down again once there is room", () => {
    const house = among(box(-6, -4, -0.6, 4, 1.4));
    const shots = film(house, 400, (i) => [Math.max(0, i - 200) * 0.05, 0, FACING_X]);
    const [open, risen, gone] = [
      film(
        () => false,
        2,
        () => [0, 0, 0],
      ).at(-1)!,
      shots[199]!,
      shots.at(-1)!,
    ];
    expect(risen.far).toBeGreaterThan(2);
    expect(risen.down).toBeGreaterThan(open.down + 0.2);
    expect(gone.down).toBeCloseTo(open.down, 1);
    expect(shots.some((s) => s.hit)).toBe(false);
  });

  test("a lamp or a trunk that passes between the two is let pass", () => {
    const lamp = among(post(0, 0, 0.08), post(6, 0, 0.17));
    // Sideways by them, with each a little behind the figure.
    const shots = film(lamp, 160, (i) => [-2 + i * 0.075, 1.2, Math.PI / 2]);
    expect(least(shots, (s) => s.far)).toBeGreaterThan(FULL * 0.9);
    expect(most(shots, (s) => s.jolt)).toBeLessThan(0.1);
  });

  test("nothing slim is left right before the lens", () => {
    const [x, y, z] = film(
      () => false,
      60,
      () => [0, 0, FACING_X],
    )
      .at(-1)!
      .at.toArray();
    // Just this side of where the lens would stand.
    const trunk = post(x * 0.93, z * 0.93, 0.17);
    const { at } = film(among(trunk), 120, () => [0, 0, FACING_X]).at(-1)!;
    const beyond = at.x < trunk.x0 && Math.abs(at.z - z * 0.93) < 0.17;
    expect(y).toBeGreaterThan(0);
    expect(beyond).toBe(false);
  });
});

describe("the follow camera with little room", () => {
  test("through a low passage it goes flat instead of into the head, in and out without a jump", () => {
    // Rooms over a way through, as at Munkeporten: walls to either side, a ceiling lower than the camera.
    const passage = among(box(5, -3, 9, -1, 4), box(5, 1, 9, 3, 4), box(5, -1, 9, 1, 4, 1.5));
    const shots = film(passage, 300, (i) => [i * 0.05, 0, FACING_X]);
    expect(Math.abs(shots[160]!.at.z)).toBeLessThan(0.1);
    expect(least(shots, (s) => s.far)).toBeGreaterThan(1.6);
    expect(most(shots, (s) => s.jolt)).toBeLessThan(0.4);
    expect(shots.some((s) => s.hit)).toBe(false);
  });

  test("right up against a wall it still looks where it is pointed, and level", () => {
    const behind = among(box(-3, -9, -0.25, 9, 4));
    for (const s of film(behind, 120, () => [0, 0, FACING_X])) {
      expect(s.off).toBeLessThan(0.01);
      expect(s.at.x).toBeLessThan(0.05);
      expect(s.down).toBeGreaterThan(-0.35);
    }
  });

  test("let out again halfway in, it never swings past the figure", () => {
    // In at a run, and the wall gone at every stage of it.
    for (let open = 2; open < 30; open++) {
      let shut = true;
      const wall = among(box(-9, -9, -0.5, 9, 9));
      let i = 0;
      const shots = film(
        (x, y, z, r, big) => shut && i >= 5 && wall(x, y, z, r, big),
        80,
        (frame) => {
          i = frame;
          shut = frame < 5 + open;
          return [0, 0, FACING_X];
        },
      );
      expect(most(shots, (s) => s.at.x)).toBeLessThan(0.01);
      expect(most(shots, (s) => s.off)).toBeLessThan(0.01);
      expect(shots.at(-1)!.far).toBeGreaterThan(2);
    }
  });

  test("a slow machine's long frames put it in no wall either", () => {
    const corner = among(box(1, -4, 4, -0.6, 3), box(-4, 1, -1, 4, 3));
    for (const ms of [33, 100]) {
      const step = (i: number) => (i * ms) / 1000;
      const shots = film(corner, 60, (i) => [step(i) * 1.5 - 2, 0, step(i)], {}, ms);
      expect(shots.some((s) => s.hit)).toBe(false);
    }
  });

  test("a repeated frame time doesn't poison the next turn", () => {
    const c = new ChaseCamera();
    const at = { ...ON_FOOT, x: 0, z: 0, a: 0 };
    const open: Obstructed = (x, y, z) => {
      if (!Number.isFinite(x + y + z)) throw new Error("Non-finite collision probe");
      return false;
    };
    c.update(FRAME, at, open, false);
    c.update(0, at, open, false);
    c.orbitBy(50, 0);
    c.update(FRAME, at, open, false);
    expect(c.camera.position.toArray().every(Number.isFinite)).toBe(true);
  });
});

test("indoors it goes no lower than it may, and through no wall that stands in the room", () => {
  const plan = ["WWWWWWW", "W_____W", "W__W__W", "W__W__W", "W_____W", "WWWxWWW"];
  const room = new GameMap("inn", "Test", plan, 0, 0);
  const obstructed = roomObstructed(room, (x, z) => [Math.floor(x), Math.floor(z)]);
  const indoors = { eye: 1.25, distance: 2.5, rise: 1.3, lead: 0.6, side: 0.3, close: 1.5, lowest: 0.3 };
  for (const [x, z] of [
    [2.5, 2.5],
    [4.5, 3.5],
  ] as const) {
    const shots = film(obstructed, 360, turning(x, z), indoors);
    expect(shots.some((s) => s.hit)).toBe(false);
    for (const s of shots) if (s.far > 0.5) expect((s.at.y - 1.15) / s.far).toBeGreaterThan(Math.sin(0.29));
  }
});

test("a car's camera stays in the middle behind it, and pulls in for a house without jumping", () => {
  const car = { id: 1, eye: 1.2, distance: 5.2, rise: 1.4, lead: 1.4, side: undefined, close: undefined };
  const wall = film(among(box(-20, 1, 20, 3, 3)), 60, () => [0, 0, FACING_X], car).at(-1)!;
  expect(wall.at.z).toBeCloseTo(0, 5);
  const corner = film(among(box(-9, 1.2, -2, 6, 3)), 120, (i) => [0, 0, -i * 0.012], car);
  expect(corner.some((s) => s.hit)).toBe(false);
  expect(most(corner, (s) => s.jolt)).toBeLessThan(0.9);
});
