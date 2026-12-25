/**
 * Your own two hands and what is in them: the corner of the picture that says how it feels. Everything here is for the
 * eye only (the shot itself goes where `core/src/fps/arms.ts` says): the gun lags behind a turn, sways with a step,
 * jumps with a shot and dips in a reload. It is posed in the camera's own space and drawn by a camera of its own.
 */
import { GUNS } from "@tokenmaxxing/core/fps/guns.ts";
import { skinAt } from "@tokenmaxxing/core/skins.ts";
import * as THREE from "three";
import type { Hands } from "../../fps/live.ts";
import { HANDS_LAYER } from "../engine/lens.ts";
import type { Model } from "../kit/kit.ts";
import { type Fist, fist, forearm, reach } from "./fists3d.ts";
import { type Grip, type GunModel, gunModel } from "./guns3d.ts";
import { CLAW_LEAN } from "./knives3d.ts";

/** Where each kind of gun rests, in the camera's space (x right, y up, z towards you), and how it is turned. */
const REST: Record<GunModel["hold"], { at: [number, number, number]; turn: [number, number, number] }> = {
  long: { at: [0.118, -0.147, -0.305], turn: [0, 0.045, 0] },
  short: { at: [0.1, -0.122, -0.33], turn: [0, 0.03, 0] },
  blade: { at: [0.125, -0.12, -0.27], turn: [0.35, 0.5, -0.35] },
};
/** Where the other elbow is, in the camera's space: out of the picture, below it. */
const OTHER_ELBOW: readonly [number, number, number] = [-0.3, -0.62, -0.12];
/** How near the eye a gun comes when it is aimed. */
const AIM_AT: Record<GunModel["hold"], number> = { long: -0.2, short: -0.27, blade: -0.27 };

/** How long a gun is held up to be looked at. */
const LOOK_MS = 3200;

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

// A vertical grip points the knuckles forward. The support hand rolls under a long barrel.
const GRIP_TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -Math.PI / 2, "ZYX"));
const CRADLE = new THREE.Quaternion(-0.5, -0.5, -0.5, 0.5);
/** How a gun is turned out of the way on the run, about each axis. */
const RUN_TURN = [-0.26, 0.62, 0.28] as const;
const TRIGGER_ELBOW: readonly [number, number, number] = [0.35, -0.54, -0.06];

