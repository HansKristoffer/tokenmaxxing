/**
 * What stands round the water on High and Ultra: the pond's jetty, its lilies and stones; and along the island's
 * coast boulders, driftwood, a row of bathing huts with their jetty, a rowing boat pulled up on the sand, and out at
 * sea a lighthouse on its skerry, a buoy and a few sails. All of it is scenery past where anyone can walk.
 */
import * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import { Model, seeded, ticks, tint, toon } from "../kit/kit.ts";
import { ICE } from "./cold3d.ts";
import { hash } from "./ground3d.ts";
import { nightGlow } from "./props.ts";
import { drift, type Island, WATER_LEVEL } from "./terrain3d.ts";

const stoneShapes: THREE.BufferGeometry[] = [];
/** One of a few boulders, about one unit across: a ball knocked about, its facets kept. */
function boulder(i: number): THREE.BufferGeometry {
  const k = i % 5;
  let g = stoneShapes[k];
  if (!g) {
    const rnd = seeded(900 + k * 17);
    g = new THREE.IcosahedronGeometry(0.5, 2);
    const p = g.getAttribute("position");
    const planes = Array.from({ length: 7 }, () => {
      const n = new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 - 0.2, rnd() - 0.5).normalize();
      return { n, d: 0.3 + rnd() * 0.14 };
    });
    const v = new THREE.Vector3();
    for (let j = 0; j < p.count; j++) {
      v.fromBufferAttribute(p, j);
      // Knock a few flats into it.
      for (const { n, d } of planes) {
        const over = v.dot(n) - d;
        if (over > 0) v.addScaledVector(n, -over * 0.92);
      }
      p.setXYZ(j, v.x, v.y * 0.82, v.z);
    }
    g.computeVertexNormals();
    g.userData.shared = true;
    stoneShapes[k] = g;
  }
  return g;
}
const STONES = ["#a9a49b", "#8f8c88", "#b6ab9c", "#7f8288", "#a8938a"];

function stone(m: Model, seed: number, x: number, y: number, z: number, size: number): void {
  const mesh = new THREE.Mesh(boulder(seed), clad(STONES[seed % STONES.length]!, "stone"));
  mesh.position.set(x, y, z);
  mesh.rotation.y = hash(seed, 1, 90) * 6.28;
  mesh.scale.set(size * (0.9 + hash(seed, 2, 90) * 0.5), size * (0.7 + hash(seed, 3, 90) * 0.4), size);
  mesh.castShadow = mesh.receiveShadow = true;
  m.add(mesh);
}

