import { lightAt } from "@tokenmaxxing/core/sky.ts";
import * as THREE from "three";
import { festiveNow } from "../../game/festive.ts";
import { lampDim } from "../../game/grid.ts";
import { skyNow, weatherNow } from "../../game/sky.ts";
import type { GraphicsSettings } from "../../settings/graphics.ts";
import { batchWithoutWarmup, SAMPLE_TIMES } from "../perf/bake.ts";
import type { RoomView } from "../rooms/rooms.ts";
import { easeWalls } from "../rooms/walls.ts";
import { Fx, meltSnow } from "../town/fx3d.ts";
import { isPropsNight } from "../town/props.ts";
import { disposeObject } from "./dispose.ts";
import type { Lens } from "./lens.ts";
import type { Pipeline, RoomLight } from "./pipeline.ts";
import { PlayerOcclusion, seeThrough } from "./seethrough.ts";

const ROOM_BACKGROUND = "#1b1f2a";
const SHADOW_FAR = 90;
/** Of a room's diagonal, how far a shadow box has to reach either way to hold all that throws one: its coast doesn't. */
const WHOLE_REACH = 0.43;
/** How deep the shadow box is then. */
const WHOLE_FAR = 170;

/** Where the picture is taken from, as the stage needs it: the rig (`rig.ts`), or the shooter's eyes. */
export interface Viewpoint {
  readonly camera: Lens;
  /** The middle of what is seen, on the floor (x, z). */
  readonly focus: THREE.Vector2;
  /** The picture's height in world units, as shown and as shadows are sized to. */
  readonly viewShown: number;
  readonly detailView: number;
  /** The shadows cover the whole room, once, rather than a box that follows the picture. */
  readonly wholeRoom?: boolean;
}

/** What the stage can ask of the renderer: the clock the room's schedules read, for working out what moves. */
export interface StageHooks {
  clock: (minutes: number | null) => void;
}

/** Hours of the day the batching probe tries (minutes since midnight), so a schedule that moves things shows. */
const PROBE_MINUTES = [120, 450, 690, 750, 870, 1010, 1200];

/**
 * Flags the room for the pipeline's static batching (`perf/bake.ts`): the still parts become a few merged meshes on
 * the baked shadow layer, the rest (anything under `userData.live` or `nobatch`) stays as built. What moves is found
 * by running the room's own animation through a few hours of the day and states of its lamps (`userData.sample`).
 */
export function batchRoom(view: RoomView, hooks: StageHooks): void {
  const toward = new THREE.Vector3();
  const root = view.group;
  let nightBeforeProbe = false;
  root.userData.bake = true;
  root.userData.sample = (t: number) => {
    const i = Math.max(0, SAMPLE_TIMES.indexOf(t));
    if (i === 0) nightBeforeProbe = isPropsNight();
    hooks.clock(PROBE_MINUTES[(i * 2) % PROBE_MINUTES.length]!);
    view.night?.(i % 2 === 1);
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    easeWalls(0.7);
    view.tick(t, 0.7, toward.set(Math.sin(a), 0, Math.cos(a)));
    if (i === SAMPLE_TIMES.length - 1) {
      hooks.clock(null);
      view.night?.(nightBeforeProbe);
      easeWalls(10);
      view.tick(0, 10, toward.set(Math.SQRT1_2, 0, Math.SQRT1_2));
    }
  };
  batchWithoutWarmup(root);
}

/**
 * A room as the renderer shows it: its scene and lights. Outdoors it also owns the sky: `Fx` (`fx3d.ts`: the
 * sky dome, sun, moon, clouds, weather and lamps) driven by the game's own clock and the server's weather.
 * Indoors the light is fixed, as the 2D game's rooms are (only the town is tinted by the hour).
 */
export class RoomStage {
  readonly scene = new THREE.Scene();
  readonly hemi = new THREE.HemisphereLight("#fff4e0", "#7a6a8a", 1.6);
  readonly sun = new THREE.DirectionalLight("#fff1d6", 2.4);
  /** Where the sun looks: near the player, so shadows follow and weather falls where they are. */
  readonly target = new THREE.Vector3();
  readonly fx: Fx | null;
  readonly occlusion: PlayerOcclusion;
  /** What the full look's light needs to know of the room (`pipeline.ts`), kept up to date by `update`. */
  private readonly light: RoomLight;
  private reach = 0;
  private darkness = 0;
  private settled = false;

