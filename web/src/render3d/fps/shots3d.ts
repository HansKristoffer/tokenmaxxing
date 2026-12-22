/**
 * What a shot leaves in the world: a streak along its way, a puff and a scatter of chips where it lands, a dark spot
 * that stays a while. All of it from pools of a fixed size, drawn as four instanced meshes, so a firefight costs what a
 * single shot does.
 */
import type { Stuff } from "@tokenmaxxing/core/fps/solids.ts";
import * as THREE from "three";

const TRACERS = 48;
const CHIPS = 720;
const MARKS = 120;
const PUFFS = 60;
/** How fast a streak goes, tiles a second: slower than a bullet, or nobody would see it. */
const TRACER_SPEED = 150;
const TRACER_LONG = 5;
const MARK_MS = 14_000;

type Met = Stuff | "person" | "sky";
/** What flies off each thing: its colours, how many bits, how lively. */
const CHIPS_OF: Record<Exclude<Met, "sky">, { colors: string[]; n: number; up: number; puff: string }> = {
  dirt: { colors: ["#6b5138", "#7d6244", "#5a7a3a"], n: 9, up: 2.6, puff: "#a08a68" },
  stone: { colors: ["#a8a196", "#8b857b", "#c5beb2"], n: 8, up: 2.2, puff: "#bdb7ac" },
  wood: { colors: ["#b98d63", "#8c5a35", "#d9b487"], n: 9, up: 2, puff: "#c9a67e" },
  metal: { colors: ["#ffd45a", "#fff2b0", "#ff9a3c"], n: 10, up: 3, puff: "#9aa3b0" },
  plaster: { colors: ["#f1ead8", "#d8cfb8", "#fbf7ef"], n: 8, up: 1.8, puff: "#efe8d8" },
  leaf: { colors: ["#4fa544", "#3f8f3a", "#7cc05a"], n: 9, up: 1.5, puff: "#7fae62" },
  water: { colors: ["#bfe8f7", "#8fd0ea"], n: 8, up: 3, puff: "#cfeefa" },
  // Nobody bleeds in this town: what comes out is what everyone is made of. Tokens.
  person: { colors: ["#ffd45a", "#ffb43a", "#fff2b0"], n: 12, up: 2.8, puff: "#ffe9a8" },
};

interface Tracer {
  from: THREE.Vector3;
  dir: THREE.Vector3;
  long: number;
  gone: number;
  on: boolean;
}
interface Chip {
  at: THREE.Vector3;
  v: THREE.Vector3;
  spin: number;
  size: number;
  left: number;
  life: number;
  floor: number;
}
interface Puff {
  at: THREE.Vector3;
  v: THREE.Vector3;
  left: number;
  life: number;
  size: number;
}

export class Shots3D {
  readonly group = new THREE.Group();
  private readonly tracers: THREE.InstancedMesh;
  private readonly chips: THREE.InstancedMesh;
  private readonly marks: THREE.InstancedMesh;
  private readonly puffs: THREE.InstancedMesh;
  private readonly tracer: Tracer[] = [];
  private readonly chip: Chip[] = [];
  private readonly puff: Puff[] = [];
  private readonly markAt: { born: number; m: THREE.Matrix4 }[] = [];
  private nextTracer = 0;
  private nextChip = 0;
  private nextPuff = 0;
  private nextMark = 0;