/** The pond: stones in clusters round its bank, lilies on it, and boards over the arm the path crosses. */
export function pondside(
  island: Island,
  jetties: readonly (readonly [number, number, boolean])[],
  dormant: number,
): Model {
  const m = new Model();
  const box = island.pondBox();
  if (box.x > 1e5) return m;
  const rnd = seeded(515);
  // Stones where the ground meets the water, some half under.
  for (let i = 0; i < 420; i++) {
    const [x, z] = [box.x + rnd() * (box.z - box.x), box.y + rnd() * (box.w - box.y)];
    const p = island.inPond(x, z);
    if (p < 0.14 || p > 0.5 || drift(x * 0.9, z * 0.9, 11) < 0.02) continue;
    stone(m, i, x, island.height(x, z) + 0.02, z, 0.13 + rnd() ** 2 * 0.3);
  }
  // Lilies in rafts out in the middle, a flower on some.
  // They die back as the year does.
  const most = Math.round(46 * (1 - dormant));
  const pads: [number, number, number, number][] = [];
  for (let i = 0; i < 400 && pads.length < most; i++) {
    const [x, z] = [box.x + rnd() * (box.z - box.x), box.y + rnd() * (box.w - box.y)];
    const r = 0.09 + rnd() * 0.08;
    if (island.inPond(x, z) < 0.5 || drift(x * 0.62 + 4, z * 0.62, 12) < -0.05) continue;
    if (pads.some(([a, b, , s]) => Math.hypot(a - x, b - z) < (r + s) * 0.86)) continue;
    pads.push([x, z, rnd() * 6.28, r]);
  }
  if (pads.length) {
    // A round leaf with its notch, a little dished.
    const leaf = new THREE.CircleGeometry(1, 14, 0.2, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2);
    const lp = leaf.getAttribute("position");
    for (let i = 0; i < lp.count; i++) lp.setY(i, i === 0 ? 0 : 0.045);
    leaf.computeVertexNormals();
    const greens = new THREE.InstancedMesh(leaf, toon("#ffffff"), pads.length);
    const at = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const tone = new THREE.Color();
    pads.forEach(([x, z, turn, r], i) => {
      at.compose(
        new THREE.Vector3(x, WATER_LEVEL + 0.012, z),
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
        new THREE.Vector3(r, 0.5, r),
      );
      greens.setMatrixAt(i, at);
      greens.setColorAt(i, tone.set(["#4d8a3e", "#5f9a45", "#74a84e"][i % 3]!));
      if (i % 4 !== 1 || dormant > 0.2) return;
      const bloom = new Model();
      for (let k = 0; k < 8; k++) {
        const inner = k % 2;
        const petal = bloom.ball(0.03, inner ? "#fbe9f0" : "#f3bcd2", [0, 0.03, 0], [0.55, 1.5, 0.35], 6);
        const a = (k / 8) * Math.PI * 2;
        petal.rotation.set(Math.sin(a) * (inner ? 0.45 : 0.95), -a, 0);
        petal.position.set(Math.sin(a) * 0.028, 0.035, Math.cos(a) * 0.028);
      }
      bloom.ball(0.016, "#f3c23c", [0, 0.045, 0], [1, 1, 1], 6);
      bloom.position.set(x, WATER_LEVEL + 0.02, z);
      m.add(bloom);
    });
    greens.receiveShadow = true;
    m.add(greens);
    ticks.push(() => {
      greens.visible = ICE.value < 0.6;
    });
  }
  m.add(ducks(island));
  for (const [x, z, north] of jetties) m.add(boardwalk(x, z, 1, 0.94, north ? 0 : Math.PI / 2));
  return m;
}

/** One duck, about a third of a unit long, its breast towards +z. */
function duck(drake: boolean, size: number): Model {
  const m = new Model();
  const [body, wing, head] = drake ? ["#b9b4ac", "#8d8880", "#2f6b4a"] : ["#a98357", "#866440", "#96703f"];
  m.box([0.17, 0.1, 0.27], body, [0, -0.02, -0.02], 0.045);
  m.box([0.15, 0.09, 0.1], drake ? "#6b4030" : body, [0, -0.005, 0.1], 0.04);
  for (const s of [-1, 1]) m.box([0.03, 0.06, 0.17], wing, [s * 0.085, 0.03, -0.04], 0.012);
  m.box([0.1, 0.05, 0.08], drake ? "#e8e4da" : wing, [0, 0.05, -0.17], 0.02).rotation.x = 0.5;
  m.box([0.07, 0.1, 0.07], head, [0, 0.06, 0.12], 0.025);
  if (drake) m.box([0.075, 0.018, 0.075], "#f4f1e8", [0, 0.075, 0.12], 0.004);
  m.box([0.085, 0.085, 0.1], head, [0, 0.125, 0.135], 0.03);
  m.box([0.05, 0.022, 0.07], drake ? "#e0b13c" : "#d08a3a", [0, 0.145, 0.205], 0.008);
  for (const s of [-1, 1]) m.box([0.012, 0.018, 0.018], "#1b1520", [s * 0.043, 0.165, 0.16], 0);
  m.scale.setScalar(size);
  m.userData.rigid = true;
  // Their shadows would fall on the bottom of the pond, a way off, and look like fish.
  m.traverse((o) => {
    o.castShadow = false;
  });
  return m;
}

