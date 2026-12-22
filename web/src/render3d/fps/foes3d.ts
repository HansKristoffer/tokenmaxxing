/**
 * A breakout in the town: the raid's own sculptures (`dungeon/bossvox.ts`), let out and life size. The boss comes up
 * through the ground at its gate, stamps about, draws back before it strikes and shows on the grass how far a blow will
 * reach; its robots run round it, and orbs hang in the air long enough to step aside. Beaten it reels, runs home with its
 * arms in the air and is pulled in at the gate. All of it is drawn from `live.foes`, for those who fight it and for
 * whoever walks by.
 */
import {
  BOSS_SCALE,
  type Breakout,
  EMERGE_MS,
  HOME_MS,
  isLeaving,
  MINION_FALL_MS,
  ORB,
  REEL_MS,
  SLAM_MS,
  STRIKE_AT,
  VOLLEY_MS,
  waysOf,
} from "@tokenmaxxing/core/fps/breakout.ts";
import { gateOf } from "@tokenmaxxing/core/fps/breakout-sim.ts";
import * as THREE from "three";
import type { Foe } from "../../fps/foes.ts";
import { live } from "../../fps/live.ts";
import { sounds } from "../../fps/sound.ts";
import { world } from "../../game/world.ts";
import { buildBoss, flash, type Sculpt } from "../dungeon/bossvox.ts";
import { Minions } from "../dungeon/minions.ts";
import { disposeObject } from "../engine/dispose.ts";
import type { Overlay } from "../engine/overlay.ts";
import type { Shots3D } from "./shots3d.ts";

/** What each boss is made of, for its orbs, the ring under a blow and the bits that fly. */
const GLOW: Record<string, readonly [orb: string, ring: string]> = {
  "rate-limit": ["#ffb43a", "#ff7a2e"],
  "context-window": ["#58d4ff", "#3fa0ff"],
  "merge-conflict": ["#ff5a78", "#ff3d5a"],
  hallucination: ["#c77bff", "#9a4dff"],
  invoice: ["#7dffa0", "#39d06a"],
};
const glowOf = (boss: string) => GLOW[boss] ?? GLOW["rate-limit"]!;
const MINION_ORB = "#9dff8a";
const TOKENS = ["#ffd45a", "#ffb43a", "#fff2b0"];
const EARTH = ["#6b5138", "#7d6244", "#5a7a3a"];
const SCRAP = ["#aeb6c2", "#5b6472", "#ffd35c", "#9dff8a"];

const ORBS = 80;
/** Tiles between two of its steps, and how long a hit shows on it. */
const STRIDE = 1.5;
const HURT_MS = 260;
const FLASH_MS = 45;
/** Hit all the time, it flashes only so often: or it would be a lamp. */
const FLASH_EVERY_MS = 170;
const WAVE_MS = 420;
const BLINK_MS = 320;
/** Arms up, some of the sculptures lean back (radians): made good when it runs, or it would fall over its own heels. */
const LEANS_BACK: Record<string, number> = { "rate-limit": 0.18, "context-window": 0.12, invoice: 0.35 };
/** From where it stands at its gate to the light in it: this far on, and up. */
const PORTAL = { in: 1.3, up: 0.85 };
/** From here the ground is felt to shake, tiles. */
const QUAKE_REACH = 16;

const ease = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** How hard something at (x, z) shakes the eye. */
function shake(x: number, z: number, hard: number): void {
  const far = Math.hypot(x - live.eye.x, z - live.eye.z);
  live.quake = Math.min(1, live.quake + hard * Math.max(0, 1 - far / QUAKE_REACH));
}

