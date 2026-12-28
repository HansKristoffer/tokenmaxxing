/**
 * What one sees when somebody uses something in Nusantara Mini. Each use is a small show on the frame's clock: a bar
 * dips, a gong swings and rings run over the lake, smoke rises, a kite goes up and stays up. What was left as it is
 * (`stays`) is put back the way it stands for whoever comes later. What is heard is in `game/nusantara-sounds.ts`.
 */
import { NUSANTARA_MINI } from "@tokenmaxxing/core/districts/nusantara-mini.ts";
import * as THREE from "three";
import { BEAT_MS, INSTRUMENTS } from "../../game/gamelan.ts";
import { lightsNow } from "../../game/sky.ts";
import { onThing } from "../../game/things.ts";
import { serverNow } from "../../game/world.ts";
import { glow, seeded } from "../kit/kit.ts";
import type { LiveFrame } from "../rooms/rooms.ts";
import { puffMaterial } from "./life3d.ts";
import {
  cornerPaint,
  fused,
  isLean,
  type Kit,
  painted,
  picture,
  pole,
  toon,
  type V3,
} from "./nusantaramini3d-kit.ts";
import type { StruckSet } from "./nusantaramini3d-music.ts";
import { CITIES, CITY_Y } from "./nusantaramini3d-water.ts";
import {
  type Batik,
  batikPaint,
  clothPaint,
  gunungan,
  KELIR,
  kite,
  kurung,
  LAMPLIT,
  lampBehind,
  type Puppet,
  paperBox,
  puppet,
} from "./nusantaramini3d-yard.ts";
import { WATER_LEVEL } from "./terrain3d.ts";

/** The pieces that move, where the builder put them, in the quarter's own tiles. */
export interface Live {
  group: THREE.Object3D;
  gongs: THREE.Object3D[];
  bars: StruckSet;
  kettles: StruckSet;
  shakers: StruckSet;
  /** The first piece of each instrument in its set. */
  first: Record<"demung" | "saron" | "bonang" | "kenong" | "angklung-1" | "angklung-2", number>;
  kendang: THREE.Object3D;
  kentongan: THREE.Object3D;
  pestle: THREE.Object3D;
  angkot: THREE.Object3D;
  bowl: THREE.Object3D;
  bell: THREE.Object3D;
  dipped: THREE.Mesh;
  /** Papers of lanterns in the order they are lit, round the lake. `isMinded`: somebody always lights that one at dusk. */
  lanterns: { at: V3; size: number; isMinded: boolean }[];
  tins: V3[];
  flags: V3[];
  flames: THREE.Mesh[];
  /** Where things come from: the coals, the krupuk, the steam, the paddle, the vat, the trough, the reel, the screen. */
  from: Record<"coals" | "krupuk" | "pot" | "paddle" | "vat" | "trough" | "reel" | "screen", V3>;
  waterY: number;
}

const idOf = (name: string): string => `nusantara-mini.${name}`;
/** The middle of the hall, where the rings on the lake come from. */
const HALL: P2 = [13, 13];
type P2 = readonly [number, number];
/** 0 at its start to 1 when it is over; past that it is over. */
const share = (now: number, since: number, secs: number) => (now - since) / secs;
const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// MARK: Bits that fly