/** A pair and their three ducklings, paddling about the open water in line. They are elsewhere once it freezes. */
function ducks(island: Island): Model {
  const m = new Model();
  const box = island.pondBox();
  // Open water: a loop through the deepest spots, in order round their middle.
  const deep: [number, number][] = [];
  for (let z = box.y + 0.5; z < box.w; z += 0.5)
    for (let x = box.x + 0.5; x < box.z; x += 0.5) if (island.inPond(x, z) > 0.72) deep.push([x, z]);
  if (deep.length < 4) return m;
  const [mx, mz] = deep.reduce(([a, b], [x, z]) => [a + x / deep.length, b + z / deep.length], [0, 0]);
  const round = deep
    .filter((_, i) => i % 2 === 0)
    .sort((a, b) => Math.atan2(a[1] - mz, a[0] - mx) - Math.atan2(b[1] - mz, b[0] - mx));
  const loop = new THREE.CatmullRomCurve3(
    round.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    "centripetal",
  );
  const long = loop.getLength();
  const line = [duck(false, 1), duck(false, 0.5), duck(false, 0.5), duck(false, 0.5), duck(true, 1.05)];
  const behind = [0, 0.42, 0.66, 0.88, 1.5];
  for (const d of line) m.add(d);
  const at = new THREE.Vector3();
  const to = new THREE.Vector3();
  ticks.push((t) => {
    m.visible = ICE.value < 0.4;
    line.forEach((d, i) => {
      // They dawdle: the line speeds up and slows down as one.
      const gone = t * 0.16 + Math.sin(t * 0.23) * 0.35 - behind[i]!;
      const f = (((gone / long) % 1) + 1) % 1;
      loop.getPointAt(f, at);
      loop.getPointAt((f + 0.012) % 1, to);
      d.position.set(at.x, WATER_LEVEL + 0.005 + Math.sin(t * 2.1 + i) * 0.006, at.z);
      d.rotation.set(Math.sin(t * 1.7 + i * 2) * 0.03, Math.atan2(to.x - at.x, to.z - at.z), 0);
    });
  });
  return m;
}

/** Boards across two beams on posts: `long` along the way it runs, `wide` across it, its deck level with the ground. */
function boardwalk(x: number, z: number, long: number, wide: number, turn: number, deck = 0.02): Model {
  const m = new Model();
  const n = Math.round(long / 0.142);
  for (let i = 0; i < n; i++) {
    const off = (hash(i, Math.round(x * 7), 91) - 0.5) * 0.05;
    const tone = ["#a5794c", "#b18657", "#9a7046", "#ab8052"][
      Math.floor(hash(i, Math.round(z * 5), 92) * 4)
    ]!;
    m.box(
      [wide + off, 0.045, long / n - 0.016],
      tone,
      [off / 2, deck - 0.035, (i + 0.5) * (long / n) - long / 2],
      0.008,
    );
  }
  for (const s of [-1, 1])
    m.box([0.08, 0.09, long], "#6f4e31", [s * (wide / 2 - 0.12), deck - 0.13, 0], 0.01);
  const posts = Math.max(2, Math.round(long / 1.1) + 1);
  for (let i = 0; i < posts; i++)
    for (const s of [-1, 1]) {
      const at = (i / (posts - 1) - 0.5) * (long - 0.16);
      m.cyl(0.055, 1.1, "#67482e", [s * (wide / 2 - 0.02), deck - 0.95, at], 0.05, 9);
    }
  m.position.set(x, 0, z);
  m.rotation.y = turn;
  return m;
}

