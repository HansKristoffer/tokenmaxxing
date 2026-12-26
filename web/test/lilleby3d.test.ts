/** Lille By in 3D (`render3d/town/lilleby3d.ts`), without a GPU: that it stands, what it costs, and that every use shows. */
import { afterAll, beforeEach, expect, setDefaultTimeout, setSystemTime, test } from "bun:test";
import { LILLE_BY } from "@tokenmaxxing/core/districts/lille-by.ts";
import { pinnedDay, seasonLook } from "@tokenmaxxing/core/seasons.ts";
import { copenhagenToMs, flagTimes } from "@tokenmaxxing/core/sky.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
setDefaultTimeout(60_000);

const { setGeometryDetail } = await import("../src/render3d/kit/kit.ts");
const { lilleBy3d, lilleByInParts } = await import("../src/render3d/town/lilleby3d.ts");
const { applyThing, loadThings } = await import("../src/game/things.ts");
const { dannebrogNow, GNOME_AWAY, GNOME_SPOTS, usedNow } = await import("../src/game/lilleby.ts");
const { world } = await import("../src/game/world.ts");

const SOMEBODY = 7;
/** The clock the uses go by, moved by hand. */
const realNow = performance.now.bind(performance);
let ahead = 0;
performance.now = () => realNow() + ahead * 1000;
const at = (secs: number) => {
  ahead = secs;
};
afterAll(() => {
  performance.now = realNow;
});

/** Triangles, everything in sight: the hedges' and trees' leaves are the town's (`foliage3d.ts`). */
const WEIGHT = { high: 28_000, medium: 10_500 };

function build(detail: 0 | 1, day = "summer") {
  setGeometryDetail(detail);
  const bare: number[][] = [];
  const quarter = lilleBy3d({
    toWorld: (x, y) => [x + 0.5, y + 0.5],
    look: seasonLook(pinnedDay(day)!),
    shade: () => {},
    footprint: (...f) => void bare.push(f),
  });
  const frame = (t: number) =>
    quarter.update!({ now: t * 1000, t, dt: 0.05, me: null, calm: false, density: 1 } as never);
  return { ...quarter, bare, frame };
}
function triangles(root: THREE.Object3D): number {
  let n = 0;
  root.traverseVisible((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    n += ((g.index?.count ?? g.getAttribute("position").count) / 3) * (mesh.isInstancedMesh ? mesh.count : 1);
  });
  return n;
}
/** Everything in it is somewhere, and has a size. */
function isSound(root: THREE.Object3D): boolean {
  let isFine = true;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.matrixWorld.elements.every(Number.isFinite)) isFine = false;
  });
  return isFine;
}
const use = (name: string, way: number) =>
  applyThing({ thing: `${LILLE_BY.id}.${name}`, way, userId: SOMEBODY });

beforeEach(() => {
  loadThings({});
  world.selfId = 1;
});

test("it stays inside its weight on the full tiers and on Medium, in every season", () => {
  for (const day of ["summer", "autumn", "winter", "spring"]) {
    const [high, medium] = [build(1, day), build(0, day)];
    for (const q of [high, medium]) q.frame(1);
    expect(triangles(high.group), day).toBeLessThan(WEIGHT.high);
    expect(triangles(medium.group), day).toBeLessThan(WEIGHT.medium);
  }
});

test("built a part at a time, in any order, it is the same village; and it may be shown before it is whole", () => {
  setGeometryDetail(1);
  const { quarter, parts } = lilleByInParts({
    toWorld: (x, y) => [x + 0.5, y + 0.5],
    look: seasonLook(pinnedDay("summer")!),
    shade: () => {},
    footprint: () => {},
  });
  const f = { now: 0, t: 0, dt: 0.05, me: null, calm: false, density: 1 } as never;
  quarter.update!(f);
  for (const part of parts.toReversed()) {
    part();
    quarter.update!(f);
  }
  const whole = build(1);
  whole.frame(0);
  expect(triangles(quarter.group)).toBe(triangles(whole.group));
});

