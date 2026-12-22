/**
 * Your own two hands and what is in them: the corner of the picture that says how it feels. Everything here is for the
 * eye only (the shot itself goes where `core/src/fps/arms.ts` says): the gun lags behind a turn, sways with a step,
 * jumps with a shot and dips in a reload. It is posed in the camera's own space and drawn by a camera of its own.
 */
import { GUNS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import * as THREE from "three";
import type { Hands } from "../../fps/live.ts";
import { HANDS_LAYER } from "../engine/lens.ts";
import { Model, tint, toon } from "../kit/kit.ts";
import { type GunModel, gunModel } from "./guns3d.ts";

/** Where each kind of gun rests, in the camera's space (x right, y up, z towards you), and how it is turned. */
const REST: Record<GunModel["hold"], { at: [number, number, number]; turn: [number, number, number] }> = {
  long: { at: [0.118, -0.147, -0.305], turn: [0, 0.045, 0] },
  short: { at: [0.1, -0.122, -0.33], turn: [0, 0.03, 0] },
  blade: { at: [0.125, -0.12, -0.27], turn: [0.35, 0.5, -0.35] },
};
/** How near the eye a gun comes when it is aimed. */
const AIM_AT: Record<GunModel["hold"], number> = { long: -0.2, short: -0.27, blade: -0.27 };

/** A weight on a spring: it is knocked, and swings back. */
class Spring {
  value = 0;
  private speed = 0;
  constructor(
    private readonly stiff: number,
    private readonly damp: number,
  ) {}
  push(by: number): void {
    this.speed += by;
  }
  step(dt: number, to = 0): number {
    // In small steps: a slow frame must not make it ring.
    for (let left = dt; left > 0; left -= 0.008) {
      const h = Math.min(0.008, left);
      this.speed += ((to - this.value) * this.stiff - this.speed * this.damp) * h;
      this.value += this.speed * h;
    }
    return this.value;
  }
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Up to 1 at the middle of a stretch of a reload and back. */
const bump = (a: number, b: number, x: number): number =>
  Math.sin(Math.PI * Math.min(1, Math.max(0, (x - a) / (b - a))));

/** An arm: a sleeve, a wrist and a blocky fist. It points along -z, the fist's middle at the origin. */
function arm(skin: string, sleeve: string): Model {
  const m = new Model();
  const s = toon(skin);
  m.box([0.05, 0.05, 0.056], s, [0, -0.025, 0], 0.006);
  for (let i = 0; i < 4; i++)
    m.box([0.0115, 0.02, 0.03], toon(tint(skin, -0.05)), [-0.0185 + i * 0.0123, -0.033, -0.02], 0.003);
  m.box([0.018, 0.02, 0.036], toon(tint(skin, 0.03)), [0.028, 0.004, 0.002], 0.004);
  m.box([0.044, 0.044, 0.05], s, [0, -0.022, 0.05], 0.004);
  m.box([0.066, 0.066, 0.3], toon(sleeve), [0, -0.033, 0.215], 0.006);
  m.box([0.071, 0.071, 0.022], toon(tint(sleeve, -0.16)), [0, -0.0355, 0.075], 0.005);
  return m;
}

export class Hands3D {
  readonly group = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(50, 1.6, 0.02, 6);
  /** The world position of the muzzle, after `update`: where flashes and tracers start. */
  readonly muzzle = new THREE.Vector3();
  private readonly guns = new Map<GunId, GunModel>();
  private readonly gun = new THREE.Group();
  private right: Model | null = null;
  private left: Model | null = null;
  private readonly flash: THREE.Group;
  private shown: GunId | null = null;
  private dress = "";
  private bobbed = 0;
  private lastYaw: number | null = null;
  private lastPitch = 0;
  private shots = 0;
  private landed = 0;
  private flashTill = 0;
  private cycleAt = -1e9;
  // How it swings: back at you, up, to the side; and how it trails a turn.
  private readonly back = new Spring(320, 24);
  private readonly rise = new Spring(260, 20);
  private readonly twist = new Spring(240, 17);
  private readonly lagX = new Spring(150, 19);
  private readonly lagY = new Spring(150, 19);
  private readonly dip = new Spring(180, 20);
  private run = 0;
  private lean = 0;

  constructor() {
    this.group.name = "hands";
    this.group.userData.live = true;
    this.group.userData.nopick = true;
    this.group.add(this.gun);
    this.flash = muzzleFlash();
    this.flash.visible = false;
    this.gun.add(this.flash);
    this.camera.layers.set(HANDS_LAYER);
    this.group.visible = false;
  }

  /** Whose hands: their skin, and what they wear on their arms. */
  wear(skin: string, sleeve: string): void {
    const key = `${skin}|${sleeve}`;
    if (key === this.dress) return;
    this.dress = key;
    this.right?.removeFromParent();
    this.left?.removeFromParent();
    this.right = arm(skin, sleeve);
    this.left = arm(skin, sleeve);
    // The other hand's thumb is on the other side.
    this.left.scale.x = -1;
    this.gun.add(this.right, this.left);
    this.layered(this.group);
  }

  private layered(o: THREE.Object3D): void {
    o.traverse((x) => {
      x.layers.set(HANDS_LAYER);
      x.castShadow = false;
      x.frustumCulled = false;
    });
  }

  private hold(id: GunId): GunModel {
    let g = this.guns.get(id);
    if (!g) {
      g = gunModel(id);
      // The model points along +z; the camera looks down -z.
      g.root.rotation.y = Math.PI;
      this.layered(g.root);
      this.guns.set(id, g);
      this.gun.add(g.root);
    }
    if (this.shown !== id) {
      for (const [other, m] of this.guns) m.root.visible = other === id;
      this.shown = id;
    }
    return g;
  }

  /** Poses them for a frame: `h` null hides them. `eye` is where the picture is taken from. */
  update(h: Hands | null, eye: THREE.PerspectiveCamera, dt: number, now: number, calm: boolean): void {
    this.group.visible = h !== null;
    if (!h) {
      this.lastYaw = null;
      return;
    }
    const g = this.hold(h.gun);
    const gun = GUNS[h.gun];
    this.group.position.copy(eye.position);
    this.group.quaternion.copy(eye.quaternion);

    // A shot since the last frame: it kicks, and the bolt goes round.
    if (h.shots !== this.shots) {
      const heavy = Math.min(2.4, (gun.kick[0]![1] + 0.35) * 0.75);
      this.back.push(1.05 * heavy);
      this.rise.push(5.5 * heavy);
      this.twist.push((h.shots % 2 ? 1 : -1) * 2.6 * heavy * (0.6 + 0.4 * Math.sin(h.shots * 2.4)));
      this.shots = h.shots;
      this.cycleAt = now;
      if (gun.mag > 0) {
        this.flashTill = now + 42;
        this.flash.rotation.z = h.shots * 1.9;
        this.flash.scale.setScalar(0.75 + 0.5 * gun.loud * (0.8 + 0.2 * Math.sin(h.shots * 7.7)));
      }
    }
    if (h.landedAt !== this.landed) {
      this.landed = h.landedAt;
      this.dip.push(-Math.min(1.1, h.landedHard * 0.16));
    }

    const [yaw, pitch] = anglesOf(eye);
    if (this.lastYaw !== null && dt > 0) {
      let turn = yaw - this.lastYaw;
      if (turn > Math.PI) turn -= Math.PI * 2;
      else if (turn < -Math.PI) turn += Math.PI * 2;
      this.lagX.push(clamp(turn / dt, 9) * 0.035);
      this.lagY.push(clamp((pitch - this.lastPitch) / dt, 9) * 0.035);
    }
    this.lastYaw = yaw;
    this.lastPitch = pitch;

    const { aim } = h;
    const loose = 1 - 0.86 * aim;
    const steady = calm ? 0.25 : 1;
    const going = h.onGround ? Math.min(1.25, h.speed / 4.3) : 0;
    this.bobbed += dt * (h.speed * 2.15 + 0.001);
    const step = this.bobbed * Math.PI;
    const bobX = Math.sin(step) * 0.0105 * going * loose * steady;
    const bobY = -Math.abs(Math.cos(step)) * 0.0115 * going * loose * steady + 0.006 * going * loose * steady;
    const breath = Math.sin(now * 0.0017) * 0.0016 * (1 - 0.7 * aim);
    this.run += ((h.sprinting ? 1 : 0) - this.run) * (1 - Math.exp(-dt / 0.085));
    this.lean += (h.duck - this.lean) * (1 - Math.exp(-dt / 0.09));
    const back = this.back.step(dt);
    const rise = this.rise.step(dt);
    const twist = this.twist.step(dt);
    const lagX = this.lagX.step(dt) * loose * steady;
    const lagY = this.lagY.step(dt) * loose * steady;
    const dip = this.dip.step(dt) * steady;

    const rest = REST[g.hold];
    // Aimed, the sight is in the middle of the picture.
    const at = (i: 0 | 1 | 2, aimed: number) => rest.at[i] + (aimed - rest.at[i]) * smooth(0, 1, aim);
    const away = 1 - smooth(0, 1, h.drawn);
    const { gun: hands } = this;
    hands.position.set(
      at(0, 0) + bobX + lagX * 0.5 + this.run * -0.03,
      at(1, -g.sight.y) +
        bobY +
        breath +
        dip * 0.05 -
        away * 0.2 -
        this.run * 0.004 +
        this.lean * 0.012 * loose -
        lagY * 0.4,
      at(2, AIM_AT[g.hold]) + back * (0.03 + 0.012 * loose) + this.run * 0.05,
    );
    hands.rotation.set(
      rest.turn[0] * (1 - aim) +
        rise * 0.02 * (0.45 + 0.55 * loose) -
        away * 0.9 -
        this.run * 0.26 +
        lagY * 0.9 +
        dip * 0.12,
      rest.turn[1] * (1 - aim) + lagX * 1.1 + this.run * 0.62,
      rest.turn[2] * (1 - aim) +
        twist * 0.012 * loose -
        lagX * 0.7 +
        this.run * 0.28 +
        this.lean * 0.05 * loose,
    );
    if (g.hold === "blade") slash(hands, (now - this.cycleAt) / 380);

    this.reload(g, h, now);
    this.placeHands(g, h);
    const lit = now < this.flashTill;
    this.flash.visible = lit;
    if (lit) this.flash.position.set(g.muzzle.x, g.muzzle.y, -g.muzzle.z - 0.01);

    this.group.updateMatrixWorld(true);
    this.muzzle.set(g.muzzle.x, g.muzzle.y, -g.muzzle.z).applyMatrix4(hands.matrixWorld);
  }

  /** The reload, by how far through it is: tip it up, out with the old, in with the new, and the bolt. */
  private reload(g: GunModel, h: Hands, now: number): void {
    const r = h.reload;
    const cycle = (now - this.cycleAt) / Math.min(420, GUNS[h.gun].gapMs * 0.85);
    let slid = cycle < 1 ? bump(0, 1, cycle) : 0;
    if (h.empty && r === null && g.hold === "short" && h.gun === "pistol") slid = 1;
    if (r !== null) {
      // Over to the right, so its underside is towards you.
      this.gun.rotation.z -= 0.62 * bump(0.02, 0.98, r) * (h.gun === "shotgun" ? 0.7 : 1);
      this.gun.rotation.x += 0.3 * smooth(0.02, 0.18, r) * (1 - smooth(0.84, 1, r));
      // Up where you can see what the other hand is doing.
      this.gun.position.y += 0.05 * smooth(0, 0.16, r) * (1 - smooth(0.82, 1, r));
      this.gun.position.x -= 0.018 * bump(0, 1, r);
      slid = Math.max(slid, bump(0.84, 0.97, r));
      // The knock as the magazine goes home.
      this.gun.position.y += 0.012 * bump(0.66, 0.74, r);
    }
    if (g.bolt) {
      const from = homeOf(g.bolt);
      g.bolt.position.copy(from).setZ(from.z - g.boltTravel * slid);
    }
    if (!g.mag) return;
    const home = homeOf(g.mag);
    g.mag.position.copy(home);
    g.mag.rotation.set(0, 0, 0);
    if (h.gun === "shotgun") {
      // Shell after shell, in from below.
      g.mag.visible = r !== null && r > 0.08 && r < 0.84;
      if (r !== null) g.mag.position.y = home.y - 0.07 * (1 - ((r * 7) % 1));
      return;
    }
    if (r === null) return;
    if (h.gun === "revolver") {
      g.mag.position.x = home.x + 0.034 * smooth(0.12, 0.24, r) * (1 - smooth(0.72, 0.84, r));
      g.mag.rotation.z = r * 9;
      return;
    }
    const out = smooth(0.14, 0.3, r) * (1 - smooth(0.5, 0.7, r));
    g.mag.position.y = home.y - 0.2 * out;
    g.mag.position.z = home.z - 0.03 * out;
    g.mag.rotation.x = -0.5 * out;
  }

  private placeHands(g: GunModel, h: Hands): void {
    const { right, left } = this;
    if (!right || !left) return;
    right.position.set(0.004, -0.018, 0.014);
    right.rotation.set(0.42, 0.13, 0.05);
    left.visible = g.hold !== "blade";
    // The model is turned about to face away: its left is the camera's right.
    const [x, y, z] = [-g.fore.x, g.fore.y - 0.012, -g.fore.z];
    left.position.set(x - (g.hold === "long" ? 0.012 : 0.02), y, z);
    left.rotation.set(0.5, -0.52, -0.12);
    const r = h.reload;
    if (r === null || !g.mag) return;
    // It lets go, sees to the magazine, and comes back.
    const busy = smooth(0.04, 0.16, r) * (1 - smooth(0.72, 0.86, r));
    const mag = g.mag.position;
    left.position.lerp(tmp.set(-mag.x - 0.02, mag.y - 0.055, -mag.z), busy);
  }

  /** Sizes both cameras alike, the hands' a little narrower: a gun looks its length, however wide the world. */
  lens(aspect: number, zoom: number): void {
    this.camera.aspect = aspect;
    this.camera.fov = 50 - 8 * zoom;
    this.camera.updateProjectionMatrix();
  }
}

const tmp = new THREE.Vector3();
/** Where a part of the gun belongs, kept from before it was first moved. */
function homeOf(part: THREE.Object3D): THREE.Vector3 {
  part.userData.home ??= part.position.clone();
  return part.userData.home as THREE.Vector3;
}
const clamp = (n: number, most: number): number => Math.min(most, Math.max(-most, n));
const euler = new THREE.Euler(0, 0, 0, "YXZ");
function anglesOf(c: THREE.Camera): [number, number] {
  euler.setFromQuaternion(c.quaternion, "YXZ");
  return [euler.y, euler.x];
}

/** The knife's cut: across and back, once a stab. */
function slash(o: THREE.Object3D, t: number): void {
  if (t < 0 || t > 1) return;
  const cut = Math.sin(Math.min(1, t * 1.7) * Math.PI);
  o.position.x -= 0.17 * cut;
  o.position.z -= 0.13 * cut;
  o.position.y += 0.035 * cut;
  o.rotation.y += 1.05 * cut;
  o.rotation.z += 0.75 * cut;
}

/** What comes out of the end of it: a star of three hot blades and a ball. */
function muzzleFlash(): THREE.Group {
  const g = new THREE.Group();
  const hot = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.2, 2.2, 0.9),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const blade = new THREE.BufferGeometry();
  blade.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [-0.013, 0, 0, 0.013, 0, 0, 0, 0.085, -0.02, -0.02, 0, 0, 0.02, 0, 0, 0, 0, -0.13],
      3,
    ),
  );
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(blade, hot);
    m.rotation.z = (i / 5) * Math.PI * 2;
    m.rotation.x = -0.25;
    g.add(m);
  }
  g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), hot));
  return g;
}
