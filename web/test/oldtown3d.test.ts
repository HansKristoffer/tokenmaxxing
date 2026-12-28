/** The old town in 3D (`render3d/town/oldtown3d.ts`), without a GPU: that it stands, what it costs, and what moves. */
import { afterAll, afterEach, beforeEach, expect, setDefaultTimeout, setSystemTime, test } from "bun:test";
import { OLD_TOWN_THINGS } from "@tokenmaxxing/core/district.ts";
import { copenhagenToMs } from "@tokenmaxxing/core/sky.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
setDefaultTimeout(60_000);

const { setGeometryDetail } = await import("../src/render3d/kit/kit.ts");
const { oldTown3d } = await import("../src/render3d/town/oldtown3d.ts");
const { applyThing, loadThings } = await import("../src/game/things.ts");
const { bellsNow, organTune, usedNow } = await import("../src/game/oldtown.ts");
const { world } = await import("../src/game/world.ts");

const SOMEBODY = 7;
/** The clock the uses go by, moved by hand. */
const realNow = performance.now.bind(performance);
let ahead = 0;
performance.now = () => realNow() + ahead * 1000;
afterAll(() => {
  performance.now = realNow;
});
beforeEach(() => {
  loadThings({});
  world.selfId = 1;
  // Half past, in full daylight: no bell of the hour in the way.
  setSystemTime(copenhagenToMs("2026-06-24T14:30")!);
});
afterEach(() => {
  ahead += 1000;
  setSystemTime();
});

function build(detail: 0 | 1) {
  setGeometryDetail(detail);
  const town = oldTown3d();
  const frame = (t = 0) =>
    town.update({ now: t * 1000, t, dt: 0.05, me: null, calm: true, density: 1 } as never);
  return { ...town, frame };
}
function triangles(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    n += ((g.index?.count ?? g.getAttribute("position").count) / 3) * (mesh.isInstancedMesh ? mesh.count : 1);
  });
  return n;
}
/** Where all of it is, and whether it shows, a line for each piece. */
function poseOf(root: THREE.Object3D): string[] {
  const out: string[] = [];
  root.traverse((o) => {
    if ((o as THREE.InstancedMesh).isInstancedMesh) return;
    o.updateMatrix();
    out.push(
      `${o.parent?.name}/${o.name} ${o.visible ? o.matrix.elements.map((n) => Math.round(n * 1000) + 0).join() : "hidden"}`,
    );
    if (!o.matrix.elements.every(Number.isFinite)) throw new Error(`${o.name} is nowhere`);
  });
  return out;
}
const changed = (now: readonly string[], before: readonly string[]): string[] =>
  now.filter((line, i) => line !== before[i]);
const use = (name: string, way: number) => applyThing({ thing: `old-town.${name}`, way, userId: SOMEBODY });

test("a townhouse, the hall and the harbour stay inside their weight on the full tiers and on Medium", () => {
  for (const [detail, house, hall] of [
    [1, 1500, 7000],
    [0, 650, 2600],
  ] as const) {
    const { model } = build(detail);
    const houses = model.children.filter((c) => c.name.startsWith("townhouse:"));
    expect(houses).toHaveLength(22);
    const mean = houses.reduce((n, h) => n + triangles(h), 0) / houses.length;
    expect(mean, `${detail}`).toBeLessThan(house);
    expect(triangles(model.getObjectByName("building:town-hall")!), `${detail}`).toBeLessThan(hall);
  }
});

test("everything one can use shows from its first moment, and is back as it was long after", () => {
  for (const detail of [0, 1] as const) {
    const town = build(detail);
    town.frame();
    const before = poseOf(town.model);
    for (const t of OLD_TOWN_THINGS)
      for (let way = 0; way < (t.use?.ways ?? 0); way++) {
        const name = t.id.slice("old-town.".length);
        use(name, way);
        expect(usedNow(name)!.way).toBe(way);
        let hasMoved = false;
        for (const secs of [0.1, 0.3, 0.8, 1.3, 2.4, 6, 9.4]) {
          ahead += secs;
          town.frame(secs);
          hasMoved ||= changed(poseOf(town.model), before).length > 0;
          ahead -= secs;
        }
        expect(hasMoved, `${t.id} ${way}`).toBe(true);
        ahead += 200;
        // At the same moment of the sea, which rocks the boats.
        town.frame();
        // What the last way of the well brings up is still about.
        if (t.id !== "old-town.well")
          expect(changed(poseOf(town.model), before), `${t.id} ${way}`).toEqual([]);
        use("well", 0);
        ahead += 200;
        town.frame();
      }
  }
});

test("on the hour the bells ring as often as the clock says, and the duck comes out for it", () => {
  const { model, frame } = build(1);
  const duck = model.getObjectByName("duck")!;
  frame();
  const indoors = duck.position.z;
  setSystemTime(copenhagenToMs("2026-06-24T15:00")! + 4000);
  expect(bellsNow()).toMatchObject({ isHour: true, strokes: 3 });
  frame();
  expect(duck.position.z).toBeGreaterThan(indoors + 0.5);
  setSystemTime(copenhagenToMs("2026-06-24T15:01")!);
  frame();
  expect(duck.position.z).toBe(indoors);
});

test("Dannebrog is in after sunset, and the pennant is up", () => {
  const { model, frame } = build(1);
  const show = (name: string) => {
    const out: boolean[] = [];
    model.traverse((o) => void (o.name === name && out.push(o.visible)));
    return out;
  };
  frame();
  expect(show("flag").length).toBeGreaterThan(2);
  expect(show("flag").every(Boolean)).toBe(true);
  expect(show("pennant")).toEqual([false]);
  setSystemTime(copenhagenToMs("2026-06-24T23:30")!);
  frame();
  expect(show("flag").some(Boolean)).toBe(false);
  expect(show("pennant")).toEqual([true]);
});

test("the clocks go by the town's time", () => {
  const { model, setClock } = build(0);
  const hands = model.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh && c.name === "hands");
  const at = new THREE.Matrix4();
  const minuteHand = () => {
    (hands as THREE.InstancedMesh).getMatrixAt(1, at);
    return Array.from(at.elements);
  };
  setClock(() => 12 * 60);
  const noon = minuteHand();
  setClock(() => 12 * 60 + 15);
  expect(minuteHand()).not.toEqual(noon);
  setClock(() => 13 * 60);
  minuteHand().forEach((n, i) => {
    expect(n).toBeCloseTo(noon[i]!, 5);
  });
});

test("the barrel organ's bass lasts as long as its tune", () => {
  for (let way = 0; way < 4; way++) {
    const { notes, secs } = organTune(way);
    const ends = (wave: string) =>
      Math.max(...notes.filter((n) => n.wave === wave).map((n) => (n.after ?? 0) + n.secs));
    expect(ends("square"), `tune ${way}`).toBeLessThanOrEqual(secs);
    expect(Math.abs(ends("triangle") - secs), `tune ${way}`).toBeLessThan(0.8);
  }
});

test("one sits at the long table looking over it, and every seat is a seat on the map", () => {
  const { seats } = build(1);
  const rows = OLD_TOWN_THINGS.filter((t) => t.is === "seat");
  expect(seats).toHaveLength(rows.reduce((n, t) => n + t.w, 0));
  for (const { at, turn } of seats) {
    const own = rows.find((t) => at[1] === t.y && at[0] >= t.x && at[0] < t.x + t.w)!;
    const across = rows.find((t) => t !== own)!;
    expect(Math.sign(Math.cos(turn))).toBe(Math.sign(across.y - own.y));
  }
});