/** A Danish bathing hut: a painted box with a pitched roof, a door and a white frame. Its door faces +z. */
function hut(color: string, seed: number): Model {
  const m = new Model();
  const [w, d, h] = [0.95, 0.95, 1.05];
  for (const x of [-0.36, 0.36])
    for (const z of [-0.36, 0.36]) m.box([0.1, 0.3, 0.1], "#6f4e31", [x, -0.24, z], 0.01);
  m.box([w, h, d], clad(color, "clap"), [0, 0.06, 0], 0.01);
  const rise = 0.36;
  const shape = new THREE.Shape([
    new THREE.Vector2(-w / 2, 0),
    new THREE.Vector2(0, rise),
    new THREE.Vector2(w / 2, 0),
  ]);
  const gable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }).translate(0, h + 0.06, -d / 2),
    clad(color, "clap"),
  );
  gable.castShadow = gable.receiveShadow = true;
  m.add(gable);
  const slope = Math.atan2(rise, w / 2);
  for (const s of [-1, 1]) {
    const pane = m.box(
      [Math.hypot(w / 2, rise) + 0.1, 0.045, d + 0.2],
      clad(seed % 2 ? "#5a5f68" : "#7b4a3c", "boards"),
      [0, 0, 0],
      0.008,
    );
    pane.position.set((s * w) / 4 + s * 0.03, h + 0.06 + rise / 2 + 0.005, 0);
    pane.rotation.z = -s * slope;
  }
  m.box([0.46, 0.8, 0.03], "#fbf8f0", [0, 0.06, d / 2], 0.006);
  m.box([0.38, 0.74, 0.04], clad(tint(color, -0.28), "boards"), [0, 0.07, d / 2 + 0.005], 0.006);
  m.ball(0.02, "#e9c46a", [0.13, 0.44, d / 2 + 0.04], [1, 1, 1], 8);
  for (const x of [-w / 2, w / 2]) m.box([0.05, h, 0.05], "#fbf8f0", [x, 0.06, d / 2], 0.006);
  m.box([0.6, 0.05, 0.3], "#a5794c", [0, 0.0, d / 2 + 0.17], 0.01);
  return m;
}

/** A clinker rowing boat, lying a little on its side. */
function rowingBoat(): Model {
  const m = new Model();
  const hull = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const p = hull.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    // Pinched to a stem in front, squared off behind.
    const f = z > 0 ? 1 - z ** 3 * 0.35 : 1 - Math.max(0, -z - 0.7) * 0.5;
    p.setXYZ(i, x * 0.36 * f, Math.max(-0.82, y) * 0.32 + z * z * 0.09, Math.max(-0.88, z) * 0.95);
  }
  hull.computeVertexNormals();
  const skin = clad("#e9e3d4", "clap");
  const outside = new THREE.Mesh(hull, skin);
  const inside = new THREE.Mesh(
    hull.clone().scale(-0.93, 0.93, 0.95).translate(0, 0.012, 0),
    clad("#9c7148", "boards"),
  );
  for (const s of [outside, inside]) {
    s.castShadow = s.receiveShadow = true;
    m.add(s);
  }
  for (const z of [-0.45, 0.05, 0.48])
    m.box([0.56 - Math.abs(z) * 0.22, 0.035, 0.16], "#8a5f38", [0, -0.06, z], 0.008);
  const oar = m.cyl(0.018, 1.5, "#c99a62", [0.1, -0.02, -0.72], 0.018, 6);
  oar.rotation.x = Math.PI / 2 - 0.05;
  m.box([0.1, 0.02, 0.32], "#b04a3c", [0.1, 0.02, 0.72], 0.006);
  return m;
}

const sailShape = (points: [number, number][]) =>
  new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), 1);
const canvasCloth = new Map<string, THREE.MeshToonMaterial>();
const cloth = (color: string) => {
  let m = canvasCloth.get(color);
  if (!m) {
    m = toon(color).clone();
    m.side = THREE.DoubleSide;
    m.userData = { shared: true };
    canvasCloth.set(color, m);
  }
  return m;
};