  constructor(
    readonly view: RoomView,
    hooks: StageHooks,
  ) {
    const { scene, sun } = this;
    scene.background = new THREE.Color(ROOM_BACKGROUND);
    sun.userData.sun = true;
    const b = view.bounds;
    this.target.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    sun.target.position.copy(this.target);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = SHADOW_FAR;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.setReach(Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.75);
    this.place();
    scene.add(this.hemi, sun, sun.target, view.group);
    view.lights?.(scene, this.hemi, sun);
    if (view.outdoors) {
      const ref = { name: "Town", scene, sun, hemi: this.hemi, target: this.target };
      this.fx = new Fx(
        {
          stages: [ref],
          town: ref,
          current: () => "Town",
          applyNight: (on) => view.night?.(on),
        },
        { clock: skyNow, weather: weatherNow, light: lightAt, lampDim, festive: festiveNow },
      );
    } else {
      this.fx = null;
    }

    this.light = {
      bounds: view.lightBounds ?? view.bounds,
      outdoors: view.outdoors,
      glow: 0,
      dim: 1,
      sky: { elevation: 40, dark: 0, cloud: 0, tint: new THREE.Color(), tintK: 0, flash: 0 },
      wind: new THREE.Vector2(1, 0.4),
      tint: 0,
      water: view.water ?? null,
      mist: { color: new THREE.Color(), k: 0, far: 0 },
      skyHigh: new THREE.Color(ROOM_BACKGROUND),
      skyLow: new THREE.Color(ROOM_BACKGROUND),
      time: 0,
      detail: view.detail?.bind(view),
    };
    scene.userData.room = this.light;
    seeThrough(view.group);
    this.occlusion = new PlayerOcclusion(view.group);
    batchRoom(view, hooks);
    if (view.extras) scene.add(view.extras);
  }

  /** The sun's shadow box, `reach` world units either way. */
  private setReach(reach: number): void {
    // Rebuilt only after the reach moves by 8% or more: a smaller change would redraw the shadow for nothing.
    if (Math.abs(reach - this.reach) < this.reach * 0.08) return;
    this.reach = reach;
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -reach;
    s.right = s.top = reach;
    s.updateProjectionMatrix();
  }

  private place(): void {
    const { sun, target } = this;
    if (this.view.outdoors) return;
    sun.position.set(target.x - 11, 14, target.z + 7);
    sun.target.position.copy(target);
  }

  /** Shadows on or off, and how sharp (the graphics settings'). */
  applySettings(s: GraphicsSettings): void {
    const on = s.shadowMap > 0;
    this.sun.castShadow = on;
    if (on && this.sun.shadow.mapSize.x !== s.shadowMap) {
      this.sun.shadow.mapSize.set(s.shadowMap, s.shadowMap);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (this.fx) {
      this.fx.density = s.weather;
      this.fx.calm = s.reduceMotion;
    }
  }

  /**
   * Outdoors this runs the sky and returns how dark it is for the composite's exposure.
   * Weather follows the picture continuously, while the shadow box follows its stable detail scale.
   */
  update(dt: number, t: number, rig: Viewpoint): number {
    const { focus, camera } = rig;
    if (rig.wholeRoom) {
      const b = this.view.bounds;
      this.target.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
      this.setReach(Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) * WHOLE_REACH);
    } else {
      this.target.set(focus.x, 0, focus.y);
      this.setReach(Math.max(12, Math.min(34, rig.detailView * 1.4)));
    }
    if (this.fx) {
      if (!this.settled) {
        this.settled = true;
        this.fx.settle(t, camera);
      }
      this.fx.spread = Math.max(1, Math.min(2.4, rig.viewShown / 12));
      this.fx.update(dt, t, camera);
      // For the whole town at once the sun has to stand clear of all of it.
      const { sun } = this;
      const far = rig.wholeRoom ? WHOLE_FAR : SHADOW_FAR;
      if (rig.wholeRoom) {
        const from = sun.position.sub(sun.target.position).setLength(WHOLE_FAR * 0.5);
        from.add(sun.target.position);
      }
      if (sun.shadow.camera.far !== far) {
        sun.shadow.camera.far = far;
        sun.shadow.camera.updateProjectionMatrix();
      }
      this.darkness = this.fx.clockDark();
      this.fx.describe(this.light);
    } else {
      this.place();
      // Indoors nothing is snowed on, though the furniture shares the town's snowy materials.
      meltSnow();
      this.light.glow = isPropsNight() ? 1 : 0;
    }
    this.light.time = t;
    return this.darkness;
  }

  /** The haze colour at the horizon, when there is a sky. */
  horizon(): THREE.Color | null {
    return this.fx?.hasSky() ? this.fx.horizon() : null;
  }

  dispose(): void {
    this.view.dispose();
    disposeObject(this.scene);
    this.scene.clear();
  }
}

/** Feeds the composite pass what the stage's sky says. */
export function lightPipeline(pipe: Pipeline, stage: RoomStage, dark: number): void {
  const horizon = stage.horizon();
  pipe.night = dark;
  if (horizon) {
    pipe.gradient = false;
    pipe.hazeColor.copy(horizon);
  } else {
    pipe.gradient = true;
    pipe.skyTop.set(ROOM_BACKGROUND);
    pipe.skyHor.set("#252a38");
    pipe.hazeColor.copy(pipe.skyHor);
  }
}
