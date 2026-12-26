import { expect, test } from "bun:test";
import { ITEMS } from "@tokenmaxxing/core/shop.ts";
import type * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

const { avatarFor } = await import("../src/render3d/people/gear3d.ts");
const { Entities } = await import("../src/render3d/people/entities.ts");
const { voxelGlasses } = await import("../src/render3d/people/faces.ts");
const { disposeObject } = await import("../src/render3d/engine/dispose.ts");

const BARE = { style: 0, skin: 1, hair: 2, outfit: 1 };
type Worn = Partial<Record<"hat" | "outfit" | "back" | "aura", number>>;
const wearing = (worn: Worn) => avatarFor({ ...BARE, ...worn });

const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};

/** Every mesh's place in the world, with the gear posed at `t` and the body left as it is. */
function gearAt(a: ReturnType<typeof wearing>, t: number, dt = 0): Float64Array[] {
  a.look.gear!.update!(a, dt, t);
  a.root.updateMatrixWorld(true);
  return meshesOf(a.root).map((m) => Float64Array.from(m.matrixWorld.elements));
}

/** The farthest any mesh moved between two poses, in metres. */
const farthest = (from: Float64Array[], to: Float64Array[]): number =>
  Math.max(
    ...from.map((m, i) =>
      Math.hypot(...[12, 13, 14].map((e) => (m[e] ?? 0) - (to[i]?.[e] ?? Number.POSITIVE_INFINITY))),
    ),
  );

test("what circles a wearer goes on from where it was when they start or stop walking", () => {
  // The rain cloud, the backpack's planets and the regalia's gear go faster on the move too.
  const others = ["Neon rain", "Orbital backpack", "Worldbuilder regalia"];
  const circling = ITEMS.filter((i) => i.slot === "aura" || others.includes(i.name));
  expect(circling.filter((i) => i.slot !== "aura")).toHaveLength(others.length);
  for (const item of circling) {
    const a = wearing({ [item.slot]: item.index });
    // The backpack's flames flare up as well, by a few centimetres.
    const near = item.name === "Orbital backpack" ? 0.08 : 0.05;
    const standing = gearAt(a, 600);
    a.pose = "walk";
    expect(farthest(standing, gearAt(a, 600)), `${item.name} starting`).toBeLessThan(near);
    // A few seconds on, walking: it stops where it got to.
    const walked = gearAt(a, 604, 4);
    a.pose = "stand";
    expect(farthest(walked, gearAt(a, 604)), `${item.name} stopping`).toBeLessThan(near);
  }
});

test("the baker's flour puffs out in front of the apron", () => {
  const a = wearing({ outfit: 801 });
  gearAt(a, 1);
  const puffs = meshesOf(a.root).filter((m) => m.scale.x !== 1 && m.scale.x === m.scale.y);
  expect(puffs).toHaveLength(5);
  for (const puff of puffs) expect(puff.position.z).toBeGreaterThan(0.1);
});

test("the tinfoil hat trembles", () => {
  const a = wearing({ hat: 5 });
  const still = gearAt(a, 0);
  const shaken = gearAt(a, Math.PI / 80);
  expect(shaken.some((m, i) => m.some((v, e) => Math.abs(v - still[i]![e]!) > 0.01))).toBe(true);
});

test("the paper-heart wings share their shapes and paints between wearers", () => {
  const back = ITEMS.find((i) => i.slot === "back" && i.index === 801)!;
  const parts = () => {
    const wings = wearing({ back: back.index }).root.getObjectByName("back")!;
    return meshesOf(wings).map((m) => [m.geometry.uuid, (m.material as THREE.Material).uuid]);
  };
  const [one, two] = [parts(), parts()];
  expect(one).toHaveLength(28);
  one.forEach(([geometry, material], i) => {
    expect(two[i]![0]).toBe(geometry!);
    expect(two[i]![1]).toBe(material!);
  });
});

