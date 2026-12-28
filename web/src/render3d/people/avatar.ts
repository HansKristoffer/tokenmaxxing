/**
 * Characters: one voxel look (skin, hair, outfit, hat, age; `voxel.ts`) posed here, with a pixel face that
 * changes with the mood (`faces.ts`). The colours are the game's own (`web/src/art/palette.ts`), so every look a
 * player has today has a 3D twin.
 */
import type { DanceMove } from "@tokenmaxxing/core/dances.ts";
import * as THREE from "three";
import { liveModel, type Model, type V3 } from "../kit/kit.ts";
import { Freezer, TINY_PX, view } from "../perf/freeze.ts";
import { dancePose, newDancePose } from "./dances.ts";
import { type Expression, type Face, faceTexture } from "./faces.ts";
import { type Gait, gaitSettled, newGait, stepGait, walkPose } from "./motion.ts";
import { type Ride, rideOn } from "./ride.ts";
import { newStance, type Stance, standArmed } from "./stance.ts";
import { type Look, type Rig, voxel } from "./voxel.ts";

export type { Gear, Look } from "./voxel.ts";

/** A person from the basics: an adult human in a tee unless said otherwise. */
export function personLook(
  base: Pick<Look, "skin" | "hair" | "style" | "outfit" | "pants" | "hat"> & Partial<Look>,
): Look {
  return { age: "adult", top: "tee", beard: 0, glasses: false, ...base };
}

export type Pose = "stand" | "walk" | "sit" | "type" | "sleep" | "wave" | "dance" | "dj" | "armed" | "ride";

export class Avatar {
  readonly root = liveModel();
  readonly body = this.root.part();
  readonly head: Model;
  /** Standing height, to the top of the head, and the hips, which a sitter drops by. */
  readonly height: number;
  readonly hip: number;
  private readonly rig: Rig;
  private readonly knees: [Model, Model];
  /** How they look; a blink or a word passes over it for a moment. */
  expression: Expression = "neutral";
  /** Talking: the mouth opens and shuts. */
  talking = false;
  /** The arms and legs, shoulder and hip at their origin (`gear3d.ts` hangs things from them). */
  readonly arms: [Model, Model];
  readonly legs: [Model, Model];
  pose: Pose = "stand";
  /** Which dance the "dance" pose is (`dances.ts`); none is the dance floor's own groove. */
  move: DanceMove | null = null;
  /** How far down they squat, 0 to 1, standing or walking. */
  crouch = 0;
  /** In the shooter (the "armed" pose): how they stand, and what the gun hangs on. Null for everybody else. */
  armed: { stance: Stance; mount: THREE.Group } | null = null;
  /** On two wheels (the "ride" pose): where their hands and feet are. Null for everybody else. */
  ride: Ride | null = null;
  private readonly moves = newDancePose();
  /** Where they are in their stride: driven by the ground covered (`update`'s `moved`), not by the clock. */
  readonly gait: Gait = newGait(Math.random());
  /** Walking speed assumed when `update` isn't told how far they moved. */
  nominalSpeed = 2.1;
  /** Offsets the breathing so a crowd doesn't heave in step. */
  private readonly breath = Math.random() * 10;
  private readonly at = new THREE.Vector3();
  private blinkAt = Math.random() * 4;
  /** Idle people are merged into a couple of meshes (see `Freezer`); gear that animates keeps them live. */
  private readonly freezer = new Freezer(this.root);
  private freezable = true;

  constructor(readonly look: Look) {
    this.rig = voxel(this.body, look);
    this.head = this.rig.head;
    this.height = this.rig.height;
    this.hip = this.rig.hip;
    this.knees = this.rig.knees;
    this.arms = this.rig.arms;
    this.legs = this.rig.legs;
    look.gear?.dress(this);
    // The static batching merges what is fixed inside each limb (hair, clothes, gear): one mesh per limb, not per piece.
    this.root.userData.bake = true;
    this.root.userData.actor = true;
    for (const bone of [this.body, this.head, ...this.arms, ...this.legs, ...this.knees])
      bone.userData.rigid = true;
    for (const f of this.rig.faces) f.userData.dynamic = true;
    this.freezable = !look.gear || look.gear.animated === false;
    // The batching samples a walk and a stand to find the parts that gear and rigs move, and leaves those alone.
    this.root.userData.sample = (t: number) => this.sampleMotion(t);
  }

  /** The state worth freezing in right now (null while the limbs animate): resting poses, or any pose when tiny. */
  private frozenKey(): string | null {
    // Whoever may shoot at you is worth the draw calls, however far off.
    if (this.pose === "armed") return null;
    // Round with the pedals, or into a turn, is no pose to hold still; along a straight and at a stop are.
    if (this.pose === "ride") {
      const still = this.ride?.still ?? null;
      if (this.isTiny()) return `tiny.${still}`;
      return this.freezable ? still : null;
    }
    const low = this.crouch === 1 ? "low" : "";
    if (this.isTiny()) return `tiny${low}`;
    // Half way down is not a pose to hold still.
    if (!this.freezable || !gaitSettled(this.gait) || (this.crouch !== 0 && !low)) return null;

    // Typing moves the arms a few centimetres: not worth fifteen draw calls.
    const restingPose =
      this.pose === "stand" || this.pose === "sit" || this.pose === "sleep" || this.pose === "type";
    return restingPose ? `${this.pose}${low}` : null;
  }