/** A small sloop under sail, its bow towards +z. */
function sloop(sail: string, hullColor: string): Model {
  const m = new Model();
  const hull = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const p = hull.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const f = z > 0 ? 1 - z ** 2 * 0.55 : 1;
    p.setXYZ(i, x * 0.34 * f, y * 0.3 + Math.max(0, z) * 0.08, Math.max(-0.86, z) * 1.15);
  }
  hull.computeVertexNormals();
  const body = new THREE.Mesh(hull, toon(hullColor));
  body.position.y = 0.17;
  body.castShadow = true;
  const deck = new THREE.Mesh(
    new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2).scale(0.31, 1, 1.05),
    toon("#c69a66"),
  );
  deck.position.y = 0.17;
  m.add(body, deck);
  m.box([0.3, 0.12, 0.5], "#f4efe4", [0, 0.16, 0.05], 0.03);
  m.cyl(0.022, 2.5, "#8a6844", [0, 0.16, 0.25], 0.014, 7);
  const main = new THREE.Mesh(
    sailShape([
      [0, 0.32],
      [1.05, 0.36],
      [0.06, 2.35],
    ]),
    cloth(sail),
  );
  main.position.z = 0.22;
  main.rotation.y = Math.PI / 2 + 0.24;
  const jib = new THREE.Mesh(
    sailShape([
      [0, 0.3],
      [-0.92, 0.2],
      [-0.02, 2.1],
    ]),
    cloth(tint(sail, -0.05)),
  );
  jib.position.z = 0.29;
  jib.rotation.y = Math.PI / 2 + 0.14;
  for (const s of [main, jib]) {
    s.castShadow = true;
    m.add(s);
  }
  m.box([0.03, 0.03, 1.02], "#8a6844", [0.12, 0.44, -0.27], 0.005).rotation.y = 0.24;
  return m;
}

/** A red and white lighthouse on a skerry of its own. */
function lighthouse(): Model {
  const m = new Model();
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const r = i < 3 ? 0.35 : 0.8 + hash(i, 4, 93) * 0.75;
    stone(m, i + 60, Math.cos(a) * r, WATER_LEVEL - 0.05, Math.sin(a) * r, 1.05 + hash(i, 5, 93) * 0.9);
  }
  const bands = ["#d8432f", "#f8f4ea"];
  for (let i = 0; i < 5; i++) {
    const [r0, r1] = [0.52 - i * 0.045, 0.52 - (i + 1) * 0.045];
    m.cyl(r0, 0.56, clad(bands[i % 2]!, "plaster"), [0, 0.42 + i * 0.56, 0], r1, 24);
  }
  m.cyl(0.44, 0.07, "#4a4f59", [0, 3.22, 0], 0.44, 24);
  nightGlow(m.cyl(0.2, 0.34, "#dfeaf0", [0, 3.29, 0], 0.2, 14), "#ffe9a8");
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    m.box([0.025, 0.36, 0.025], "#4a4f59", [Math.cos(a) * 0.22, 3.28, Math.sin(a) * 0.22], 0);
  }
  m.cyl(0.27, 0.22, "#d8432f", [0, 3.63, 0], 0.03, 18);
  m.box([0.24, 0.42, 0.06], "#6b4a33", [0, 0.44, 0.49], 0.01);
  return m;
}