  constructor() {
    this.group.name = "shots";
    this.group.userData.live = true;
    this.group.userData.nopick = true;
    const pool = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(g, m, n);
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.userData.noBake = mesh.userData.live = true;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    this.tracers = pool(
      new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.6, 2, 1.1),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      TRACERS,
    );
    this.chips = pool(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      CHIPS,
    );
    this.puffs = pool(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.32, depthWrite: false }),
      PUFFS,
    );
    this.marks = pool(
      new THREE.CircleGeometry(1, 7),
      new THREE.MeshBasicMaterial({
        color: "#1b1712",
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      MARKS,
    );
    const zero = () => new THREE.Vector3();
    for (let i = 0; i < TRACERS; i++)
      this.tracer.push({ from: zero(), dir: zero(), long: 0, gone: 0, on: false });
    for (let i = 0; i < CHIPS; i++)
      this.chip.push({ at: zero(), v: zero(), spin: 0, size: 0, left: 0, life: 1, floor: 0 });
    for (let i = 0; i < PUFFS; i++) this.puff.push({ at: zero(), v: zero(), left: 0, life: 1, size: 0 });
    for (let i = 0; i < MARKS; i++)
      this.markAt.push({ born: Number.NEGATIVE_INFINITY, m: new THREE.Matrix4() });
    const white = new THREE.Color("#ffffff");
    for (let i = 0; i < CHIPS; i++) this.chips.setColorAt(i, white);
    for (let i = 0; i < PUFFS; i++) this.puffs.setColorAt(i, white);
  }

  /** A bullet from `from` to `to`, in the town's units. `streak`: draw its way (not for a knife). */
  shot(from: THREE.Vector3, to: THREE.Vector3, met: Met, now: number, streak: boolean): void {
    const dir = a.copy(to).sub(from);
    const long = dir.length();
    if (long < 1e-3) return;
    dir.divideScalar(long);
    if (streak && long > 1.5) {
      const t = this.tracer[this.nextTracer++ % TRACERS]!;
      t.from.copy(from);
      t.dir.copy(dir);
      t.long = long;
      t.gone = 0;
      t.on = true;
    }
    if (met === "sky") return;
    const kind = CHIPS_OF[met];
    for (let i = 0; i < kind.n; i++) {
      const n = this.nextChip++ % CHIPS;
      const c = this.chip[n]!;
      c.at.copy(to).addScaledVector(dir, -0.03);
      // Back the way it came, and every which way.
      c.v.copy(dir).multiplyScalar(-1.4 - Math.random() * 1.6);
      c.v.x += (Math.random() - 0.5) * 2.6;
      c.v.y += Math.random() * kind.up;
      c.v.z += (Math.random() - 0.5) * 2.6;
      c.spin = Math.random() * 12;
      c.size = 0.012 + Math.random() * 0.02;
      c.life = c.left = 0.35 + Math.random() * 0.45;
      c.floor = 0.01;
      this.chips.setColorAt(n, tone.set(kind.colors[i % kind.colors.length]!));
    }
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
    const p = this.nextPuff++ % PUFFS;
    const cloud = this.puff[p]!;
    cloud.at.copy(to).addScaledVector(dir, -0.06);
    cloud.v.copy(dir).multiplyScalar(-0.5).setY(0.35);
    cloud.life = cloud.left = 0.42;
    cloud.size = 0.07;
    this.puffs.setColorAt(p, tone.set(kind.puff));
    if (this.puffs.instanceColor) this.puffs.instanceColor.needsUpdate = true;
    if (met !== "person" && met !== "water" && met !== "leaf") this.mark(to, dir, now);
  }

  /** Bits every which way from `at`, in these colours: something came apart. `size` is a bit's, tiles. */
  burst(at: THREE.Vector3, colors: readonly string[], n: number, speed: number, size: number): void {
    for (let i = 0; i < n; i++) {
      const k = this.nextChip++ % CHIPS;
      const c = this.chip[k]!;
      const turn = Math.random() * Math.PI * 2;
      const up = Math.random();
      const out = speed * (0.3 + 0.7 * Math.random()) * Math.sqrt(1 - up * up * 0.8);
      c.at.copy(at);
      c.v.set(Math.sin(turn) * out, speed * (0.25 + 0.75 * up), Math.cos(turn) * out);
      c.spin = Math.random() * 12;
      c.size = size * (0.5 + Math.random());
      c.life = c.left = 0.6 + Math.random() * 0.8;
      c.floor = 0.01;
      this.chips.setColorAt(k, tone.set(colors[i % colors.length]!));
    }
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
  }

  /** A dark spot on what was hit. Which way that faces isn't known exactly: the nearest of six ways will do in a town of boxes. */
  private mark(at: THREE.Vector3, dir: THREE.Vector3, now: number): void {
    const x = at.x - Math.round(at.x * 1000) / 1000;
    const out = b.set(0, 0, 0);
    if (at.y < 0.012) out.set(0, 1, 0);
    else if (Math.abs(dir.x) > Math.abs(dir.z) + x) out.set(-Math.sign(dir.x), 0, 0);
    else out.set(0, 0, -Math.sign(dir.z));
    q.setFromUnitVectors(Z, out);
    const m = this.markAt[this.nextMark++ % MARKS]!;
    m.born = now;
    m.m.compose(c1.copy(at).addScaledVector(out, 0.006), q, c2.setScalar(0.022 + Math.random() * 0.012));
  }

  update(dt: number, now: number): void {
    let n = 0;
    for (const t of this.tracer) {
      if (!t.on) continue;
      t.gone += TRACER_SPEED * dt;
      const tail = Math.max(0, t.gone - TRACER_LONG);
      if (tail >= t.long) {
        t.on = false;
        continue;
      }
      const head = Math.min(t.long, t.gone);
      q.setFromUnitVectors(Z, t.dir);
      m4.compose(
        a.copy(t.from).addScaledVector(t.dir, tail),
        q,
        b.set(0.011, 0.011, Math.max(0.05, head - tail)),
      );
      this.tracers.setMatrixAt(n++, m4);
    }
    this.tracers.count = n;
    this.tracers.instanceMatrix.needsUpdate = true;

    // Chips keep their own place in the pool (their colour goes with it): the spent ones are drawn at no size.
    let any = false;
    this.chip.forEach((c, i) => {
      if (c.left <= 0) {
        if (c.size > 0) {
          c.size = 0;
          this.chips.setMatrixAt(i, NOTHING);
          any = true;
        }
        return;
      }
      any = true;
      c.left -= dt;
      c.v.y -= 11 * dt;
      c.at.addScaledVector(c.v, dt);
      if (c.at.y < c.floor) {
        c.at.y = c.floor;
        c.v.set(c.v.x * 0.45, -c.v.y * 0.3, c.v.z * 0.45);
      }
      const size = c.size * Math.min(1, (c.left / c.life) * 2.5);
      e.set(c.spin * c.left * 3, c.spin, c.spin * c.left * 2);
      m4.compose(c.at, q.setFromEuler(e), b.setScalar(Math.max(0, size)));
      this.chips.setMatrixAt(i, m4);
    });
    this.chips.count = any ? CHIPS : 0;
    if (any) this.chips.instanceMatrix.needsUpdate = true;

    any = false;
    this.puff.forEach((p, i) => {
      if (p.left <= 0) {
        this.puffs.setMatrixAt(i, NOTHING);
        return;
      }
      any = true;
      p.left -= dt;
      p.at.addScaledVector(p.v, dt);
      const k = 1 - Math.max(0, p.left) / p.life;
      m4.compose(p.at, q.identity(), b.setScalar(p.size * (0.5 + 1.9 * Math.sqrt(k)) * (1 - k * k)));
      this.puffs.setMatrixAt(i, m4);
    });
    this.puffs.count = any ? PUFFS : 0;
    if (any) this.puffs.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const m of this.markAt) if (now - m.born < MARK_MS) this.marks.setMatrixAt(n++, m.m);
    this.marks.count = n;
    this.marks.instanceMatrix.needsUpdate = n > 0;
  }

  dispose(): void {
    for (const m of [this.tracers, this.chips, this.puffs, this.marks]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
    this.group.removeFromParent();
  }
}

const Z = new THREE.Vector3(0, 0, 1);
const NOTHING = new THREE.Matrix4().makeScale(0, 0, 0);
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c1 = new THREE.Vector3();
const c2 = new THREE.Vector3();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const m4 = new THREE.Matrix4();
const tone = new THREE.Color();