test("one wearer leaving frees nothing the others still wear", () => {
  const freed: string[] = [];
  const watch = (name: string, thing: THREE.EventDispatcher<{ dispose: object }>) =>
    thing.addEventListener("dispose", () => freed.push(name));
  watch("glasses", voxelGlasses());
  // Two hats (one with shapes the head's file caches itself) and three auras with shapes of their own.
  const looks: Worn[] = [{ hat: 5 }, { hat: 27 }, { aura: 501 }, { aura: 502 }, { aura: 702 }];
  for (const worn of looks) {
    const [stays, leaves] = [wearing(worn), wearing(worn)];
    const kept = new Set(meshesOf(stays.root).map((m) => m.geometry));
    const both = new Set(
      meshesOf(leaves.root)
        .map((m) => m.geometry)
        .filter((g) => kept.has(g)),
    );
    expect(both.size, JSON.stringify(worn)).toBeGreaterThan(0);
    for (const g of both) watch(JSON.stringify(worn), g);
    disposeObject(leaves.root);
  }
  const nerd = ITEMS.find((i) => i.name === "Nerd specs")!;
  disposeObject(avatarFor({ ...BARE, glasses: nerd.index }).root);
  expect(freed).toEqual([]);
});

test("two people in Valkyrie Lights or Rune Gale wear the same materials", () => {
  for (const aura of [501, 502]) {
    const [one, two] = [wearing({ aura }), wearing({ aura })].map(
      (a) => new Set(meshesOf(a.root).map((m) => m.material as THREE.Material)),
    );
    const own = [...one!].filter((m) => m.userData.shared && !two!.has(m));
    expect(own).toEqual([]);
  }
});

/** The little of the DOM a name tag is made with. */
const element = () => ({
  style: { setProperty() {} } as Record<string, unknown>,
  classList: { remove() {} },
  append() {},
  prepend() {},
  remove() {},
});

/** An `Entities` with one person in it, and its private label pass. */
function labelled() {
  Object.assign(globalThis, { document: { createElement: element, head: element() } });
  const overlay = { px: 0, py: 0, place: () => true, lift() {}, nameAlpha: () => 1, claim() {} };
  const entities = new Entities(overlay as never);
  const rig = {
    id: 7,
    tag: null as null | ReturnType<typeof element>,
    tagFrom: [null, null, null],
    tagKey: "",
    tagMade: "",
    tagOn: false,
    tagShown: { hide: false, alpha: 1 },
    thide: false,
    talpha: 1,
    tshift: 0,
    tdist: 0,
    sneeze: null,
    stack: element(),
    bubble: element(),
    pills: { polse: element(), battle: element(), game: element(), work: element(), zzz: element() },
    burst: null as null | { dispose(): void },
  };
  const internals = entities as unknown as {
    rigs: Map<number, unknown>;
    labels(...args: unknown[]): void;
    declutter(): void;
  };
  internals.rigs.set(7, rig);
  const draw = (level: number, near = true) => {
    const info = { id: 7, name: "Ada", level, online: true, companyId: null, look: BARE };
    internals.labels(rig, { info, x: 0, y: 0, state: "idle" }, {}, 0, near, false, false, "stand", 0);
    internals.declutter();
  };
  return { entities, rig, draw };
}

test("a name tag made anew in a crowd is hidden as the old one was", () => {
  const { entities, rig, draw } = labelled();
  entities.maxTags = 0;
  draw(3);
  const old = rig.tag!;
  expect(old.style.visibility).toBe("hidden");
  // A level up changes what the tag says, so it is made again.
  draw(4);
  expect(rig.tag).not.toBe(old);
  expect(rig.tag!.style.visibility).toBe("hidden");
});

test("the emoji burst of someone who goes off screen ends, so it no longer counts against the cap", () => {
  const { rig, draw } = labelled();
  let disposed = 0;
  rig.burst = { dispose: () => disposed++ };
  draw(3, false);
  expect(disposed).toBe(1);
  expect(rig.burst).toBeNull();
});