interface Bit {
  at: THREE.Vector3;
  way: THREE.Vector3;
  born: number;
  secs: number;
  size: number;
  /** How many times bigger it is at its end, how it falls (or, below zero, rises), its colour. */
  grows: number;
  falls: number;
  color: THREE.Color;
}
/** How many fly at once, crumbs and puffs each. */
const BITS = 72;
/** What flies about for a moment, crumbs or `isSmoke`: one draw, and none when nothing does. */
class Bits {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
  private all: Bit[] = [];
  private readonly at = new THREE.Matrix4();
  private readonly puff = new THREE.Color();
  constructor(private readonly isSmoke: boolean) {
    this.mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(
      new THREE.IcosahedronGeometry(1, isSmoke ? (isLean() ? 1 : 2) : 0),
      isSmoke ? puffMaterial() : toon("#ffffff").clone(),
      BITS,
    );
    if (!isSmoke) this.mesh.material.userData = {};
    this.mesh.userData.live = this.mesh.userData.plain = this.mesh.userData.noLamp = true;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  add(
    now: number,
    n: number,
    make: (rnd: () => number, i: number) => Omit<Bit, "born" | "color"> & { color?: string; after?: number },
  ): void {
    for (let i = 0; i < n; i++) {
      const { color = "#ffffff", after = 0, ...bit } = make(Math.random, i);
      this.all.push({ ...bit, color: new THREE.Color(color), born: now + after });
    }
    this.all = this.all.slice(-BITS);
  }
  update(now: number): void {
    this.all = this.all.filter((b) => now < b.born + b.secs);
    let n = 0;
    for (const b of this.all) {
      const t = now - b.born;
      if (t < 0) continue;
      const u = t / b.secs;
      const comes = Math.min(1, u * 8);
      // A crumb is gone by growing small, smoke by growing thin.
      const k = b.size * (1 + (b.grows - 1) * u) * (this.isSmoke ? 1 : comes * (1 - u ** 3));
      this.at.makeScale(k, k, k);
      this.at.setPosition(
        b.at.x + b.way.x * t,
        b.at.y + b.way.y * t - (b.falls * t * t) / 2,
        b.at.z + b.way.z * t,
      );
      this.mesh.setMatrixAt(n, this.at);
      this.mesh.setColorAt(
        n++,
        this.isSmoke ? this.puff.setRGB(comes * (1 - u) ** 1.4 * 0.7, (b.born * 7.3) % 1, 0) : b.color,
      );
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
const vec = ([x, y, z]: V3, dx = 0, dy = 0, dz = 0) => new THREE.Vector3(x + dx, y + dy, z + dz);

// MARK: The wayang

const PUPPET_PX = 256;
/** A puppet by itself on nothing, as wide as it is high: what stands before the lamp. */
function shadow(who: Puppet | "gunungan"): THREE.MeshBasicMaterial {
  const map = picture(
    `shadow|${who}`,
    PUPPET_PX,
    PUPPET_PX,
    (g) => {
      const foot = PUPPET_PX * 0.96;
      if (who === "gunungan") gunungan(g, PUPPET_PX / 2, foot, PUPPET_PX * 0.92, LAMPLIT);
      else puppet(g, who, PUPPET_PX * 0.46, foot, PUPPET_PX * 0.92, 1, LAMPLIT, who === "cakil" ? 0.2 : 0.08);
    },
    true,
  );
  // It writes no depth: what draws the edges of things would find the pane, and not the puppet on it.
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}
interface Actor {
  who: Puppet | "gunungan";
  high: number;
  /** Where it is `t` seconds in: along the screen, up, how it leans, and how far it is turned (1 to the right, -1 to the left). */
  path: (t: number) => { x: number; y?: number; lean?: number; way?: number };
}
const WALK = 5;
/** Comes on from `from`, stands at `to`, rocking as it talks, and is gone by the end. */
const walker =
  (from: number, to: number, starts: number, way: 1 | -1): Actor["path"] =>
  (t) => {
    const u = ease(clamp01((t - starts) / WALK));
    const isWalking = u < 1;
    return {
      x: from + (to - from) * u,
      y: isWalking ? Math.abs(Math.sin(t * 6)) * 0.03 : 0,
      lean: Math.sin(t * (isWalking ? 6 : 1.7) + starts) * 0.07,
      way,
    };
  };
const SHOW_SECS = 60;
const SCENES: readonly (readonly Actor[])[] = [
  // The gunungan spins, bows to either side, and is planted: the world begins, and two mountains frame it.
  [
    {
      who: "gunungan",
      high: 1.12,
      path: (t) => ({
        x: t < 9 ? Math.sin(t * 0.7) * 0.5 * (1 - t / 9) : 0,
        y: t < 9 ? 0.08 * Math.abs(Math.sin(t * 2)) : 0,
        lean: t < 9 ? Math.sin(t * 1.4) * 0.25 * (1 - t / 9) : Math.sin(t * 0.8) * 0.02,
        way: t < 7 ? Math.cos(t * 3.2) : 1,
      }),
    },
    { who: "satria", high: 0.86, path: walker(-1.9, -0.95, 14, 1) },
    { who: "satria", high: 0.86, path: walker(1.9, 0.95, 18, -1) },
  ],
  // The flower battle: Cakil leaps in from everywhere, the knight hardly moves.
  [
    { who: "gunungan", high: 0.9, path: () => ({ x: -1.12 }) },
    { who: "satria", high: 0.92, path: (t) => ({ x: -0.35, lean: Math.sin(t * 0.9) * 0.05, way: 1 }) },
    {
      who: "cakil",
      high: 0.92,
      path: (t) => {
        const round = t % 4;
        const leap = clamp01((round - 1.2) / 1.1);
        return {
          x: 0.95 - ease(leap) * 0.85 + ease(clamp01((round - 2.8) / 1.1)) * 0.85,
          y: Math.sin(leap * Math.PI) * 0.4,
          lean: Math.sin(t * 9) * 0.12 + leap * 0.3 * (round < 2.8 ? 1 : 0),
          way: -1,
        };
      },
    },
  ],
  // The clowns: Semar first, then his sons, each shorter of something.
  [
    { who: "gunungan", high: 0.9, path: () => ({ x: 1.12 }) },
    { who: "semar", high: 0.78, path: walker(-1.9, 0.45, 0, 1) },
    { who: "petruk", high: 0.98, path: walker(-1.9, -0.15, 3, 1) },
    { who: "petruk", high: 0.72, path: walker(-1.9, -0.65, 5, 1) },
    { who: "semar", high: 0.6, path: walker(-1.9, -1.1, 7, 1) },
  ],
];

/** The show before the screen: built the first time somebody asks for one. */
class Show {
  readonly group = new THREE.Group();
  private readonly paints = new Map<Actor["who"], THREE.MeshBasicMaterial>();
  private readonly lamp: THREE.MeshBasicMaterial;
  private cast: { actor: Actor; mesh: THREE.Mesh }[] = [];
  private since = Number.NEGATIVE_INFINITY;

  constructor() {
    const [w, h] = [840, 400];
    this.lamp = lampBehind(picture("cloth", w, h, (g) => clothPaint(g, true), true));
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(KELIR.w, KELIR.h), this.lamp);
    cloth.position.y = KELIR.h / 2;
    this.group.add(cloth);
    this.group.userData.live = true;
    this.group.visible = false;
  }
  start(scene: number, now: number): void {
    for (const { mesh } of this.cast) mesh.removeFromParent();
    this.cast = SCENES[scene]!.map((actor, i) => {
      let paint = this.paints.get(actor.who);
      if (!paint) {
        paint = shadow(actor.who);
        this.paints.set(actor.who, paint);
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.46, 0), paint);
      mesh.scale.setScalar(actor.high);
      mesh.position.z = 0.012 + i * 0.004;
      mesh.renderOrder = 2 + i;
      this.group.add(mesh);
      return { actor, mesh };
    });
    this.since = now;
    this.group.visible = true;
  }
  update(now: number, isCalm: boolean): void {
    if (!this.group.visible) return;
    const t = now - this.since;
    if (t > SHOW_SECS) {
      this.group.visible = false;
      return;
    }
    // An oil lamp is never quite still, and it is lit and put out.
    const flame = Math.min(1, t * 1.5, (SHOW_SECS - t) * 0.8);
    this.lamp.color.setScalar(
      (0.35 + 0.75 * flame) * (isCalm ? 1 : 1 + Math.sin(now * 11) * 0.012 + Math.sin(now * 5.3) * 0.02),
    );
    for (const { actor, mesh } of this.cast) {
      const { x, y = 0, lean = 0, way = 1 } = actor.path(t);
      // Whoever is past the frame's edge is behind the wing.
      mesh.visible = Math.abs(x) < KELIR.w / 2 - 0.16;
      mesh.position.x = x;
      mesh.position.y = 0.16 + y;
      mesh.rotation.z = lean;
      mesh.scale.x = actor.high * (Math.abs(way) < 0.08 ? 0.08 : way);
    }
  }
}

// MARK: The kite

/** How long a kite is up, and how long it takes to climb and to be wound in. */
const KITE_MS = 120_000;
const CLIMB_MS = 7_000;
/** Where it stands in the wind over the reel. */
const ALOFT: V3 = [3.2, 9.5, -5.5];

class Kite {
  readonly group = new THREE.Group();
  private readonly kinds = new Map<number, Kit>();
  private readonly line: THREE.Mesh;
  private kind = 0;
  private from = 0;
  private until = 0;
  private readonly at = new THREE.Vector3();
  private readonly reel: THREE.Vector3;

  constructor(reel: V3) {
    this.reel = new THREE.Vector3(...reel);
    const holder = new THREE.Group();
    this.line = pole(
      holder,
      [
        [0, 0, 0],
        [0, 0, 1],
      ],
      0.011,
      0.011,
      "#f4efe2",
      3,
    );
    this.line.castShadow = false;
    this.group.add(this.line);
    this.group.userData.live = true;
    this.group.visible = false;
  }
  /** Kite `kind` went up at `at`, on the server's clock; 0 winds in the one that is up. */
  set(kind: number, at: number): void {
    if (kind === 0) {
      this.until = Math.min(this.until, at + CLIMB_MS);
      return;
    }
    this.kind = kind;
    this.from = at;
    this.until = at + KITE_MS;
  }
  update(t: number, isCalm: boolean): boolean {
    const now = serverNow();
    const isUp = this.kind > 0 && now < this.until;
    this.group.visible = isUp;
    if (!isUp) return false;
    let shape = this.kinds.get(this.kind);
    if (!shape) {
      shape = fused(kite(this.kind));
      shape.scale.setScalar(this.kind === 2 ? 1.5 : 1.25);
      this.kinds.set(this.kind, shape);
      this.group.add(shape);
    }
    for (const [kind, s] of this.kinds) s.visible = kind === this.kind;
    const up = ease(clamp01(Math.min((now - this.from) / CLIMB_MS, (this.until - now) / CLIMB_MS)));
    const sway = isCalm ? 0 : up;
    this.at.set(
      this.reel.x + ALOFT[0] * up + Math.sin(t * 0.5) * 0.9 * sway,
      this.reel.y + ALOFT[1] * up + Math.sin(t * 0.83) * 0.4 * sway,
      this.reel.z + ALOFT[2] * up + Math.cos(t * 0.41) * 0.6 * sway,
    );
    shape.position.copy(this.at);
    // Its face to whoever holds the line, nose up, leaning as it swings.
    shape.rotation.set(-0.55, 0.5, Math.sin(t * 0.5 + 0.6) * 0.3 * sway);
    this.line.position.copy(this.reel);
    this.line.scale.set(1, 1, Math.max(0.01, this.at.distanceTo(this.reel)));
    this.line.up.set(0, 0, 1);
    this.line.lookAt(this.line.parent!.localToWorld(this.at.clone()));
    return true;
  }
}

// MARK: The rest of it

/** How long candles burn: until the sun is up, near enough. */
const CANDLE_MS = 8 * 3_600_000;
/** From one lantern to the next, and how long one takes to catch. */
const NEXT_SECS = 0.28;
const LANTERN_LAMP = 2.6;

/** Eight sparrows in the rice, and where they go when the tins jump. */
const SPARROWS = 8;
const FLIGHT_SECS = 6.5;
function sparrow(): THREE.BufferGeometry {
  // A body, a tail and two wings, nose to +z.
  const pos = [
    0, 0.05, 0.09, 0.035, 0.01, 0, -0.035, 0.01, 0, 0, 0.05, 0.09, 0, 0.055, -0.03, 0.035, 0.01, 0, 0, 0.05,
    0.09, -0.035, 0.01, 0, 0, 0.055, -0.03, 0, 0.055, -0.03, 0.03, 0.05, -0.11, -0.03, 0.05, -0.11, 0.02,
    0.045, 0.03, 0.12, 0.05, -0.02, 0.02, 0.045, -0.04, -0.02, 0.045, 0.03, -0.02, 0.045, -0.04, -0.12, 0.05,
    -0.02,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Rings on the lake: how many at once, how long one runs, and how far. */
const RINGS = 6;
const RING_SECS = 3.4;
const RING_REACH = 9;
/** Three people playing within this long of each other are an orchestra. */
const TOGETHER_SECS = 6;
const ORCHESTRA = 3;

const STRUCK_SECS = 0.32;
/** How much brighter a struck piece is, for a moment. */
const SHINE = 0.9;

export class NusantaraUses {
  private now = 0;
  private readonly off: (() => void)[] = [];
  /** When each was last used on this screen, on the frame's clock. */
  private readonly last = new Map<string, { at: number; way: number }>();
  private readonly bits = new Bits(false);
  private readonly smoke = new Bits(true);
  private show: Show | null = null;
  private readonly kite: Kite;
  private readonly restingKite = fused(kite(1));
  private readonly paper: { lit: THREE.InstancedMesh; out: THREE.InstancedMesh };
  private readonly lamps: THREE.PointLight[] = [];
  /** When the lanterns were lit, on the server's clock; and on the frame's, when I saw it done. */
  private litAt = 0;
  private lighting = Number.NEGATIVE_INFINITY;
  private lanternKey = "";
  private readonly cities: THREE.InstancedMesh;
  private readonly tins: THREE.InstancedMesh;
  private readonly birds: THREE.InstancedMesh;
  private readonly flags: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh;
  private readonly ripples: number[] = [];
  private readonly players = new Map<number | null, number>();
  private readonly struck: { set: StruckSet; i: number; at: number; kind: "bar" | "kettle" | "angklung" }[] =
    [];
  private cloth: Batik = "plain";
  private readonly orange: THREE.Mesh;
  private readonly cracker: THREE.Mesh;
  private readonly at = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly place = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly shine = new THREE.Color();

  constructor(private readonly live: Live) {
    const { group, from } = live;
    this.kite = new Kite(from.reel);
    this.restingKite.position.set(from.reel[0] + 0.05, 0.44, from.reel[2] + 0.26);
    this.restingKite.rotation.set(-0.35, 0.3, 0);
    this.restingKite.scale.setScalar(0.62);
    this.restingKite.userData.live = true;

    const box = paperBox();
    const paper = (mat: THREE.Material) => this.many(box, mat, live.lanterns.length);
    this.paper = { lit: paper(lampBehind(kurung(true))), out: paper(painted(kurung(false))) };
    if (!isLean())
      for (const { at, size } of live.lanterns) {
        const lamp = new THREE.PointLight("#ffc878", 0, 4.4);
        lamp.position.set(at[0], at[1] + 0.18 * size, at[2]);
        lamp.visible = false;
        lamp.userData.night = 0;
        this.lamps.push(lamp);
        group.add(lamp);
      }
    this.cities = this.many(new THREE.OctahedronGeometry(0.055), glow("#ffe2a0"), CITIES.length);
    this.cities.visible = false;
    this.tins = this.many(
      new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6),
      toon("#ffffff").clone(),
      live.tins.length,
    );
    live.tins.forEach(
      (_, i) => void this.tins.setColorAt(i, new THREE.Color(["#c9ced6", "#d8342c", "#3b7fc4"][i % 3]!)),
    );
    this.birds = this.many(sparrow(), toon("#7a5a3c").clone(), SPARROWS);
    (this.birds.material as THREE.Material).side = THREE.DoubleSide;
    this.flags = this.many(flag(), cornerPaint(), live.flags.length);
    this.rings = this.many(
      new THREE.RingGeometry(0.985, 1, isLean() ? 28 : 56).rotateX(-Math.PI / 2),
      // Light on the water and nothing else: an instance's colour is how much of it is left.
      new THREE.MeshBasicMaterial({
        color: "#dff0ee",
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
      RINGS,
    );
    this.rings.castShadow = false;
    this.rings.visible = false;
    const alone = (g: THREE.BufferGeometry, c: string) => {
      const m = new THREE.Mesh(g, toon(c));
      m.userData.live = m.userData.plain = true;
      m.visible = false;
      group.add(m);
      return m;
    };
    this.orange = alone(new THREE.IcosahedronGeometry(0.07, 1), "#f08a24");
    this.cracker = alone(new THREE.CylinderGeometry(0.15, 0.13, 0.05, 9), "#f9edcd");
    group.add(this.bits.mesh, this.smoke.mesh, this.kite.group, this.restingKite);
    this.listen();
  }

  private many(g: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(g, mat, n);
    m.userData.live = m.userData.plain = m.userData.noLamp = true;
    m.frustumCulled = false;
    m.castShadow = true;
    this.live.group.add(m);
    return m;
  }

  // MARK: Hearing of it

  private listen(): void {
    const { live, bits, smoke } = this;
    const on = (name: string, show: (way: number, who: number | null) => void) => {
      this.off.push(
        onThing(idOf(name), (way, who, isReplay) => {
          if (isReplay) return;
          this.last.set(name, { at: this.now, way });
          show(way, who);
        }),
      );
    };
    const strike = (name: keyof Live["first"], set: StruckSet, kind: "bar" | "kettle" | "angklung") =>
      on(name, (way) => {
        const i = live.first[name] + way;
        const before = this.struck.find((s) => s.set === set && s.i === i);
        if (before) before.at = this.now;
        else this.struck.push({ set, i, at: this.now, kind });
      });
    strike("demung", live.bars, "bar");
    strike("saron", live.bars, "bar");
    strike("bonang", live.kettles, "kettle");
    strike("kenong", live.kettles, "kettle");
    strike("angklung-1", live.shakers, "angklung");
    strike("angklung-2", live.shakers, "angklung");
    on("gong", (way) => this.ripple(way ? 1 : 3));
    on("kendang", () => {});
    for (const name of INSTRUMENTS)
      this.off.push(
        onThing(idOf(name), (_way, who, isReplay) => {
          if (!isReplay) this.players.set(who, this.now);
        }),
      );
    on("kelir", (scene) => {
      if (!this.show) {
        this.show = new Show();
        this.show.group.position.set(...live.from.screen);
        live.group.add(this.show.group);
      }
      this.show.start(scene, this.now);
    });
    on("lesung", () =>
      bits.add(this.now + 0.12, 7, (r) => ({
        at: vec(live.from.trough, (r() - 0.5) * 0.2),
        way: new THREE.Vector3((r() - 0.5) * 0.9, 0.9 + r() * 0.6, (r() - 0.5) * 0.9),
        secs: 0.6,
        size: 0.022,
        grows: 1,
        falls: 4,
        color: r() < 0.5 ? "#e2c77e" : "#f3ead0",
      })),
    );
    on("angkot", () => {});
    on("kentongan", () => {});
    on("becak-bell", () => {});
    on("sate", () => {
      smoke.add(this.now, 16, (r, i) => ({
        at: vec(live.from.coals, (r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.5),
        way: new THREE.Vector3(0.25 + r() * 0.35, 0.55 + r() * 0.4, -0.1 - r() * 0.25),
        after: i * 0.07,
        secs: 1.9 + r(),
        size: 0.11,
        grows: 3.4,
        falls: -0.05,
      }));
      bits.add(this.now, 9, (r, i) => ({
        at: vec(live.from.coals, (r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.5),
        way: new THREE.Vector3((r() - 0.5) * 0.6, 1.1 + r(), (r() - 0.5) * 0.6),
        after: i * 0.09,
        secs: 0.7,
        size: 0.014,
        grows: 0.4,
        falls: 1.6,
        color: "#ffb04a",
      }));
    });
    on("krupuk", () =>
      bits.add(this.now + 0.3, 14, (r) => ({
        at: vec(live.from.krupuk, 0, 0.6),
        way: new THREE.Vector3((r() - 0.5) * 1.6, r() * 1.1, (r() - 0.5) * 1.6),
        secs: 0.8,
        size: 0.024,
        grows: 0.8,
        falls: 4,
        color: "#f9edcd",
      })),
    );
    on("bakso", () => this.steam(live.from.pot, 7));
    on("jukung", () => this.drops(live.from.paddle, 6));
    on("tali", () => {});
    on("islands", () => {});
    const splash = () => this.drops(live.from.vat, 9);
    this.off.push(
      onThing(idOf("vat"), (way, _who, isReplay) => {
        this.dye((["plain", "indigo", "soga", "mengkudu"] as const)[way] ?? "plain");
        if (isReplay) return;
        this.last.set("vat", { at: this.now, way });
        splash();
      }),
      onThing(idOf("layangan"), (way, _who, _isReplay, at) => this.kite.set(way, at)),
    );
    for (const { id } of NUSANTARA_MINI.things)
      if (id.startsWith(idOf("lantern")))
        this.off.push(
          onThing(id, (way, _who, isReplay, at) => {
            // The last hand on any of them counts for them all.
            if (at < Math.abs(this.litAt)) return;
            this.litAt = way ? at : -at;
            this.lighting = isReplay ? Number.NEGATIVE_INFINITY : this.now;
          }),
        );
  }

  private ripple(n: number): void {
    for (let i = 0; i < n; i++) this.ripples.push(this.now + i * 0.55);
    while (this.ripples.length > RINGS) this.ripples.shift();
  }
  private steam(at: V3, n: number): void {
    this.smoke.add(this.now, n, (r, i) => ({
      at: vec(at, (r() - 0.5) * 0.12),
      way: new THREE.Vector3((r() - 0.5) * 0.15, 0.4 + r() * 0.2, (r() - 0.5) * 0.15),
      after: i * 0.1,
      secs: 1.3,
      size: 0.08,
      grows: 2.4,
      falls: 0,
    }));
  }
  private drops(at: V3, n: number): void {
    this.bits.add(this.now, n, (r) => ({
      at: vec(at),
      way: new THREE.Vector3((r() - 0.5) * 0.9, 1.2 + r() * 0.6, (r() - 0.5) * 0.9),
      secs: 0.65,
      size: 0.026,
      grows: 0.7,
      falls: 5,
      color: "#bfe0ea",
    }));
  }
  private dye(kind: Batik): void {
    this.cloth = kind;
    const mat = this.live.dipped.material as THREE.MeshToonMaterial;
    mat.map = batikPaint(kind);
    mat.color.set("#ffffff");
    mat.needsUpdate = true;
  }

  // MARK: Every frame

  update(f: LiveFrame): void {
    this.now = f.t;
    const k = f.calm ? 0 : 1;
    this.music(f, k);
    this.kitchen(f, k);
    this.lanterns(f, k);
    this.birdsAndTins(f, k);
    this.lake(f, k);
    this.show?.update(f.t, f.calm);
    this.restingKite.visible = !this.kite.update(f.t, f.calm);
    this.bits.update(f.t);
    this.smoke.update(f.t);
    // The red and white, in whatever wind there is.
    this.live.flags.forEach(([x, y, z], i) => {
      this.euler.set(0, -0.4 + Math.sin(f.t * 2.4 + i * 2) * 0.25 * k, 0);
      this.put(this.flags, i, x, y, z, 1);
    });
  }

  /** Seconds since `name` was last used here. */
  private since(name: string): number {
    return this.now - (this.last.get(name)?.at ?? Number.NEGATIVE_INFINITY);
  }
  private put(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, size: number): void {
    this.at.compose(this.place.set(x, y, z), this.turn.setFromEuler(this.euler), this.size.setScalar(size));
    m.setMatrixAt(i, this.at);
    m.instanceMatrix.needsUpdate = true;
  }

  private music(f: LiveFrame, k: number): void {
    const { live } = this;
    for (let n = this.struck.length - 1; n >= 0; n--) {
      const s = this.struck[n]!;
      const secs = s.kind === "angklung" ? 0.75 : STRUCK_SECS;
      const u = share(f.t, s.at, secs);
      const left = Math.max(0, 1 - u);
      if (s.kind === "angklung") s.set.move(s.i, 0, 0, Math.sin((f.t - s.at) * 82) * 0.13 * left * k);
      else s.set.move(s.i, (s.kind === "bar" ? -0.45 : 0.16) * Math.sin(Math.min(1, u) * Math.PI) * k);
      s.set.shine(s.i, 1 + SHINE * left * left);
      if (u >= 1) this.struck.splice(n, 1);
    }
    const gong = this.last.get("gong");
    live.gongs.forEach((g, i) => {
      const t = gong?.way === i ? f.t - gong.at : Number.POSITIVE_INFINITY;
      g.rotation.x = t < 9 ? -Math.sin(t * 3.1) * 0.24 * Math.exp(-t / 2.2) * k : 0;
    });
    const drum = this.since("kendang");
    live.kendang.position.y = drum < 0.2 ? Math.sin((drum / 0.2) * Math.PI) * 0.03 * k : 0;
    const log = this.since("kentongan");
    live.kentongan.rotation.z =
      log < 5 ? Math.sin(log * 7) * 0.16 * Math.exp(-Math.max(0, log - 2.4)) * k : 0;
    // The pestle is lifted, and falls.
    const lift = this.since("lesung");
    const up = lift < 0.12 ? 0 : clamp01((lift - 0.12) / 0.5);
    live.pestle.position.y =
      live.from.trough[1] + (lift < 0.12 ? 0.35 * (1 - lift / 0.12) : 0.14 * Math.sin(up * Math.PI)) * k;
    // The minibus dances for as long as its tune is.
    const ride = this.since("angkot");
    const isDancing = ride < 7.5 && k > 0;
    const beat = (ride * Math.PI) / 0.47;
    live.angkot.position.y = isDancing ? Math.abs(Math.sin(beat)) * 0.07 : 0;
    live.angkot.rotation.x = isDancing ? Math.sin(beat) * 0.045 : 0;
    // Three at it and the lake answers, a ring on every other beat.
    for (const [who, at] of this.players) if (f.t - at > TOGETHER_SECS) this.players.delete(who);
    if (this.players.size >= ORCHESTRA && f.t - (this.ripples.at(-1) ?? 0) > (BEAT_MS * 2) / 1000)
      this.ripple(1);
  }

  private kitchen(f: LiveFrame, k: number): void {
    const { live } = this;
    const bowl = this.since("bakso");
    live.bowl.rotation.z = bowl < 0.9 ? Math.sin(bowl * 60) * 0.12 * (1 - bowl / 0.9) * k : 0;
    const bell = this.since("becak-bell");
    live.bell.rotation.z = bell < 1 ? Math.sin(bell * 70) * 0.5 * (1 - bell) * k : 0;
    // A krupuk goes up, is bitten twice, and is gone.
    const bite = this.since("krupuk");
    this.cracker.visible = bite < 0.75;
    if (this.cracker.visible) {
      const [x, y, z] = live.from.krupuk;
      this.cracker.position.set(x, y + 0.6 * ease(clamp01(bite / 0.25)), z);
      this.cracker.rotation.set(1.2, bite * 3, 0);
      this.cracker.scale.setScalar(bite < 0.35 ? 1 : bite < 0.55 ? 0.62 : 0.3);
    }
    // An orange comes ashore on the blade of a paddle.
    const sold = this.since("jukung") / 1.3;
    this.orange.visible = sold < 1;
    if (this.orange.visible) {
      const [x, y, z] = live.from.paddle;
      this.orange.position.set(x - sold * 0.75, y + 0.15 + Math.sin(sold * Math.PI) * 0.85, z - sold * 0.1);
      this.orange.rotation.set(sold * 7, sold * 4, 0);
    }
    // Up out of the vat, wet; and indigo is green until the air has got at it.
    const dip = this.since("vat");
    const mat = live.dipped.material as THREE.MeshToonMaterial;
    const wet = clamp01(dip / 0.8);
    live.dipped.scale.y = 0.25 + 0.75 * ease(wet);
    live.dipped.rotation.x =
      (Math.sin(f.t * 1.1) * 0.05 + (dip < 3 ? Math.sin(dip * 8) * 0.14 * (1 - dip / 3) : 0)) * k;
    if (this.cloth === "indigo" && dip < 4)
      mat.color.setRGB(1, 1.9 - 0.9 * clamp01(dip / 3.5), 0.45 + 0.55 * clamp01(dip / 3.5));
    else mat.color.setRGB(1, 1, 1);
  }

  private lanterns(f: LiveFrame, k: number): void {
    const { live, paper } = this;
    const glowing = lightsNow(f.now);
    const isLit = this.litAt > 0 && serverNow() - this.litAt < CANDLE_MS;
    const isSwaying = this.players.size >= ORCHESTRA;
    const states = live.lanterns.map(({ isMinded }, i) => {
      const own = isLit && f.t > this.lighting + i * NEXT_SECS;
      return own || (isMinded && glowing > 0.35);
    });
    for (const [i, lamp] of this.lamps.entries()) {
      lamp.userData.night = states[i] ? LANTERN_LAMP : 0;
      lamp.intensity = lamp.userData.night * glowing;
      lamp.visible = lamp.intensity > 0;
    }
    for (const flame of live.flames) flame.visible = glowing > 0.35;
    // Still lanterns are put down once and left.
    const key = `${states.map(Number).join("")}${isSwaying && k ? f.t : ""}`;
    if (key === this.lanternKey) return;
    this.lanternKey = key;
    let [lit, out] = [0, 0];
    live.lanterns.forEach(({ at: [x, y, z], size }, i) => {
      this.euler.set(0, 0, isSwaying ? Math.sin(f.t * 2.2 + i) * 0.06 * k : 0);
      if (states[i]) this.put(paper.lit, lit++, x, y, z, size);
      else this.put(paper.out, out++, x, y, z, size);
    });
    paper.lit.count = lit;
    paper.out.count = out;
    paper.lit.visible = lit > 0;
    paper.out.visible = out > 0;
  }

  private birdsAndTins(f: LiveFrame, k: number): void {
    const pulled = this.since("tali");
    this.live.tins.forEach(([x, y, z], i) => {
      const jump = pulled < 1.4 ? Math.sin(pulled * 26 - i) * (1 - pulled / 1.4) * k : 0;
      this.euler.set(jump * 0.7, i, jump);
      this.put(this.tins, i, x, y + Math.abs(jump) * 0.09, z, 1);
    });
    const u = clamp01(pulled / FLIGHT_SECS);
    const rnd = seeded(5);
    for (let i = 0; i < SPARROWS; i++) {
      // Each has its own place in the rice, and goes round once, high, before it dares to come back to it.
      const [hx, hz, turn, wide] = [20.6 + rnd() * 3, 9.5 + rnd() * 5, rnd() * 6.28, 2.2 + rnd() * 1.6];
      const away = Math.sin(u * Math.PI) ** 0.7 * k;
      const a = turn + u * Math.PI * 2;
      const isAloft = u > 0 && u < 1 && k > 0;
      const y =
        (hz < 11 ? 0.88 : hz < 14 ? 0.72 : 0.56) +
        away * (2.4 + (i % 3) * 0.5) +
        (isAloft ? Math.sin(f.t * 21 + i) * 0.06 : 0);
      const peck = isAloft ? 0 : Math.max(0, Math.sin(f.t * 0.9 + i * 2.1) - 0.8) * 2.4 * k;
      this.euler.set(peck, isAloft ? -a : turn, isAloft ? Math.sin(f.t * 25 + i) * 0.5 : 0);
      this.put(
        this.birds,
        i,
        hx + (Math.cos(a) - Math.cos(turn)) * wide * (u < 1 ? 1 : 0),
        y,
        hz + (Math.sin(a) - Math.sin(turn)) * wide * (u < 1 ? 1 : 0),
        1.25,
      );
    }
  }

  private lake(f: LiveFrame, k: number): void {
    let n = 0;
    const light = 0.5 - 0.38 * lightsNow(f.now);
    // On Medium the bridges and the sand are a hair over the water, and a ring runs under them.
    const lift = isLean() ? 0.002 : 0.012;
    for (const born of this.ripples) {
      const u = share(f.t, born, RING_SECS);
      if (u < 0 || u > 1 || !k) continue;
      // It runs out from the hall and grows thin.
      const r = 4.2 + RING_REACH * u;
      this.at.makeScale(r, 1, r * 0.86).setPosition(HALL[0], this.live.waterY + lift, HALL[1] + 1.5);
      this.rings.setMatrixAt(n, this.at);
      this.rings.setColorAt(n++, this.shine.setScalar(light * Math.min(1, u * 6) * (1 - u)));
    }
    this.rings.count = n;
    this.rings.visible = n > 0;
    if (n) this.rings.instanceMatrix.needsUpdate = this.rings.instanceColor!.needsUpdate = true;
    while (this.ripples.length && f.t > this.ripples[0]! + RING_SECS) this.ripples.shift();
    // From Sabang to Merauke, a light at a time; they burn a while together and go out as they came.
    const sail = this.since("islands");
    const [LEG, STAY] = [0.22, 9];
    this.cities.visible = sail < CITIES.length * LEG * 2 + STAY;
    if (!this.cities.visible) return;
    this.euler.set(0, 0, 0);
    CITIES.forEach(([x, z], i) => {
      const on = clamp01((sail - i * LEG) * 6) * clamp01((i * LEG + STAY + CITIES.length * LEG - sail) * 3);
      const pop = 1 + 1.2 * Math.max(0, 1 - Math.abs(sail - i * LEG - 0.12) * 5);
      this.put(this.cities, i, x, CITY_Y + this.live.waterY - WATER_LEVEL, z, Math.max(0.001, on * pop));
    });
  }

  dispose(): void {
    for (const off of this.off) off();
  }
}
/** Sang merah putih, a hand's breadth of it, flying along +x from its pole. */
function flag(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const both = (y0: number, y1: number, c: string) => {
    const { r, g, b } = new THREE.Color(c);
    const quad = [
      [0, y0],
      [0.42, y0],
      [0.42, y1],
      [0, y0],
      [0.42, y1],
      [0, y1],
    ] as const;
    for (const face of [quad, [...quad].reverse()])
      for (const [x, y] of face) {
        pos.push(x, y, 0);
        col.push(r, g, b);
      }
  };
  both(0.13, 0.26, "#d8242c");
  both(0, 0.13, "#ffffff");
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}