const additive = (color: string, opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

/** The boss, for as long as there is one. */
class Boss3D {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly sculpt: Sculpt;
  /** Under a blow: how far it will reach, and how soon. */
  private readonly rim: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly disc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly wave: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly tag: HTMLDivElement;
  private readonly bar: HTMLElement;
  private readonly at = new THREE.Vector3();
  private strides = 0;
  private struckAt = Number.NEGATIVE_INFINITY;
  private hasStruck = false;
  private hasThrown = false;
  private hasGoneIn = false;
  private flashedAt = Number.NEGATIVE_INFINITY;
  private isFlashed = false;
  private blinked = Number.NEGATIVE_INFINITY;
  private act = "";

  constructor(
    readonly id: string,
    name: string,
    emoji: string,
    private readonly overlay: Overlay,
  ) {
    const [, ring] = glowOf(id);
    this.sculpt = buildBoss(id);
    this.body.scale.setScalar(BOSS_SCALE);
    // It turns first and leans then: whichever way it faces, forwards is forwards.
    this.body.rotation.order = "YXZ";
    this.body.add(this.sculpt.root);
    this.rim = new THREE.Mesh(
      new THREE.RingGeometry(0.965, 1, 64).rotateX(-Math.PI / 2),
      additive(ring, 0.9),
    );
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), additive(ring, 0.3));
    this.wave = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.045, 6, 56).rotateX(-Math.PI / 2),
      additive(ring, 0.8),
    );
    for (const [i, m] of [this.disc, this.rim, this.wave].entries()) {
      m.position.y = 0.05 + i * 0.012;
      m.renderOrder = 4;
      m.visible = false;
    }
    this.group.add(this.body, this.disc, this.rim, this.wave);
    this.group.traverse((o) => {
      o.userData.live = o.userData.noBlock = o.userData.nopick = true;
      const m = o as THREE.Mesh;
      if (m.isMesh && m.parent !== this.group) m.castShadow = !m.userData.glass;
    });
    this.tag = overlay.make("fps-tag");
    this.tag.style.setProperty("--team", ring);
    this.tag.append(`${emoji} ${name}`);
    this.bar = document.createElement("i");
    this.bar.style.cssText = "display:block;height:4px;margin:1px 0 3px;border-radius:2px;background:#ff5a4a";
    this.tag.append(this.bar);
  }

  update(
    foe: Foe,
    now: number,
    dt: number,
    offset: readonly [number, number],
    camera: THREE.Camera,
    isEye: boolean,
    shots: Shots3D,
  ): void {
    const { group, body } = this;
    const [x, z] = [foe.x + offset[0], foe.z + offset[1]];
    const tall = this.sculpt.height * BOSS_SCALE;
    if (foe.act !== this.act) {
      this.act = foe.act;
      this.hasStruck = this.hasThrown = false;
      if (foe.act === "rise" || foe.act === "slam") sounds.roar(foe, foe.act === "rise" ? 0.85 : 1.15);
      if (foe.act === "reel") this.reel(foe, x, z, tall, shots);
    }
    if (foe.blinkedAt !== this.blinked) {
      this.blinked = foe.blinkedAt;
      if (Number.isFinite(foe.blinkedAt)) {
        for (const [bx, bz] of [
          [group.position.x, group.position.z],
          [x, z],
        ] as const)
          shots.burst(this.at.set(bx, tall * 0.45, bz), [glowOf(this.id)[0], "#ffffff"], 34, 4.5, 0.06);
        sounds.blink(foe);
      }
    }
    group.position.set(x, 0, z);
    body.rotation.y = foe.yaw;

    const up = foe.act === "rise" ? ease(foe.since / EMERGE_MS) : 1;
    const reel = foe.act === "reel" ? Math.min(1, foe.since / REEL_MS) : 0;
    const home = foe.act === "home" ? Math.min(1, foe.since / HOME_MS) : 0;
    const isBeaten = foe.hp <= 0;
    const runs = foe.act === "flee" ? 1 : 0;
    this.rise(foe, up, tall, dt, shots);
    // It leans into every step, and comes down hard.
    // Running it takes longer ones, or it would be all feet.
    const step = (foe.speed * dt) / 1000 / (STRIDE * Math.max(1, foe.speed / 4));
    this.strides += step;
    const { strides } = this;
    if (Math.floor(strides) !== Math.floor(strides - step) && (foe.act === "walk" || runs)) {
      shake(foe.x, foe.z, 0.28);
      sounds.stomp(foe, 0.6);
    }
    const going = Math.min(1, foe.speed / 1.2);
    const hop = isBeaten ? 0.34 : 0.13;
    body.position.y = -(1 - up) * (tall + 0.15) + Math.abs(Math.sin(strides * Math.PI)) * hop * going;
    body.rotation.z =
      Math.sin(strides * Math.PI) * (runs && isBeaten ? 0.09 : 0.055) * going +
      Math.sin(foe.since / 75) * 0.12 * Math.sin(reel * Math.PI);
    // Head first, away from you.
    body.rotation.x = runs && isBeaten ? 0.24 * going + (LEANS_BACK[this.id] ?? 0) : 0;
    if (runs && isBeaten && Math.random() < dt / 90)
      shots.burst(this.at.set(x, tall * (0.3 + Math.random() * 0.4), z), TOKENS, 4, 3, 0.07);

    const blink = Math.min(1, (now - foe.blinkedAt) / BLINK_MS);
    body.scale.set(BOSS_SCALE * ease(blink), BOSS_SCALE * (2 - ease(blink)), BOSS_SCALE * ease(blink));
    if (home > 0) this.goIn(foe, home, x, z, shots);

    const attack = this.strike(foe, now, shots);
    const sinceHit = now - foe.hitAt;
    this.sculpt.update({
      t: now / 1000,
      hurt: reel > 0 ? 1 - reel * 0.6 : Math.max(0, 1 - sinceHit / HURT_MS),
      // Its arms over its head, shaking, as if about to throw something it no longer has.
      attack: isBeaten && (runs || home > 0) ? 0.42 + 0.07 * Math.sin(now / 55) : attack,
      // Its knees go, and it catches itself.
      fall: Math.sin(reel * Math.PI) * 0.24,
    });
    if (sinceHit < FLASH_MS && now - this.flashedAt > FLASH_EVERY_MS) this.flashedAt = foe.hitAt;
    const isLit = !isLeaving(foe.act) && now - this.flashedAt < FLASH_MS;
    if (isLit !== this.isFlashed) {
      this.isFlashed = isLit;
      flash(this.sculpt.root, isLit);
    }

    const isShown = !isEye && !isLeaving(foe.act) && up > 0.4;
    this.tag.style.display = isShown ? "" : "none";
    if (!isShown) return;
    this.bar.style.width = `${foe.hp * 100}%`;
    this.overlay.place(this.tag, this.at.set(x, tall * up + 0.45, z), camera);
  }

  /** Up through the lawn: earth flies while it comes. */
  private rise(foe: Foe, up: number, tall: number, dt: number, shots: Shots3D): void {
    if (foe.act !== "rise" || up > 0.97) return;
    shake(foe.x, foe.z, (0.9 * dt) / 180);
    if (Math.random() > dt / 45) return;
    const turn = Math.random() * Math.PI * 2;
    const { x, z } = this.group.position;
    this.at.set(x + Math.sin(turn) * 1.1, 0.1, z + Math.cos(turn) * 1.1);
    shots.burst(this.at, EARTH, 7, 3 + tall * 0.4, 0.07);
  }

  /** How far through a swing or a throw it is, as the sculpture counts it: below nought at rest. */
  private strike(foe: Foe, now: number, shots: Shots3D): number {
    const reach = waysOf(this.id).slamR;
    const isSlam = foe.act === "slam";
    const done = isSlam ? foe.since / SLAM_MS : foe.act === "volley" ? foe.since / VOLLEY_MS : -1;
    const isComing = isSlam && done < STRIKE_AT;
    this.rim.visible = this.disc.visible = isComing;
    if (isComing) {
      // Full when it lands: the time left can be read off the grass.
      const near = done / STRIKE_AT;
      this.rim.scale.set(reach, 1, reach);
      this.disc.scale.set(reach * near, 1, reach * near);
      this.rim.material.opacity = 0.55 + 0.4 * near;
    }
    if (isSlam && done >= STRIKE_AT && !this.hasStruck) {
      this.hasStruck = true;
      this.struckAt = now;
      shake(foe.x, foe.z, 1);
      sounds.slam(foe);
      const { x, z } = this.group.position;
      for (let i = 0; i < 14; i++) {
        const turn = (i / 14) * Math.PI * 2;
        this.at.set(x + Math.sin(turn) * reach * 0.6, 0.08, z + Math.cos(turn) * reach * 0.6);
        shots.burst(this.at, EARTH, 6, 4, 0.05);
      }
    }
    if (foe.act === "volley" && done >= STRIKE_AT && !this.hasThrown) {
      this.hasThrown = true;
      sounds.volley(foe);
    }
    const spread = (now - this.struckAt) / WAVE_MS;
    this.wave.visible = spread < 1;
    if (spread < 1) {
      const r = reach * (0.25 + 0.85 * ease(spread));
      this.wave.scale.set(r, 1 + 3 * (1 - spread), r);
      this.wave.material.opacity = 0.85 * (1 - spread);
    }
    return done > 1 ? -1 : done;
  }

  /** Beaten: out of it comes everything it ever charged for. */
  private reel(foe: Foe, x: number, z: number, tall: number, shots: Shots3D): void {
    shake(foe.x, foe.z, 1);
    sounds.roar(foe, 1.4);
    sounds.slam(foe);
    for (let i = 0; i < 9; i++) {
      const [ax, az] = [Math.random() - 0.5, Math.random() - 0.5];
      this.at.set(x + ax * 2, tall * (0.25 + Math.random() * 0.55), z + az);
      shots.burst(this.at, TOKENS, 22, 7, 0.075);
    }
  }

  /** In at the gate, as water goes down a drain: long, thin, turning, and gone with a bang. */
  private goIn(foe: Foe, home: number, x: number, z: number, shots: Shots3D): void {
    const { group, body } = this;
    const k = home * home;
    group.position.z = z - PORTAL.in * Math.min(1, home * 1.6);
    body.position.y = PORTAL.up * k;
    body.rotation.z += k * k * 5;
    body.scale.x *= 1 - k;
    body.scale.z *= 1 - k;
    body.scale.y *= (1 - k) * (1 + 0.45 * Math.sin(home * Math.PI));
    if (home < 0.8 || this.hasGoneIn) return;
    this.hasGoneIn = true;
    shake(foe.x, foe.z, 1);
    sounds.blink(foe);
    sounds.slam(foe);
    this.at.set(x, PORTAL.up, z - PORTAL.in);
    shots.burst(this.at, [glowOf(this.id)[0], "#ffffff"], 60, 6, 0.07);
    shots.burst(this.at, EARTH, 24, 4, 0.06);
  }

  dispose(): void {
    if (this.isFlashed) flash(this.sculpt.root, false);
    this.group.removeFromParent();
    disposeObject(this.group);
    this.tag.remove();
  }
}

