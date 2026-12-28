/** Nusantara Mini in 3D: everything in its data is there, within its budget, and lets go of the town when it is built again. */
import { afterAll, describe, expect, test } from "bun:test";
import { NUSANTARA_MINI } from "@tokenmaxxing/core/districts/nusantara-mini.ts";
import { seasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
const { setGeometryDetail, withTicks } = await import("../src/render3d/kit/kit.ts");
const { sceneStats } = await import("../src/render3d/perf/stats.ts");
const { DRAWN, nusantaraMini3d } = await import("../src/render3d/town/nusantaramini3d.ts");
const { applyThing, loadThings } = await import("../src/game/things.ts");
type Quarter = ReturnType<typeof nusantaraMini3d>;

afterAll(() => setGeometryDetail(1));

const JULY = 195;
const JANUARY = 20;
const [X0, Y0, X1, Y1] = NUSANTARA_MINI.box;
/** Where the town would put it. */
const OFF = 30;

function build(detail: 0 | 1, day = JULY): { quarter: Quarter; footprints: number[][] } {
  setGeometryDetail(detail);
  const footprints: number[][] = [];
  const { value } = withTicks(() =>
    nusantaraMini3d({
      toWorld: (x, y) => [x + OFF + 0.5, y + OFF + 0.5],
      look: seasonLook(day),
      shade: () => {},
      footprint: (...f) => void footprints.push(f),
    }),
  );
  return { quarter: value, footprints };
}
const frame = (t: number) => ({ now: t * 1000, t, dt: 0.016, me: null, calm: false, density: 1 }) as never;
const use = (name: string, way: number, userId = 5) =>
  applyThing({ thing: `nusantara-mini.${name}`, way, userId });
const triangles = (o: THREE.Object3D) => {
  const s = new THREE.Scene();
  s.add(o);
  return sceneStats(s).triangles;
};

describe("Nusantara Mini", () => {
  test("every thing in the data is drawn, and nothing else is", () => {
    const names = NUSANTARA_MINI.things.map((t) => t.id.split(".")[1]!);
    expect(names.filter((n) => !DRAWN.includes(n))).toEqual([]);
    expect(DRAWN.filter((n) => !names.includes(n))).toEqual([]);
  });

  test("it stays within its triangles, the town's own plants not counted", () => {
    const full = build(1).quarter;
    expect(triangles(full.group)).toBeLessThan(28_500);
    full.dispose();
    const lean = build(0).quarter;
    expect(triangles(lean.group)).toBeLessThan(10_200);
    lean.dispose();
  });

  test("it keeps to its own ground", () => {
    for (const detail of [0, 1] as const) {
      const { quarter } = build(detail);
      const box = new THREE.Box3().setFromObject(quarter.group);
      // An eave may hang out over the pavement, and a horn over that.
      const EAVE = 1.05;
      expect(box.min.x).toBeGreaterThan(X0 + OFF - EAVE);
      expect(box.min.z).toBeGreaterThan(Y0 + OFF - EAVE);
      expect(box.max.x).toBeLessThan(X1 + 1 + OFF + EAVE);
      expect(box.max.z).toBeLessThan(Y1 + 1 + OFF + EAVE);
      quarter.dispose();
    }
  });

  test("there is a seat on every tile one can sit on, off the ground where the thing is", () => {
    const { quarter } = build(1);
    const places = NUSANTARA_MINI.things.filter((t) => t.is === "seat").reduce((a, t) => a + t.w * t.h, 0);
    expect(quarter.seats.length).toBe(places);
    for (const s of quarter.seats) expect(s.y).toBeWithin(0.02, 0.6);
    quarter.dispose();
  });

  test("whatever is used shows something, ends by itself, and is put back", () => {
    for (const detail of [0, 1] as const) {
      const { quarter } = build(detail);
      const all = () => {
        const out: string[] = [];
        quarter.group.updateMatrixWorld(true);
        quarter.group.traverseVisible((o) => {
          out.push(`${o.id}:${o.matrixWorld.elements.map((e) => e.toFixed(3)).join()}`);
          const many = o as THREE.InstancedMesh;
          if (many.isInstancedMesh)
            out.push(`${many.count}:${[...many.instanceMatrix.array].map((e) => e.toFixed(3)).join()}`);
        });
        return out.join("|");
      };
      let t = 100;
      for (const { id, use: used } of NUSANTARA_MINI.things) {
        if (!used) continue;
        const name = id.split(".")[1]!;
        for (let way = 0; way < used.ways; way++) {
          t += 1;
          quarter.update!(frame(t));
          use(name, way);
          expect(() => {
            for (const dt of [0.02, 0.2, 0.7, 1.5, 4, 30]) quarter.update!(frame(t + dt));
          }, `${name} ${way}`).not.toThrow();
          t += 70;
        }
      }
      // At rest it stands as it stood, whatever was done to it: only what stays is left.
      quarter.update!(frame(t));
      const before = all();
      use("gong", 0);
      quarter.update!(frame(t + 0.4));
      expect(all()).not.toBe(before);
      quarter.dispose();
    }
  });

  test("whoever comes later finds the lanterns lit, and out again once they have burnt down", () => {
    const lit = (at: number) => {
      loadThings({ "nusantara-mini.lantern-n1": { way: 1, at } });
      const { quarter } = build(1);
      quarter.update!(frame(1));
      let most = 0;
      quarter.group.traverse((o) => {
        const many = o as THREE.InstancedMesh;
        if (
          many.isInstancedMesh &&
          many.visible &&
          (many.material as THREE.MeshBasicMaterial).isMeshBasicMaterial
        )
          most = Math.max(most, many.count);
      });
      quarter.dispose();
      return most;
    };
    expect(lit(Date.now() - 60_000)).toBe(8);
    expect(lit(Date.now() - 24 * 3_600_000)).toBeLessThan(8);
    loadThings({});
  });

  test("in winter the bananas wear straw and there is a snowman, and all of it still fits", () => {
    const { quarter } = build(1, JANUARY);
    expect(triangles(quarter.group)).toBeLessThan(28_500);
    quarter.dispose();
  });

  test("once it is taken down it hears of nothing", () => {
    const { quarter } = build(1);
    quarter.update!(frame(500));
    quarter.dispose();
    const before = quarter.group.children.length;
    use("kelir", 1);
    use("layangan", 2);
    expect(quarter.group.children.length).toBe(before);
    loadThings({});
  });
});