  private isTiny(): boolean {
    return this.height * view.pxPerUnit < TINY_PX || !!this.root.userData.lod;
  }

  /** Puts them on a bycykel or a motorcycle. Before the first frame: what moves is found then. */
  mount(ride: Ride): void {
    this.ride = ride;
    this.pose = "ride";
    // It leans over the bars, and turns with them: batched on its own.
    this.arms[0].parent!.userData.rigid = true;
  }

  /** Makes room for a gun in their hands. Before the first frame: what moves is found then. */
  arm(): { stance: Stance; mount: THREE.Group } {
    if (!this.armed) {
      const mount = new THREE.Group();
      mount.userData.live = true;
      const chest = this.arms[0].parent!;
      chest.add(mount);
      // It turns on the hips now: batched on its own.
      chest.userData.rigid = true;
      this.armed = { stance: newStance(), mount };
    }
    return this.armed;
  }

  dispose(): void {
    this.freezer.dispose();
  }

  private sampleMotion(t: number): void {
    const keep = this.pose;
    const g = this.gait;
    const { phase, weight } = g;
    // Mid-stride at a different point for each sample time: whatever the walk moves shows as moving.
    g.phase = phase + t * 1.7;
    g.weight = 1;
    this.pose = "walk";
    this.posed(1 / 60, t);
    g.phase = phase;
    g.weight = weight;
    this.pose = "stand";
    this.posed(1 / 60, t);
    this.pose = keep;
    this.posed(1 / 60, t);
  }

  /**
   * Moves the limbs for `pose`, `dt` seconds after the last frame, having come `moved` world units since (the walk
   * cycle turns with the ground; left out, the walk is assumed to go at `nominalSpeed`).
   */
  update(dt: number, t: number, moved?: number): void {
    const walking = this.pose === "walk" || (this.pose === "armed" && (moved ?? 0) > 0);
    stepGait(this.gait, moved ?? (walking ? this.nominalSpeed * dt : 0), dt, walking);
    // Out of the picture nobody sees the limbs: skip posing (the walk cycle keeps its phase).
    const e = this.root.matrixWorld.elements;
    this.at.set(e[12]!, e[13]!, e[14]!);
    if (!view.sees(this.at, this.height + 0.5)) {
      this.freezer.touch();
      return;
    }
    const key = this.frozenKey();
    if (this.freezer.holds(key)) {
      this.updateFace(t);
      return;
    }
    this.posed(dt, t);
    this.freezer.settle(key);
  }