/** The coast's scenery, and what is out on the water (which moves, so it is kept apart from the batches). */
export function coast(island: Island): { still: Model; afloat: Model } {
  const still = new Model();
  const afloat = new Model();
  const [W, D] = [island.width, island.depth];
  const rnd = seeded(77);
  // Boulders in groups along the waterline, a few out in the shallows.
  island
    .spots(0.8, (i) => 0.2 + hash(i, 7, 94) * 1.5)
    .forEach((o, i) => {
      if (drift(o.x * 0.21, o.z * 0.21, 13) < 0.26) return;
      const n = 1 + Math.floor(hash(i, 8, 94) * 3);
      for (let k = 0; k < n; k++) {
        const [x, z] = [o.x + (rnd() - 0.5) * 0.9, o.z + (rnd() - 0.5) * 0.9];
        stone(still, i * 3 + k, x, island.height(x, z) + 0.02, z, 0.18 + rnd() ** 2 * 0.75);
      }
    });
  const beach = island.spots(0.5, () => 1.9);
  /** The spot on the beach nearest a point off the island. */
  const near = (x: number, z: number) =>
    beach.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b));
  /** The spot on the southern beach at `x`: straight down from the town. */
  const south = (x: number) =>
    beach
      .filter((s) => s.z > D / 2 && s.x > 8 && s.x < W - 8)
      .reduce((a, b) => (Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b));
  // Driftwood on the sand.
  for (const [fx, fz, turn] of [
    [0.8, 1.3, 0.4],
    [1.3, 0.35, 1.9],
    [0.15, -0.3, 2.6],
  ] as const) {
    const s = near(W * fx, D * fz);
    const y = island.height(s.x, s.z);
    const log = still.cyl(0.085, 1.5, "#a3927c", [s.x, y + 0.06, s.z], 0.05, 8);
    log.rotation.set(Math.PI / 2 - 0.04, 0, turn);
    const limb = still.cyl(0.04, 0.5, "#978670", [s.x + 0.1, y + 0.08, s.z + 0.1], 0.02, 6);
    limb.rotation.set(0.9, turn, 0.5);
  }
  // The bathing huts look out over the southern beach, with their jetty and the boat beside them.
  const colors = ["#5f93b8", "#e0a84a", "#c9605a", "#7fa77a", "#e8dcc3"];
  colors.forEach((c, i) => {
    const s = south(W * 0.3 + i * 1.5);
    const h = hut(c, i);
    h.position.set(s.x, island.height(s.x, s.z - 1.15) + 0.12, s.z - 1.15);
    h.rotation.y = (hash(i, 9, 94) - 0.5) * 0.12;
    still.add(h);
  });
  const pier = south(W * 0.3 + 9.4);
  still.add(boardwalk(pier.x, pier.z + 3.0, 6.4, 0.95, 0, 0.1));
  still.add(boardwalk(pier.x, pier.z + 6.6, 1.0, 2.6, 0, 0.1));
  for (const s of [-1, 1]) still.cyl(0.05, 0.8, "#67482e", [pier.x + s * 1.2, -0.1, pier.z + 7.0], 0.05, 8);
  const row = south(W * 0.3 + 12.4);
  const boat = rowingBoat();
  // Drawn up on the beach: its keel lies in the sand.
  boat.position.set(row.x, island.height(row.x, row.z) + 0.13, row.z - 0.1);
  boat.rotation.set(0.05, 0.5, 0.24);
  still.add(boat);

  const light = lighthouse();
  light.position.set(-13, 0, D * 0.2);
  still.add(light);

  // Afloat: a buoy that rides the swell, and sails going their rounds.
  const buoy = new Model();
  buoy.cyl(0.2, 0.2, "#d8432f", [0, -0.06, 0], 0.17, 14);
  buoy.cyl(0.1, 0.5, "#d8432f", [0, 0.14, 0], 0.04, 10);
  nightGlow(buoy.ball(0.055, "#f4e6c0", [0, 0.68, 0]), "#ff7a5c");
  buoy.position.set(W + 9.5, WATER_LEVEL, D * 0.62);
  // Each moves as one piece: a batch of its own.
  buoy.userData.rigid = true;
  afloat.add(buoy);
  const boats = (
    [
      ["#fbf7ee", "#2f5f86", 1.0, 0, 15.5],
      ["#e9c9a0", "#8a3d34", 1.18, 2.4, 18.5],
      ["#f4efe6", "#f4efe6", 0.86, 4.3, 22],
    ] as const
  ).map(([sail, hull, size, start, out]) => {
    const b = sloop(sail, hull);
    b.scale.setScalar(size);
    b.userData.rigid = true;
    afloat.add(b);
    // Seen from above as they come round: how far out, on an oval past the coast.
    const at = (a: number): [number, number] => [
      W / 2 + Math.cos(a) * (W / 2 + out),
      D / 2 + Math.sin(a) * (D / 2 + out),
    ];
    return { b, start, at, speed: 0.0085 / size };
  });
  ticks.push((t) => {
    buoy.position.y = WATER_LEVEL + Math.sin(t * 1.3) * 0.035;
    buoy.rotation.set(Math.sin(t * 0.9) * 0.09, 0, Math.cos(t * 1.1) * 0.09);
    for (const { b, start, at, speed } of boats) {
      const a = start + t * speed;
      const [x, z] = at(a);
      const [nx, nz] = at(a + 0.02);
      b.position.set(x, WATER_LEVEL + Math.sin(t * 0.9 + start) * 0.03, z);
      b.rotation.set(
        Math.sin(t * 0.8 + start) * 0.025,
        Math.atan2(nx - x, nz - z),
        0.1 + Math.sin(t * 0.6 + start) * 0.035,
      );
    }
  });
  return { still, afloat };
}