test("a seat for each seat on the map, and all of it on its own ground", () => {
  const { seats, group, bare } = build(1);
  const benches = LILLE_BY.things.filter((t) => t.is === "seat");
  expect(seats).toHaveLength(benches.reduce((n, t) => n + t.w * t.h, 0));
  for (const s of seats)
    expect(
      benches.some((t) => s.at[0] > t.x && s.at[0] < t.x + t.w && s.at[1] > t.y && s.at[1] < t.y + t.h),
    ).toBe(true);
  const [x0, y0, x1, y1] = LILLE_BY.box;
  for (const c of group.children) {
    if ((c as THREE.InstancedMesh).isInstancedMesh) continue;
    const { min, max, isEmpty } = new THREE.Box3().setFromObject(c);
    if (isEmpty.call({ min, max })) continue;
    const held = min.x > x0 - 1.5 && min.z > y0 - 1.5 && max.x < x1 + 2.5 && max.z < y1 + 2.5;
    expect(held, `${c.name} ${min.toArray()} ${max.toArray()}`).toBe(true);
  }
  for (const [bx0, by0, bx1, by1] of bare as [number, number, number, number][])
    expect(bx0 >= x0 && by0 >= y0 && bx1 <= x1 + 1 && by1 <= y1 + 1).toBe(true);
});

test("every use in every way runs from its first moment to long after", () => {
  for (const detail of [0, 1] as const) {
    const quarter = build(detail);
    for (const t of LILLE_BY.things)
      for (let way = 0; way < (t.use?.ways ?? 0); way++) {
        const name = t.id.slice(LILLE_BY.id.length + 1);
        use(name, way);
        expect(usedNow(name)!.way).toBe(way);
        for (const secs of [0, 0.3, 0.8, 1.5, 4, 9, 20, 200]) {
          at(secs);
          quarter.frame(secs);
          if (!isSound(quarter.group)) throw new Error(`${t.id} ${way} at ${secs}s`);
        }
        at(0);
      }
  }
});

test("what stays is as it was left for whoever comes later, without the show", () => {
  use("flag", 0);
  loadThings({ "lille-by.flag": { way: 1, at: 5 } });
  expect(usedNow("flag")).toEqual({ way: 1, secs: Number.POSITIVE_INFINITY });
  // The server began afresh: up again.
  loadThings({});
  expect(usedNow("flag")!.way).toBe(0);
});

test("Dannebrog is down from sunset until eight or sunrise, whatever anybody left, and as it was left by day", () => {
  const clock = (text: string) => setSystemTime(copenhagenToMs(text)!);
  try {
    use("flag", 0);
    clock("2026-06-21T12:00");
    expect(dannebrogNow().isUp).toBe(true);
    clock("2026-06-21T23:30");
    expect(dannebrogNow().isUp).toBe(false);
    // Light since half past four, but one does not hoist it before eight.
    clock("2026-06-22T07:55");
    expect(dannebrogNow().isUp).toBe(false);
    clock("2026-06-22T08:05");
    expect(dannebrogNow().isUp).toBe(true);
    clock("2026-12-23T08:30");
    expect(dannebrogNow().isUp).toBe(false);
    // It comes down as the sun does, for whoever stands and looks.
    setSystemTime(flagTimes(copenhagenToMs("2026-12-23T12:00")!).down + 61_000);
    expect(dannebrogNow()).toMatchObject({ isUp: false, secs: expect.closeTo(61, 0) });
    use("flag", 1);
    clock("2026-06-23T12:00");
    expect(dannebrogNow().isUp).toBe(false);
  } finally {
    setSystemTime();
  }
});

test("the gnome has a place to turn up for each of its ways, and does not stay", () => {
  const gnome = LILLE_BY.things.find((t) => t.id === "lille-by.gnome")!;
  expect(GNOME_SPOTS).toHaveLength(gnome.use!.ways);
  const [x0, y0, x1, y1] = LILLE_BY.box;
  for (const { x, y } of GNOME_SPOTS) expect(x > x0 && x < x1 && y > y0 && y < y1).toBe(true);
  expect(GNOME_AWAY).toBeGreaterThan(30);
});

test("whoever stands on the trampoline goes up, and nobody else", () => {
  const mat = LILLE_BY.things.find((t) => t.id === "lille-by.trampoline")!;
  const [on, off] = [
    { x: mat.x, y: mat.y, jump: null as number | null },
    { x: mat.x - 1, y: mat.y, jump: null as number | null },
  ];
  world.avatars.set(101, on as never);
  world.avatars.set(102, off as never);
  use("trampoline", 0);
  world.avatars.clear();
  expect(on.jump).not.toBeNull();
  expect(off.jump).toBeNull();
});