export class Foes3D {
  readonly group = new THREE.Group();
  private boss: Boss3D | null = null;
  private minions: Minions | null = null;
  private readonly orbs: THREE.InstancedMesh;
  private readonly halos: THREE.InstancedMesh;
  private readonly gate: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  /** Robots last seen, to know one that is gone. */
  private readonly standing = new Map<number, { x: number; z: number; fell: boolean }>();
  private rumbledAt = 0;
  private readonly at = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly tone = new THREE.Color();

  constructor(private readonly overlay: Overlay) {
    this.group.name = "foes";
    this.group.userData.live = this.group.userData.nopick = true;
    const pool = (g: THREE.BufferGeometry, m: THREE.Material): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(g, m, ORBS);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.live = mesh.userData.noBake = mesh.userData.noBlock = true;
      for (let i = 0; i < ORBS; i++) mesh.setColorAt(i, this.tone.set("#ffffff"));
      this.group.add(mesh);
      return mesh;
    };
    this.orbs = pool(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    this.halos = pool(new THREE.IcosahedronGeometry(1, 1), additive("#ffffff", 0.28));
    this.halos.renderOrder = 5;
    this.gate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.25, 9, 24, 1, true).translate(0, 4.5, 0),
      additive("#ff4a3a", 0.3),
    );
    this.gate.userData.live = this.gate.userData.noBlock = true;
    this.gate.renderOrder = 4;
    this.gate.visible = false;
    this.group.add(this.gate);
  }

  /** `offset` takes the arena's tiles to the town's units. `isEye`: in first person. */
  update(
    breakout: Breakout | null,
    now: number,
    dt: number,
    offset: readonly [number, number],
    camera: THREE.Camera,
    isEye: boolean,
    shots: Shots3D,
  ): void {
    let boss: Foe | null = null;
    const robots: Foe[] = [];
    for (const f of live.foes.values()) {
      if (f.kind === "boss") boss = f;
      else robots.push(f);
    }
    // The gate is lit for whatever is about to come out of it, or running for it.
    this.rattle(breakout?.phase === "soon" || (!!boss && isLeaving(boss.act)), now, dt, offset, shots);
    if (boss && breakout) {
      if (this.boss?.id !== breakout.boss) {
        this.boss?.dispose();
        this.boss = new Boss3D(breakout.boss, breakout.name, breakout.emoji, this.overlay);
        this.group.add(this.boss.group);
      }
      this.boss.update(boss, now, dt, offset, camera, isEye, shots);
    } else if (this.boss) {
      this.boss.dispose();
      this.boss = null;
    }
    this.march(robots, now, offset, shots);
    this.fly(breakout?.boss ?? "", now, offset, shots);
  }

  /** A light over the gate: to run towards, or away from. */
  private rattle(
    isLit: boolean,
    now: number,
    dt: number,
    offset: readonly [number, number],
    shots: Shots3D,
  ): void {
    const at = isLit && world.room === "town" ? gateOf(world.map) : null;
    this.gate.visible = !!at;
    if (!at) return;
    const { x, z } = at;
    this.gate.position.set(x + offset[0], 0, z + offset[1]);
    this.gate.material.opacity = 0.2 + 0.14 * Math.sin(now / 130) * Math.sin(now / 47);
    this.gate.scale.setScalar(1 + 0.05 * Math.sin(now / 90));
    shake(x, z, (0.16 * dt) / 180);
    if (now - this.rumbledAt > 1900) {
      this.rumbledAt = now;
      sounds.stomp({ x, z }, 1);
      shake(x, z, 0.5);
      shots.burst(this.at.set(x + offset[0], 0.1, z + offset[1]), EARTH, 16, 4, 0.05);
    }
  }

  private march(
    robots: readonly Foe[],
    now: number,
    offset: readonly [number, number],
    shots: Shots3D,
  ): void {
    if (robots.length === 0 && this.standing.size === 0) {
      if (this.minions) this.minions.group.visible = false;
      return;
    }
    if (!this.minions) {
      this.minions = new Minions(24);
      this.group.add(this.minions.group);
    }
    this.minions.group.visible = true;
    this.minions.begin();
    const here = new Set<number>();
    for (const r of robots) {
      here.add(r.id);
      const last = this.standing.get(r.id);
      const [x, z] = [r.x + offset[0], r.z + offset[1]];
      const isDown = r.act === "fall";
      if (isDown && !last?.fell) this.scrap(x, z, r, shots);
      // Home safe, it only gets smaller.
      const isGoing = isDown || r.act === "home";
      this.standing.set(r.id, { x, z, fell: isGoing });
      const left = isGoing ? Math.max(0, 1 - r.since / MINION_FALL_MS) : 1;
      // Up out of the gate at a run, hopping; hit, it jumps.
      const born = r.act === "rise" ? ease(r.since / 500) : 1;
      const hop = Math.abs(Math.sin(now / 95 + r.id)) * 0.09 * Math.min(1, r.speed / 2);
      const jolt = Math.max(0, 1 - (now - r.hitAt) / 120) * 0.07;
      this.minions.add(x, z, r.yaw, left * born, r.act === "volley", hop + jolt);
    }
    for (const [id, r] of this.standing) {
      if (here.has(id)) continue;
      if (!r.fell) this.scrap(r.x, r.z, { x: r.x - offset[0], z: r.z - offset[1] }, shots);
      this.standing.delete(id);
    }
    this.minions.end();
  }

  private scrap(x: number, z: number, at: { x: number; z: number }, shots: Shots3D): void {
    shots.burst(this.at.set(x, 0.45, z), SCRAP, 18, 3.6, 0.045);
    sounds.scrap(at);
  }

  private fly(boss: string, now: number, offset: readonly [number, number], shots: Shots3D): void {
    const [glow] = glowOf(boss);
    let n = 0;
    for (const o of live.orbs) {
      if (n >= ORBS) break;
      const isBoss = o.kind === "boss";
      const r = ORB[o.kind].r * (1 + 0.1 * Math.sin(now / 60 + o.id));
      this.at.set(o.x + offset[0], o.y, o.z + offset[1]);
      this.q.setFromAxisAngle(UP, now / 200 + o.id);
      this.orbs.setMatrixAt(n, this.m.compose(this.at, this.q, this.s.setScalar(r * 0.72)));
      this.halos.setMatrixAt(n, this.m.compose(this.at, this.q, this.s.setScalar(r * 1.75)));
      const color = isBoss ? glow : MINION_ORB;
      // Brighter than white in the middle, so the full look makes it bloom.
      this.orbs.setColorAt(n, this.tone.set(color).lerp(WHITE, 0.45).multiplyScalar(1.7));
      this.halos.setColorAt(n, this.tone.set(color));
      n++;
    }
    for (const mesh of [this.orbs, this.halos]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = n > 0;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = n > 0;
    }
    for (const b of live.bursts) {
      const isBoss = b.kind === "boss";
      this.at.set(b.x + offset[0], Math.max(0.05, b.y), b.z + offset[1]);
      shots.burst(
        this.at,
        [isBoss ? glow : MINION_ORB, "#ffffff"],
        isBoss ? 14 : 6,
        2.8,
        isBoss ? 0.045 : 0.03,
      );
      sounds.pop(b, isBoss);
    }
    live.bursts.length = 0;
  }

  dispose(): void {
    this.boss?.dispose();
    if (this.minions) disposeObject(this.minions.group);
    for (const m of [this.orbs, this.halos, this.gate]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.orbs.dispose();
    this.halos.dispose();
    this.group.removeFromParent();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color("#ffffff");