  private posed(dt: number, t: number): void {
    const [legL, legR] = this.rig.legs;
    const [armL, armR] = this.rig.arms;
    const [kneeL, kneeR] = this.knees;
    const b = this.body;
    b.position.set(0, 0, 0);
    b.rotation.set(0, 0, 0);
    b.scale.set(1, 1, 1);
    this.head.rotation.set(0, 0, 0);
    legL.rotation.set(0, 0, 0);
    legR.rotation.set(0, 0, 0);
    armL.rotation.set(0, 0, 0);
    armR.rotation.set(0, 0, 0);
    kneeL.rotation.set(0, 0, 0);
    kneeR.rotation.set(0, 0, 0);

    // The stride: legs turn at the hip and arms at the shoulder, the opposite way; the body bobs twice a step and
    // leans only while the pace changes. It also plays out the last half-step of someone who just stopped.
    const stride = (): void => {
      const g = this.gait;
      const w = walkPose(g.phase, g.weight);
      legL.rotation.x = w.leg;
      legR.rotation.x = -w.leg;
      kneeL.rotation.x = w.knee[0];
      kneeR.rotation.x = w.knee[1];
      armL.rotation.x = w.arm;
      armR.rotation.x = -w.arm;
      b.position.y = w.bob;
      b.rotation.z = w.sway;
      b.rotation.x = g.lean;
    };

    switch (this.pose) {
      case "walk":
        stride();
        break;
      case "sit":
      case "type":
        b.position.y = -this.hip + 0.02;
        legL.rotation.x = -Math.PI / 2;
        legR.rotation.x = -Math.PI / 2;
        kneeL.rotation.x = 1.35;
        kneeR.rotation.x = 1.35;
        if (this.pose === "type") {
          armL.rotation.x = -1.15 + Math.sin(t * 22) * 0.07;
          armR.rotation.x = -1.15 + Math.cos(t * 19) * 0.07;
          this.head.rotation.x = 0.08 + Math.sin(t * 1.3) * 0.03;
        } else {
          armL.rotation.x = -0.35;
          armR.rotation.x = -0.35;
          this.head.rotation.y = Math.sin(t * 0.5) * 0.25;
        }
        break;
      case "sleep":
        b.rotation.x = -Math.PI / 2;
        // Feet to the foot of the bed, however tall.
        b.position.set(0, 0.06, 0.32 + Math.max(0, this.height - 0.97));
        b.scale.y = 1 + Math.sin(t * 1.6) * 0.02;
        armL.rotation.z = 0.15;
        armR.rotation.z = -0.15;
        break;
      case "wave":
        armR.rotation.z = 2.6 + Math.sin(t * 9) * 0.35;
        this.head.rotation.z = Math.sin(t * 3) * 0.06;
        break;
      case "dance": {
        if (this.move) {
          // On the clock, not offset: two people doing the same dance are in step.
          const d = dancePose(this.move, t, this.hip, this.height, this.moves);
          b.position.set(d.slide, d.lift, d.step);
          b.rotation.set(d.lean, d.turn, d.tilt);
          const put = (o: THREE.Object3D, v: V3) => o.rotation.set(v[0], v[1], v[2]);
          put(this.head, d.head);
          put(armL, d.armL);
          put(armR, d.armR);
          put(legL, d.legL);
          put(legR, d.legR);
          kneeL.rotation.x = d.kneeL;
          kneeR.rotation.x = d.kneeR;
          break;
        }
        const beat = t * 7 + this.breath;
        b.position.y = Math.abs(Math.sin(beat)) * 0.07;
        b.rotation.y = Math.sin(beat * 0.5) * 0.4;
        armL.rotation.z = -2.4 - Math.sin(beat) * 0.4;
        armR.rotation.z = 2.4 - Math.sin(beat) * 0.4;
        legL.rotation.x = Math.max(0, Math.sin(beat)) * -0.5;
        legR.rotation.x = Math.max(0, -Math.sin(beat)) * -0.5;
        kneeL.rotation.x = Math.max(0, Math.sin(beat)) * 0.9;
        kneeR.rotation.x = Math.max(0, -Math.sin(beat)) * 0.9;
        this.head.rotation.z = Math.sin(beat) * 0.12;
        break;
      }
      case "armed": {
        const { gait, armed } = this;
        if (!armed) break;
        standArmed(
          { body: b, head: this.head, arms: this.arms, legs: this.legs, knees: this.knees },
          armed.mount,
          armed.stance,
          gait.phase,
          gait.weight,
        );
        break;
      }
      case "ride":
        if (this.ride)
          rideOn(
            { body: b, head: this.head, arms: this.arms, legs: this.legs, knees: this.knees },
            this.ride,
          );
        break;
      case "dj":
        armL.rotation.x = -1.3 + Math.sin(t * 7) * 0.1;
        armR.rotation.x = -0.9;
        armR.rotation.z = 0.3 + Math.sin(t * 3.5) * 0.3;
        this.head.rotation.x = Math.max(0, Math.sin(t * 7)) * 0.18;
        b.position.y = Math.abs(Math.sin(t * 7)) * 0.02;
        break;
      case "stand":
        if (!gaitSettled(this.gait)) {
          stride();
          break;
        }
        b.position.y = Math.sin(t * 2.2 + this.breath) * 0.006;
        armL.rotation.z = -0.04 - Math.sin(t * 2.2) * 0.02;
        armR.rotation.z = 0.04 + Math.sin(t * 2.2) * 0.02;
        break;
    }

    if (this.crouch > 0 && (this.pose === "stand" || this.pose === "walk")) this.squat(this.crouch);
    this.updateFace(t);
    this.look.gear?.update?.(this, dt, t);
  }

  /**
   * Down on bent knees over whatever the legs are doing, the stride short: the thighs forward, the shins back, so
   * the feet stay under them, and the body lowered by what that takes off the legs, folded a little forward.
   */
  private squat(k: number): void {
    const [legL, legR] = this.rig.legs;
    const [kneeL, kneeR] = this.knees;
    const bend = 1.05 * k;
    const lean = 0.3 * k;
    const b = this.body;
    b.position.y -= this.hip * (1 - Math.cos(bend)) + 0.04 * k;
    b.rotation.x += lean;
    b.scale.y = 1 - 0.08 * k;
    for (const leg of [legL, legR]) leg.rotation.x = leg.rotation.x * (1 - 0.4 * k) - bend - lean;
    for (const knee of [kneeL, kneeR]) knee.rotation.x += bend * 2;
    this.head.rotation.x -= lean * 0.6;
  }

  private updateFace(t: number): void {
    // Blink every few seconds, and move the mouth while talking.
    const blink = t > this.blinkAt && t < this.blinkAt + 0.12;
    if (t > this.blinkAt + 0.12) this.blinkAt = t + 2 + Math.random() * 4;
    const shut = this.pose === "sleep" || (this.pose === "dance" && this.moves.shut && this.move !== null);
    let face: Face = shut ? "sleep" : this.expression;
    if (face === "neutral" && this.talking && Math.sin(t * 16) > 0) face = "talk";
    if (blink && (face === "neutral" || face === "focus" || face === "surprised")) face = "blink";
    const map = faceTexture(face);
    for (const f of this.rig.faces) if (f.map !== map) f.map = map;
  }
}