export class Hands3D {
  readonly group = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(50, 1.6, 0.02, 6);
  /** The world position of the muzzle, after `update`: where flashes and tracers start. */
  readonly muzzle = new THREE.Vector3();
  /** By gun and the paint on it: `m4`, `m4|7`. */
  private readonly guns = new Map<string, GunModel>();
  private readonly gun = new THREE.Group();
  private right: Fist | null = null;
  private left: Fist | null = null;
  /** The hands for a knife: the one round it (another for one with a ring), and the other, up in front of you. */
  private fists: { closed: Fist; hooked: Fist } | null = null;
  private guard: Fist | null = null;
  /** The elbows stay below the picture as the weapon turns. */
  private arms: { right: Model; left: Model } | null = null;
  private readonly flash: THREE.Group;
  private shown = "";
  private dress = "";
  private bobbed = 0;
  private lastYaw: number | null = null;
  private lastPitch = 0;
  private shots = 0;
  private landed = 0;
  private flashTill = 0;
  private cycleAt = -1e9;
  /** The last trick begun, for a knife that has any. */
  private trick: { kind: "draw" | "look"; at: number } = { kind: "draw", at: -1e9 };
  private lookedAt = -1e9;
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
    const { fists, arms, guard } = this;
    const worn = [this.right?.root, this.left?.root, fists?.closed.root, fists?.hooked.root, guard?.root];
    for (const o of [...worn, arms?.right, arms?.left]) o?.removeFromParent();
    this.right = fist(skin, undefined, sleeve);
    this.left = fist(skin, undefined, sleeve);
    // The other hand's thumb is on the other side.
    this.right.root.scale.setScalar(0.78);
    this.left.root.scale.set(0.78, 0.78, -0.78);
    this.fists = { closed: fist(skin, undefined, sleeve), hooked: fist(skin, { lean: CLAW_LEAN }, sleeve) };
    this.guard = fist(skin, undefined, sleeve);
    this.guard.root.scale.x = -1;
    this.arms = { right: forearm(skin, sleeve), left: forearm(skin, sleeve) };
    this.gun.add(this.right.root, this.left.root, this.fists.closed.root, this.fists.hooked.root);
    this.group.add(this.guard.root, this.arms.right, this.arms.left);
    this.layered(this.group);
  }

  private layered(o: THREE.Object3D): void {
    o.traverse((x) => {
      x.layers.set(HANDS_LAYER);
      x.castShadow = false;
      x.frustumCulled = false;
    });
  }

  private hold({ gun, skin: worn }: Hands, now: number): GunModel {
    const skin = skinAt(worn);
    const key = skin ? `${gun}|${skin.index}` : gun;
    let g = this.guns.get(key);
    if (!g) {
      g = gunModel(gun, skin);
      // The model points along +z; the camera looks down -z. A knife lies across the hand.
      g.root.rotation.set(...(g.grip?.lies ?? [0, Math.PI, 0]));
      this.layered(g.root);
      this.guns.set(key, g);
      this.gun.add(g.root);
    }
    if (this.shown !== key) {
      for (const [other, m] of this.guns) m.root.visible = other === key;
      this.shown = key;
      this.trick = { kind: "draw", at: now };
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
    const g = this.hold(h, now);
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

    const rest = g.grip?.rest ?? REST[g.hold];
    const run = g.grip?.runTurn ?? RUN_TURN;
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
        away * 0.2 +
        this.run * (g.grip?.runLift ?? -0.004) +
        this.lean * 0.012 * loose -
        lagY * 0.4,
      at(2, AIM_AT[g.hold]) + back * (0.03 + 0.012 * loose) + this.run * 0.05,
    );
    hands.rotation.set(
      rest.turn[0] * (1 - aim) +
        rise * 0.02 * (0.45 + 0.55 * loose) -
        away * 0.9 +
        this.run * run[0] +
        lagY * 0.9 +
        dip * 0.12,
      rest.turn[1] * (1 - aim) + lagX * 1.1 + this.run * run[1],
      rest.turn[2] * (1 - aim) +
        twist * 0.012 * loose -
        lagX * 0.7 +
        this.run * run[2] +
        this.lean * 0.05 * loose,
    );
    if (g.grip) slash(hands, (now - this.cycleAt) / 380, h.shots % 2 ? 1 : -1, g.grip);
    this.show(g, h, now, dt);

    this.reload(g, h, now);
    this.placeHands(g, h);
    this.placeGuard(g, step, going * steady, away);
    const lit = now < this.flashTill;
    this.flash.visible = lit;
    if (lit) this.flash.position.set(g.muzzle.x, g.muzzle.y, -g.muzzle.z - 0.01);

    this.group.updateMatrixWorld(true);
    this.muzzle.set(g.muzzle.x, g.muzzle.y, -g.muzzle.z).applyMatrix4(hands.matrixWorld);
  }

  /** A knife's trick, as it is drawn or looked at; or any other gun held up to the light, one side and then the other. */
  private show(g: GunModel, h: Hands, now: number, dt: number): void {
    if (h.lookedAt !== this.lookedAt) {
      this.lookedAt = h.lookedAt;
      this.trick = { kind: "look", at: h.lookedAt };
    }
    const { position, rotation } = this.gun;
    this.loose = 0;
    if (g.trick && g.tricks) {
      const { kind, at } = this.trick;
      // A cut has no time for tricks: from there it is simply in the hand.
      const isOver = this.cycleAt > at || now - at > g.tricks[kind] * 1000;
      const pose = g.trick(kind, isOver ? g.tricks[kind] : (now - at) / 1000);
      this.loose = pose.loose;
      position.x += pose.at[0];
      position.y += pose.at[1];
      position.z += pose.at[2];
      rotation.x += pose.turn[0];
      rotation.y += pose.turn[1];
      rotation.z += pose.turn[2];
      return;
    }
    const t = (now - h.lookedAt) / LOOK_MS;
    const isBusy = h.reload !== null || h.aim > 0.05 || h.sprinting || this.cycleAt > h.lookedAt;
    this.looked += ((t < 1 && !isBusy ? 1 : 0) - this.looked) * (1 - Math.exp(-dt / 0.11));
    const k = this.looked;
    if (k < 0.002) return;
    const over = smooth(0.42, 0.6, t);
    const isBlade = g.hold === "blade";
    position.x -= 0.055 * k;
    position.y += (isBlade ? 0.035 : 0.05) * k;
    position.z -= (isBlade ? 0.02 : 0.05) * k;
    rotation.y += (isBlade ? 0.35 : -0.95 + 1.55 * over) * k;
    rotation.z += (isBlade ? 0.5 - 1.3 * over : 0.35 - 1.05 * over) * k;
    rotation.x += 0.12 * Math.sin(t * 9) * k;
  }
  /** How far up to the light it is, eased; and how far the hand has let go of a knife. */
  private looked = 0;
  private loose = 0;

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
    const { grip } = g;
    if (this.fists && grip) {
      const { closed, hooked } = this.fists;
      const f = grip.hooked ? hooked : closed;
      f.root.position.set(...grip.at);
      f.root.rotation.set(grip.lean, 0, grip.diagonal ?? 0);
      f.open(this.loose);
    }
    if (this.fists) {
      this.fists.closed.root.visible = !!grip && !grip.hooked;
      this.fists.hooked.root.visible = !!grip?.hooked;
    }
    right.root.visible = left.root.visible = !grip;
    if (grip) return;
    right.root.position.set(0, -0.021, 0.008);
    right.root.quaternion.copy(GRIP_TURN);
    const r = h.reload;
    const busy = r === null || !g.mag ? 0 : smooth(0.04, 0.16, r) * (1 - smooth(0.72, 0.86, r));
    // The SMG has a vertical foregrip. On a short gun the palm cups the firing hand instead.
    const under = h.gun !== "smg";
    if (g.hold === "short") left.root.position.set(-0.019, -0.038, -0.008);
    else left.root.position.set(0, g.fore.y - (under ? 0.002 : 0.014), -g.fore.z);
    left.root.quaternion.copy(under ? CRADLE : GRIP_TURN).slerp(GRIP_TURN, busy);
    // Relax halfway between the fore-end and the magazine, then curl the fingers back in.
    left.open((g.hold === "short" ? 0.18 : 0) * (1 - busy) + 0.4 * 4 * busy * (1 - busy));
    if (g.mag && busy) {
      const mag = g.mag.position;
      left.root.position.lerp(tmp.set(-mag.x - 0.008, mag.y - 0.055, -mag.z), busy);
    }
  }

  private joinWrist(hand: Fist, arm: Model, elbow: readonly [number, number, number]): void {
    const wrist = hand.root.localToWorld(tmp.copy(hand.wrist));
    reach(arm, this.group.worldToLocal(wrist), tmp2.set(...elbow));
  }

  /** With a knife the free hand is up in front of you and swings against the step. */
  private placeGuard(g: GunModel, step: number, going: number, away: number): void {
    const { guard, arms, fists } = this;
    if (!guard || !arms || !fists) return;
    const { grip } = g;
    guard.root.visible = !!grip;
    if (!grip) {
      if (this.right && this.left) {
        this.joinWrist(this.right, arms.right, TRIGGER_ELBOW);
        this.joinWrist(this.left, arms.left, OTHER_ELBOW);
      }
      return;
    }
    // Out of the way of a trick, and of a cut.
    const back = Math.max(away, this.loose * 0.5);
    guard.root.position.set(
      -0.15 - Math.sin(step) * 0.012 * going,
      -0.156 - Math.abs(Math.sin(step)) * 0.01 * going - back * 0.12 - this.run * 0.05,
      -0.37 + this.run * 0.05,
    );
    // Half open, ready for something.
    guard.open(0.56);
    guard.root.rotation.set(-0.26, -0.48 + this.run * 0.2, 0.45);
    this.joinWrist(grip.hooked ? fists.hooked : fists.closed, arms.right, grip.elbow);
    this.joinWrist(guard, arms.left, OTHER_ELBOW);
  }

  /** Sizes both cameras alike, the hands' a little narrower: a gun looks its length, however wide the world. */
  lens(aspect: number, zoom: number): void {
    this.camera.aspect = aspect;
    this.camera.fov = 50 - 8 * zoom;
    this.camera.updateProjectionMatrix();
  }
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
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

/**
 * The knife's cut: thrown forward, across and back, once a stab; the next one (`way`) comes from the other side. The point
 * leads: to the left of the fist, or for a claw to the right.
 */
function slash(o: THREE.Object3D, t: number, way: 1 | -1, grip: Grip): void {
  if (t < 0 || t > 1) return;
  const cut = Math.sin(Math.min(1, t * 1.7) * Math.PI);
  const across = Math.sin(Math.min(1, t * 1.35) * Math.PI * 2) * way;
  // The claw extends beyond the little finger. Keep its outside swing clear of the edge of the picture.
  const swing = grip.hooked && across < 0 ? across * 0.42 : across;
  o.position.x += -0.05 * cut - 0.07 * swing;
  o.position.y += 0.055 * cut;
  o.position.z -= 0.13 * cut;
  o.rotation.x += grip.cut[0] * cut;
  o.rotation.y += grip.cut[1] * cut;
  o.rotation.z += (grip.hooked ? 0.31 : 0.55) * swing;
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
