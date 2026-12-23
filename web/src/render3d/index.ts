import { GameMap } from "@tokenmaxxing/core/maps.ts";
import type { Rot } from "@tokenmaxxing/core/office.ts";
import { worldWall } from "@tokenmaxxing/core/range.ts";
import { DIRS, type Facing, houseTier, mapOf, ownerOfOffice, type Way } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { townGround } from "../drive/ground.ts";
import { live as cars, myCar } from "../drive/live.ts";
import { live } from "../fps/live.ts";
import { viewHooks } from "../game/camera.ts";
import { follow, townView } from "../game/follow.ts";
import { ghost, startPlace } from "../game/furniture.ts";
import { gameHits } from "../game/games.ts";
import { MAP_UP, vectorOf, wayFromYaw } from "../game/heading.ts";
import { peekHits } from "../game/houses.ts";
import { hudInset } from "../game/inset.ts";
import { chipHits, signHits } from "../game/labels.ts";
import { lookBy } from "../game/mouse.ts";
import { hover, hoverStrength } from "../game/near.ts";
import type { Renderer, Tile } from "../game/renderer.ts";
import { seasonLookNow } from "../game/seasons.ts";
import { skyNow } from "../game/sky.ts";
import { SPEED } from "../game/stroll.ts";
import { loadTrophies } from "../game/trophies.ts";
import { world } from "../game/world.ts";
import type { GraphicsSettings } from "../settings/graphics.ts";
import { hud } from "../store.ts";
import { Cars3D } from "./drive/cars3d.ts";
import {
  ChaseCamera,
  type ChaseTarget,
  type Obstructed,
  obstructedBy,
  outOf,
  roomObstructed,
} from "./engine/chase.ts";
import { tagCap } from "./engine/declutter.ts";
import type { FirstPersonShot, Lens } from "./engine/lens.ts";
import { Overlay } from "./engine/overlay.ts";
import { castAt } from "./engine/pick.ts";
import { Pipeline } from "./engine/pipeline.ts";
import { CameraRig } from "./engine/rig.ts";
import { SEE } from "./engine/seethrough.ts";
import { Eyes3D, offsetOf } from "./fps/eyes3d.ts";
import { Drops } from "./furniture/drops.ts";
import { Placer } from "./furniture/placer.ts";
import { setGeometryDetail } from "./kit/kit.ts";
import { Entities } from "./people/entities.ts";
import { angleDelta, keyDirection } from "./people/motion.ts";
import { applyGraphics } from "./perf/tiers.ts";
import {
  buildRoom,
  preloadRoom,
  prepareRoom,
  type RoomCtx,
  type RoomView,
  roomReady,
  roomsNextTo,
} from "./rooms/rooms.ts";
import { dropWarmedShops, SHOP_INSET, type ShopDisplay, type ShopId } from "./shops/catalog.ts";
import { type InstalledShops, installShops, type ShopWorld } from "./shops/index.ts";
import "./rooms/room-loaders.ts";
import "./town/room-town.ts";
import { burstCap } from "../game/world-logic.ts";
import { lightPipeline, RoomStage } from "./engine/stage3d.ts";
import { signature as trophySignature, watchShelf } from "./furniture/trophies3d.ts";
import { easeWalls } from "./rooms/walls.ts";
import { warmNearShops } from "./rooms/warm.ts";
import { Signs } from "./town/signs.ts";
import { liftSnow } from "./town/snow3d.ts";

/**
 * The 3D renderer's entry, loaded on demand (`loadRenderer`) so Three.js is never downloaded on the Low
 * tier. Return a `Renderer` (see `game/renderer.ts`), or null when 3D isn't available: the game then runs
 * on 2D. Throwing (a shader error, a lost context) also falls back, with a toast.
 */
export function create3D(): Renderer | null {
  return new Renderer3D();
}

/** The world's clock in minutes since midnight in Copenhagen, for the street's schedules. */
function minutesNow(): number {
  const w = worldWall(skyNow());
  return w.hour * 60 + w.minute + w.second / 60;
}

/** Every texture a scene's materials use, once each, for uploading ahead of its first frame. */
function texturesOf(scene: THREE.Scene): THREE.Texture[] {
  const seen = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
      for (const v of Object.values(mat)) {
        if (v instanceof THREE.Texture) seen.add(v);
      }
    }
  });
  return [...seen];
}

/** A point after projection (-1 to 1 on each axis), as window pixels over the canvas rectangle `r`. */
function projectedTo(p: THREE.Vector3, r: DOMRect): [number, number] {
  return [((p.x + 1) / 2) * r.width + r.left, ((1 - p.y) / 2) * r.height + r.top];
}

let mapIds = 0;
const mapKeys = new WeakMap<object, number>();
const mapKey = (m: object): number => {
  const known = mapKeys.get(m);
  if (known) return known;
  mapKeys.set(m, ++mapIds);
  return mapIds;
};

/** A blink between rooms: how long the screen takes to close when the server is moving us, and to open. */
const FADE_OUT_MS = 170;
const FADE_IN_MS = 360;
/** Rooms worth building before the door is taken (fixed maps, one door away), and how long after arriving to wait. */
const WARM_KINDS: readonly string[] = ["town", "inn"];
const WARM_AFTER_MS = 1500;
const TEXTURES_PER_FRAME = 6;
/** Building ahead costs a few hundred ms in all: it waits until you have stood still this long. */
const STILL_MS = 600;
/** How far a press moves (CSS pixels) before it is a drag of the picture, not a click. */
const DRAG_PX = 6;
/** The box the moving shadows are drawn for round the follow view's eye, in world units. */
const CHASE_SHADOWS: FirstPersonShot = { hands: null, shadowReach: 20 };
/** What the follow view looks at over your shoulder: its height, how far back and above, and how far ahead. */
const ON_FOOT = { eye: 1.2, distance: 3, rise: 0.75, lead: 1, side: 0.45, close: 2.4, swingMs: 1100 };
/** Indoors it stands closer and looks down more: the rooms have no ceilings. */
const INDOORS = {
  ...ON_FOOT,
  eye: 1.25,
  distance: 2.5,
  rise: 1.3,
  lead: 0.6,
  side: 0.3,
  close: 1.5,
  lowest: 0.3,
};
/** Nearer my own head than this, I am in the camera's way. */
const TOO_NEAR = 0.8;
/** It swings in behind a walk that goes away from it or across, never one that comes back toward it. */
const SWING_WITHIN = (Math.PI * 100) / 180;

/** Where a picture is taken from at eye level: the shooter's eyes, or the follow view. */
type EyeLevel = Eyes3D | ChaseCamera;

/**
 * A room shown for the first time stays under the veil until its shaders are compiled (off the main thread), so the
 * frame that links the rest isn't a freeze in view and the fade in starts after it. Never longer than this.
 */
const REVEAL_MAX_MS = 1500;

/**
 * The game, in 3D: the room the server says we are in, everyone in it as voxel people with their pets, name
 * tags and speech as DOM over the canvas, the town's sky from the game's own clock and weather, and the
 * camera following you. The state is the 2D game's (`world`): this only draws it, and turns clicks into the
 * same tiles the 2D game's input already knows what to do with.
 */
class Renderer3D implements Renderer {
  readonly kind = "3d";
  private readonly canvas = document.createElement("canvas");
  private readonly pipe: Pipeline;
  private readonly overlay = new Overlay();
  private readonly rig = new CameraRig();
  private readonly entities = new Entities(this.overlay);
  private readonly signs = new Signs(this.overlay);
  private readonly drops = new Drops();
  private readonly cars = new Cars3D(this.overlay);
  /** The shooter: its fighters as they pass by, and its picture for whoever plays or watches. */
  private readonly eyes = new Eyes3D(this.overlay);
  private wasEyes = false;
  private readonly chase = new ChaseCamera();
  /** The last frame was taken by the follow view. */
  private chasing = false;
  /** The room whose doors stand empty (`openDoors`). */
  private opened: RoomStage | null = null;
  /** The walls lowered for the follow view indoors (`outOf`). */
  private readonly cutSide = new THREE.Vector3();
  /** The room the follow view was last in: walking into another starts it behind you again. */
  private chased = "";
  private solids: { of: unknown; obstructed: Obstructed } | null = null;
  /** The follow view was on a car last frame. */
  private onCar = false;
  private readonly head = new THREE.Vector3();
  /** The camera that drew the last frame: what clicks and labels go through. */
  private lens: Lens = this.rig.camera;
  private readonly caster = new THREE.Raycaster();
  private stage: RoomStage | null = null;
  /** The town is kept while you are indoors: coming back out doesn't rebuild it. */
  private town: { stage: RoomStage; key: string } | null = null;
  private key = "";
  private room = "";
  /** A room next door, built and its shaders compiled in a quiet moment, for the frame its door is taken. */
  private ahead: { id: string; map: GameMap; stage: RoomStage } | null = null;
  /** When the current room was entered (frame clock), and whether this room's neighbour has been seen to. */
  private since = 0;
  private warmed = "";
  private stillSince = 0;
  private stillAt: [number, number] | null = null;
  /** A room built ahead whose batching and shaders are still to do (next frame). */
  private warming: {
    stage: RoomStage;
    textures: THREE.Texture[] | null;
    compiled: boolean;
    draw?: boolean;
  } | null = null;
  /** A room change waiting for the veil to close: it draws closed first, so the build happens behind it. */
  private veiled = false;
  /** A room just put on the stage that has never been drawn: kept under the veil until its shaders are in (and the town built). */
  private reveal: { since: number; pending: number; town: boolean } | null = null;
  /** Stages drawn at least once (or drawn ahead): their first frame in view is only the draw. */
  private readonly drawn = new WeakSet<RoomStage>();
  private w = 1;
  private h = 1;
  private detail: 0 | 1 | null = null;
  private shops: InstalledShops | null = null;
  private readonly placer = new Placer();
  private last = 0;
  private settings: GraphicsSettings | null = null;
  private labelsAll = false;
  private fail?: (reason: string) => void;
  private selfAt: [number, number] | null = null;
  private drag: { x: number; y: number; id: number; moving: boolean } | null = null;
  private errored = 0;
  private hooks3d: Required<typeof viewHooks> | null = null;
  private framing: { view: number; bounds: RoomView["bounds"] } | null = null;
  /** While a room works out what moves (`batch.ts`), the hour its schedules read. */
  private probeMinutes: number | null = null;
  private readonly hooks = { clock: (m: number | null) => (this.probeMinutes = m) };
  private readonly off: (() => void)[] = [];
  /** What the last frame cost, for the debug handle. */
  readonly stats = { frames: 0, builds: 0, lastBuildMs: 0, lastGap: 0, cpuMs: 0, entityMs: 0 };

  private readonly lost = (e: Event) => {
    e.preventDefault();
    this.fail?.("the graphics context was lost");
  };

  constructor() {
    this.canvas.id = "world";
    this.canvas.style.imageRendering = "auto";
    this.pipe = new Pipeline(this.canvas);
    // Draw calls and triangles are counted over the whole frame (the passes), reset by hand.
    this.pipe.renderer.info.autoReset = false;
    this.canvas.addEventListener("webglcontextlost", this.lost);
    // The HUD's item icons share this look: their shaders compile in idle time, not when the first shop opens.
    void import("./icons.ts").then((m) => m.warmIcons());
  }

  mount(host: HTMLElement): void {
    host.append(this.canvas);
    this.overlay.mount(host);
    // The 2D game's click targets are in canvas pixels; they are not ours.
    for (const hits of [chipHits, signHits, peekHits, gameHits]) hits.length = 0;
    this.hooks3d = {
      zoom: (step) => (this.chasing ? this.chase.zoom(step) : this.rig.zoom(step)),
      zoomBy: (steps) => (this.chasing ? this.chase.zoom(steps) : this.rig.zoom(steps, true)),
      rotate: (step) => (this.chasing ? this.chase.turn(step) : this.rig.rotate(step)),
      way: (x, y, analog) => this.way(x, y, analog),
      freeYaw: () => (this.chasing ? this.chase.yaw : null),
      busy: () => this.shops?.panel.isOpen ?? false,
      look: (dx, dy) => {
        if (this.chasing) this.chase.orbitBy(dx, dy);
      },
      swap: () => townView.swap(),
      shop: (_shop, x, y) => this.openShelf(x, y),
      toss: (x, y) => this.stage?.view.onToss?.(x, y),
      ghost: (g) => this.showGhost(g),
    };
    Object.assign(viewHooks, this.hooks3d);
    cars.pick = (x, y) => {
      const ray = this.rayAt(x, y);
      return ray && world.room === "town" ? this.cars.pick(ray) : null;
    };
    this.off.push(() => {
      cars.pick = null;
    });
    const saveZoom = () => this.rig.flushZoom();
    window.addEventListener("pagehide", saveZoom);
    this.off.push(() => window.removeEventListener("pagehide", saveZoom));
    // Panning: drag the picture (the left or middle button, or one finger); it settles back on you when you
    // walk on. Two fingers pinch and twist instead (`touch.ts`). A press only pans once it has moved a few
    // pixels, and the click that ends a drag is swallowed, so a drag never walks you anywhere.
    const fingers = new Set<number>();
    let dragged = false;
    const down = (e: PointerEvent) => {
      dragged = false;
      if (e.pointerType === "touch") fingers.add(e.pointerId);
      // In the follow view the right button drags the view round too.
      const last = this.chasing ? 2 : 1;
      if (fingers.size > 1 || e.button < 0 || e.button > last) {
        this.drag = null;
        return;
      }
      if (e.button === 1) e.preventDefault();
      this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moving: e.button === 1 };
      // Holding the right button looks round, with no cursor in the way.
      if (this.chasing && e.button === 2) {
        this.drag.moving = true;
        this.canvas.setPointerCapture(e.pointerId);
        this.canvas.style.cursor = "none";
      }
    };
    const move = (e: PointerEvent) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      if (!d.moving) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_PX) return;
        d.moving = true;
        this.canvas.setPointerCapture(e.pointerId);
      }
      const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
      if (this.chasing) this.chase.orbitBy(...(e.buttons & 2 ? lookBy(dx, dy) : ([dx, dy] as const)));
      else this.rig.panBy(e.clientX - d.x, e.clientY - d.y, this.h);
      d.x = e.clientX;
      d.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (this.drag?.id !== e.pointerId) return;
      dragged = this.drag.moving && e.button !== 2;
      this.drag = null;
      this.canvas.style.cursor = "";
    };
    // In the capture phase and before the shops' own: nothing else hears the click.
    const click = (e: MouseEvent) => {
      if (dragged) e.stopImmediatePropagation();
      dragged = false;
    };
    this.canvas.addEventListener("pointerdown", down);
    this.canvas.addEventListener("pointermove", move);
    this.canvas.addEventListener("pointerup", up);
    this.canvas.addEventListener("pointercancel", up);
    this.canvas.addEventListener("click", click, true);
    this.canvas.addEventListener("auxclick", (e) => e.preventDefault());
    // The right button looks round in the follow view: no walking there to take something.
    this.canvas.addEventListener("contextmenu", (e) => {
      if (!this.chasing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    });
    this.off.push(() => {
      this.canvas.removeEventListener("pointerdown", down);
      this.canvas.removeEventListener("pointermove", move);
      this.canvas.removeEventListener("pointerup", up);
      this.canvas.removeEventListener("pointercancel", up);
      this.canvas.removeEventListener("click", click, true);
    });
    this.shops = installShops(this.shopWorld);
    this.bindShopping();
    // The QA and perf scripts drive and read the renderer through this.
    Object.assign(window, { __r3d: this });
  }

  onFail(cb: (reason: string) => void): void {
    this.fail = cb;
  }

  // MARK: Rooms

  /** The Office's wallpaper and floor as just chosen (the server's snapshot, which replaces the map, supersedes it). */
  private decorNow: { base: GameMap; map: GameMap } | null = null;

  /** Puts a wallpaper and floor on the Office at once: the room is built again from its map with them. */
  private applyDecor(d: { wall?: string; floor?: string }): void {
    if (ownerOfOffice(world.room) === null) return;
    const base = world.map;
    const m = this.decorNow?.base === base ? this.decorNow.map : base;
    this.decorNow = { base, map: new GameMap(m.id, m.name, m.rows, m.x0, m.y0, { ...m.decor, ...d }) };
    this.key = "";
  }

  private ctx(): RoomCtx {
    const map = this.decorNow && this.decorNow.base === world.map ? this.decorNow.map : world.map;
    return {
      map,
      companies: [...world.companies.values()],
      minutes: () => this.probeMinutes ?? minutesNow(),
    };
  }

  /** The town's identity, worked out once per list of companies (`setCompanies` replaces the map each time). */
  private preparing: string | null = null;
  private townKey: { companies: typeof world.companies; key: string } | null = null;

  /**
   * What identifies the room as drawn: the room itself, and for the town what its houses look like (each
   * company's plot, tier and brand: a new company, a house that grew or a new logo is a new town).
   */
  private roomKey(): string {
    if (world.room !== "town") {
      // An office's shelf of trophies is asked for while you are there; a new trophy builds the room again.
      const owner = ownerOfOffice(world.room);
      if (owner !== null) void watchShelf(owner, performance.now(), loadTrophies);
      return `${world.room}:${mapKey(world.map)}${owner === null ? "" : `:${trophySignature(owner)}`}`;
    }
    return this.townIdentity();
  }

  /** What the town looks like now: its companies' plots, tiers, brands. */
  private townIdentity(): string {
    if (this.townKey?.companies !== world.companies)
      this.townKey = {
        companies: world.companies,
        key: `town:${[...world.companies.values()]
          .map(
            (c) =>
              `${c.plot}.${houseTier(c.topTokens30d ?? c.tokens30d, c.members)}.${c.brand?.roof ?? ""}${c.brand?.logo ?? ""}.${c.deskFleet ?? 0}`,
          )
          .sort()
          .join()}`,
      };
    return `${this.townKey.key}:${seasonLookNow().key}`;
  }

  /** The stage for `world.room`, built (and the people cleared) when the room changes; null while it is not ready. */
  private ensureStage(now: number): RoomStage | null {
    const key = this.roomKey();
    if (this.stage && key === this.key) return this.stage;
    if (!roomReady(world.room)) {
      // The room's code is not in yet: the old room stays under the veil until it is (the next door is preloaded, so this is rare).
      if (this.preparing !== world.room) {
        const id = world.room;
        this.preparing = id;
        void prepareRoom(id)
          .catch((e) => console.error("3D room code:", e))
          .finally(() => {
            if (this.preparing === id) this.preparing = null;
          });
      }
      return null;
    }
    const roomChanged = world.room !== this.room;
    // Nothing next door was ready: close the veil first and build on the frame after, so the stall is under black
    // rather than the old room freezing in view.
    const veilFirst =
      roomChanged &&
      this.stage &&
      !this.veiled &&
      this.overlay.faded < 0.95 &&
      !this.settings?.reduceMotion &&
      !this.aheadFor(key);
    if (veilFirst) {
      this.veiled = true;
      this.overlay.snapFade(1);
      return null;
    }
    this.veiled = false;
    const t0 = performance.now();
    const old = this.stage;
    this.entities.group.removeFromParent();
    this.drops.group.removeFromParent();
    this.cars.group.removeFromParent();
    if (roomChanged) {
      this.entities.clear();
      this.cars.clear();
    }
    this.drops.clear();
    let next: RoomStage;
    if (world.room === "town" && this.town?.key === key) next = this.town.stage;
    else if (
      this.ahead?.id === world.room &&
      this.ahead.map === world.map &&
      key === `${world.room}:${mapKey(world.map)}`
    ) {
      next = this.ahead.stage;
      this.ahead = null;
    } else {
      next = new RoomStage(buildRoom(world.room, this.ctx()), this.hooks);
      if (world.room === "town") {
        this.forgetTown();
        this.town = { stage: next, key };
      }
    }
    if (old && old !== next) {
      if (old === this.town?.stage) old.view.leave?.();
      else old.dispose();
    }
    next.scene.add(this.entities.group, this.drops.group);
    if (world.room === "town") next.scene.add(this.cars.group);
    if (world.room === "town") this.eyes.mount(next.scene);
    else this.eyes.unmount();
    this.stage = next;
    this.key = key;
    this.room = world.room;
    if (this.settings) next.applySettings(this.settings);
    const view = next.view;
    this.framing = { view: view.view, bounds: view.bounds };
    this.rig.frame(this.framing);
    this.rig.setAspect(this.w / this.h);
    // The walls as this camera wants them before the room is first seen: no lowering or rising on the way in.
    easeWalls(10);
    view.tick(now / 1000, 10, this.rig.towardCamera());
    this.selfAt = null;
    if (roomChanged) {
      this.shops?.panel.close();
      this.shops?.panel.tip(null);
      this.placer.cancel();

      const calm = this.settings?.reduceMotion ?? false;
      this.overlay.snapFade(calm ? 0 : 1);
      if (calm || this.drawn.has(next)) this.overlay.fadeTowards(0, calm ? 0 : FADE_IN_MS, now);
      else this.hold(next, now);
    }
    this.stats.builds++;
    this.stats.lastBuildMs = performance.now() - t0;
    if (roomChanged) {
      this.since = now;
      this.warmed = "";
      const near = roomsNextTo(world.room);
      if (this.ahead && !near.includes(this.ahead.id)) this.dropAhead();
      for (const n of near) preloadRoom(n);
    }
    return next;
  }

  /** Disposes the kept town, unless it is the stage on screen, and forgets it. */
  private forgetTown(): void {
    if (this.town && this.town.stage !== this.stage) this.town.stage.dispose();
    this.town = null;
  }

  /** Builds the town for `key` in place of the one kept. */
  private newTown(key: string): RoomStage {
    const stage = new RoomStage(buildRoom("town", { ...this.ctx(), map: mapOf("town") }), this.hooks);
    this.forgetTown();
    this.town = { stage, key };
    return stage;
  }

  /**
   * Behind the veil, a room never drawn: its first frame's batching now and its shaders compiling off the main
   * thread, the veil opening only once they are in (`frame`). If the town isn't built (the page opened indoors, or
   * its houses changed), it is built here too, under the same veil: every way out ends there, and building it on the
   * frame its door is taken is the longest freeze in the game.
   */
  private hold(stage: RoomStage, now: number): void {
    this.reveal = { since: now, pending: 0, town: world.room !== "town" };
    this.compiling(this.warmNow(stage));
    void prepareRoom("town").catch(() => {});
    this.townBehindVeil();
  }

  /** One more compile the veil waits for. */
  private compiling(done: Promise<unknown>): void {
    const reveal = this.reveal;
    if (!reveal) return;
    reveal.pending++;
    void done.then(() => {
      reveal.pending--;
    });
  }

  /** While the veil is shut on a room that isn't the town: the town built (and compiling) too, if it isn't kept. */
  private townBehindVeil(): void {
    if (!this.reveal?.town || !this.settings || !roomReady("town")) return;
    this.reveal.town = false;
    const key = this.townIdentity();
    if (this.town?.key === key) return;
    const town = this.newTown(key);
    town.applySettings(this.settings);
    this.compiling(this.warmNow(town));
    // Its textures and the one draw ahead are left to `warmAhead`'s last steps.
    this.warming = { stage: town, textures: texturesOf(town.scene), compiled: true };
  }

  /** A stage's first-frame CPU work now, and its shaders compiling in parallel; resolves when they are linked. */
  private warmNow(stage: RoomStage): Promise<unknown> {
    this.pipe.prepare(stage.scene);
    stage.fx?.rescan();
    return this.pipe.renderer.compileAsync(stage.scene, this.rig.camera).catch(() => {});
  }

  /** Whether the room for `key` is already built (the kept town, or the one built ahead). */
  private aheadFor(key: string): boolean {
    if (world.room === "town") return this.town?.key === key;
    return this.ahead?.id === world.room && this.ahead.map === world.map;
  }

  private dropAhead(): void {
    this.ahead?.stage.dispose();
    this.ahead = null;
  }

  /**
   * In a quiet moment after arriving, builds the room one door away that is worth it (the town, the Tavern) and
   * starts its shaders compiling in parallel with the page, so taking the door doesn't build and compile on the
   * frame it opens. One step a frame, once per room.
   */
  private warmAhead(now: number): void {
    if (this.warming) {
      // Batching is the heavy step and waits for you to stand still; texture uploads are small enough to go on meanwhile.
      const w = this.warming;
      if (!w.draw && (now - this.stillSince > STILL_MS || (w.textures && w.compiled))) this.finishAhead();
      return;
    }
    if (!this.settings || !this.stage || this.warmed === this.room || world.portalPending) return;
    // Not before the room has been shown a while and the walk has stopped, and not while frames are stalling.
    const tooSoon = now - this.since < WARM_AFTER_MS || now - this.stillSince < STILL_MS;
    if (tooSoon || this.stats.lastGap > 40) return;
    const id = roomsNextTo(world.room).find((k) => WARM_KINDS.includes(k) && roomReady(k));
    this.warmed = this.room;
    if (!id) return;
    let stage: RoomStage;
    if (id === "town") {
      const key = this.townIdentity();
      if (this.town?.key === key) return;
      stage = this.newTown(key);
    } else {
      const map = mapOf(id as never);
      if (this.ahead?.id === id && this.ahead.map === map) return;
      this.dropAhead();
      stage = new RoomStage(buildRoom(id as never, { ...this.ctx(), map }), this.hooks);
      this.ahead = { id, map, stage };
    }
    stage.applySettings(this.settings);
    this.warming = { stage, textures: null, compiled: false };
  }

  /**
   * The rest of warming, one small step a frame so none is a hitch: batching, then the shaders (compiled off the
   * main thread), then the textures (a Tavern's are thirty-odd uploads) a few at a time.
   */
  private finishAhead(): void {
    const w = this.warming;
    if (!w) return;
    if (w.stage !== this.ahead?.stage && w.stage !== this.town?.stage) {
      this.warming = null;
      return;
    }
    if (!w.textures) {
      this.pipe.prepare(w.stage.scene);
      w.stage.fx?.rescan();
      w.textures = [];
      return;
    }
    if (!w.compiled) {
      w.compiled = true;
      w.textures = texturesOf(w.stage.scene);
      this.pipe.renderer.compileAsync(w.stage.scene, this.rig.camera).catch(() => {});
      return;
    }
    const start = performance.now();
    for (let i = 0; i < TEXTURES_PER_FRAME && w.textures.length; i++) {
      this.pipe.renderer.initTexture(w.textures.shift()!);
      if (performance.now() - start >= 3) break;
    }
    if (!w.textures.length) w.draw = true;
  }

  /**
   * The last warming step: draws the room once into the picture buffer, so the frame it is first shown on has its
   * geometry on the GPU and every shader linked (the compile above misses the shadow and ambient passes). It runs
   * just before the real frame, which draws over it, so it is never shown.
   */
  private drawAhead(): void {
    const w = this.warming;
    if (!w?.draw) return;
    this.warming = null;
    this.drawn.add(w.stage);
    const b = w.stage.view.bounds;
    const r = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.8;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const aspect = this.w / this.h;
    const cam = new THREE.OrthographicCamera(-r * aspect, r * aspect, r, -r, 0.1, 400);
    cam.position.set(cx + r, r * 1.2, cz + r);
    cam.lookAt(cx, 0, cz);
    cam.updateMatrixWorld();
    lightPipeline(this.pipe, w.stage, 0);
    this.pipe.render(w.stage.scene, cam, this.w, this.h);
  }

  // MARK: Frame

  frame(now: number): void {
    const started = performance.now();
    this.pipe.renderer.info.reset();
    const dt = this.last ? Math.min(100, Math.max(0.1, now - this.last)) : 16;
    this.last = now;
    const stage = this.ensureStage(now);
    if (!stage) {
      this.waiting(now);
      return;
    }
    // A new room's shaders still compiling (or the town still to build): the veil stays shut a moment longer.
    if (this.reveal) this.townBehindVeil();
    if (this.reveal && (this.reveal.pending || this.reveal.town) && now - this.reveal.since < REVEAL_MAX_MS) {
      this.overlay.stepFade(now);
      return;
    }
    const view = stage.view;
    const t = now / 1000;
    const calm = this.settings?.reduceMotion ?? false;
    if (this.eyes.isOn) {
      this.eyeFrame(stage, now, dt, calm);
      this.stats.cpuMs += (performance.now() - started - this.stats.cpuMs) * 0.05;
      return;
    }
    const driven = world.room === "town" ? this.drivenTarget(view) : null;
    // A car seen from above keeps the town view, whatever the view on foot.
    if (this.onCar && !myCar()) townView.leftCar();
    this.onCar = driven !== null;
    // Furniture is placed from above: it is easier to aim.
    if ((driven || (townView.follow && !myCar())) && !ghost.mode) {
      this.chaseFrame(stage, now, dt, calm, driven);
      this.stats.cpuMs += (performance.now() - started - this.stats.cpuMs) * 0.05;
      return;
    }
    if (this.wasEyes || this.chasing) this.leaveEyeLevel();
    this.lens = this.rig.camera;

    // The camera: on you, off the room's edges, a pan easing back once you walk on.
    const me = this.carSpot(view) ?? this.entities.positionOf(world.selfId) ?? this.spotOf(view);
    const focus = me ?? [
      (view.bounds.minX + view.bounds.maxX) / 2,
      (view.bounds.minZ + view.bounds.maxZ) / 2,
    ];
    // Walking on from where the pan was set makes the pan ease back to you.
    const walkedOn =
      !!me && !!this.selfAt && Math.hypot(me[0] - this.selfAt[0], me[1] - this.selfAt[1]) > 0.7;
    if (this.rig.panned() && walkedOn) this.rig.easePan(dt);
    if (!this.rig.panned() || !this.selfAt) this.selfAt = me ? [me[0], me[1]] : null;
    const mine = world.avatars.get(world.selfId);
    // Standing still during a zoom isn't idle time. Save speculative room work for after
    // the camera has settled, including the frame that sharpens the shadows again.
    const zooming = this.rig.zooming;
    if (
      mine &&
      world.room === "town" &&
      !zooming &&
      !world.portalPending &&
      now - this.since > WARM_AFTER_MS &&
      this.stats.lastGap < 40
    )
      warmNearShops(world.map, mine.x, mine.y);
    if (this.insetSeen !== hudInset.version) {
      this.insetSeen = hudInset.version;
      this.applyInsets();
    }
    if (
      zooming ||
      !me ||
      !this.stillAt ||
      Math.hypot(me[0] - this.stillAt[0], me[1] - this.stillAt[1]) > 0.05
    ) {
      this.stillAt = me ? [me[0], me[1]] : null;
      this.stillSince = now;
    }
    this.rig.update(dt, focus[0], focus[1], calm);
    const camera = this.rig.camera;
    camera.updateMatrixWorld();

    // The fade over a door: close it when the server is moving us, open it in the new room (ensureStage).
    // A new room's first frame is drawn under the veil (linking what the compile missed); it opens from the next.
    if (this.reveal) this.overlay.snapFade(1);
    else if (world.portalPending && !calm) this.overlay.fadeTowards(1, FADE_OUT_MS, now);
    else if (this.overlay.faded > 0 && !world.portalPending)
      this.overlay.fadeTowards(0, calm ? 0 : FADE_IN_MS, now);
    this.overlay.stepFade(now);
    this.focusLabels(view, me, now);

    const e0 = performance.now();
    try {
      this.entities.update(now, dt, view, camera);
      this.signs.update(view, camera);
      this.drops.update(view, t);
      if (world.room === "town") this.cars.update(now, dt, view, camera, calm);
      if (world.room === "town" && (this.eyes.isBusy || this.fought))
        this.eyes.update(now, dt, offsetOf(view), camera, [this.w, this.h], calm);
      this.fought = this.eyes.isBusy;
      view.frame?.({
        now,
        t,
        dt: dt / 1000,
        camera,
        overlay: this.overlay,
        me,
        calm,
        density: this.settings?.weather ?? 1,
      });
    } catch (e) {
      // A bad look or label shouldn't take the whole picture down; say so once in a while.
      if (this.errored++ % 300 === 0) console.error("3D entities:", e);
    }
    this.stats.entityMs += (performance.now() - e0 - this.stats.entityMs) * 0.05;

    const dark = stage.update(dt / 1000, t, this.rig);
    // Under the veil (a room's first frame, after its batching probe turned the walls every way): settle them.
    easeWalls(this.reveal ? 10 : dt / 1000);
    view.tick(t, dt / 1000, this.rig.towardCamera());
    lightPipeline(this.pipe, stage, dark);
    this.seeSelf(stage, me, camera, dt / 1000, calm);
    this.drawPending(stage, now, dark);
    this.pipe.followed = this.entities.bodiesOf(world.selfId);
    this.pipe.render(stage.scene, camera, this.w, this.h, this.rig.detailView);
    this.drawn.add(stage);
    this.reveal = null;
    this.stats.frames++;
    this.stats.lastGap = dt;
    if (!zooming) this.warmAhead(now);
    this.stats.cpuMs += (performance.now() - started - this.stats.cpuMs) * 0.05;
  }

  /** The shooter had something to draw last frame: one more, to clear it away. */
  private fought = false;

  /** The labels near the player, and near what the pointer is on, are the ones that show. */
  private focusLabels(view: RoomView, me: readonly [number, number] | null, now: number): void {
    const reveal = hoverStrength(now);
    this.overlay.focusAt(
      this.labelsAll ? null : (me as [number, number] | null),
      reveal > 0 ? view.toWorld(hover.x, hover.y) : null,
      reveal,
    );
  }

  /**
   * The town built behind the veil: its textures and one draw now too, while nothing shows, so the first frame
   * outside links no shaders (the compile misses the shadow and blocky passes, and they are most of it).
   */
  private drawPending(stage: RoomStage, now: number, dark: number): void {
    const w = this.warming;
    if (this.reveal && w && w.stage === this.town?.stage && w.stage !== stage) {
      for (const tex of w.textures ?? []) this.pipe.renderer.initTexture(tex);
      Object.assign(w, { textures: [], compiled: true, draw: true });
    }
    if (this.warming?.draw && (this.reveal || now - this.stillSince > STILL_MS)) {
      this.drawAhead();
      lightPipeline(this.pipe, stage, dark);
    }
  }

  /** A frame through the shooter's eyes. */
  private eyeFrame(stage: RoomStage, now: number, dt: number, calm: boolean): void {
    const { eyes, overlay } = this;
    const { view } = stage;
    if (!this.wasEyes) {
      if (this.chasing) this.leaveEyeLevel();
      this.wasEyes = true;
      overlay.layer.classList.add("eyes");
      this.atEyeLevel();
    }
    if (this.reveal) overlay.snapFade(1);
    else overlay.fadeTowards(0, calm ? 0 : FADE_IN_MS, now);
    overlay.stepFade(now);
    const offset = offsetOf(view);
    eyes.aim(this.w, this.h, offset, now, calm);
    const { camera } = eyes;
    this.lens = camera;
    try {
      this.entities.update(now, dt, view, camera);
      this.drops.update(view, now / 1000);
      this.cars.update(now, dt, view, camera, calm);
      this.pipe.shot = eyes.update(now, dt, offset, camera, [this.w, this.h], calm);
      this.animate(view, camera, now, dt, calm, [camera.position.x, camera.position.z]);
    } catch (e) {
      if (this.errored++ % 300 === 0) console.error("3D shooter:", e);
    }
    this.drawEyeLevel(stage, eyes, now, dt);
    live.drawnAt = now;
  }

  /** A frame from behind you, or behind the car a driver says to follow. */
  private chaseFrame(
    stage: RoomStage,
    now: number,
    dt: number,
    calm: boolean,
    driven: ChaseTarget | null,
  ): void {
    const { chase, overlay } = this;
    const { view } = stage;
    if (this.wasEyes) this.leaveEyeLevel();
    // Coming through a door, or into the view, starts behind you. A rebuilt room is the same place.
    const entering = !this.chasing || this.chased !== world.room;
    if (entering) {
      chase.snap();
      this.chased = world.room;
    }
    if (!this.chasing) {
      this.chasing = true;
      this.atEyeLevel();
    }
    const me = this.carSpot(view) ?? this.entities.positionOf(world.selfId) ?? this.spotOf(view);
    const target = driven ?? this.walkTarget(view, me, calm, entering);
    chase.setAspect(this.w / this.h);
    chase.lookBack(follow.lookBack);
    const town = world.room === "town";
    const obstructed = town ? this.obstructed(view) : roomObstructed(world.map, (x, z) => view.toTile(x, z));
    chase.update(dt, target, obstructed, calm);
    const { camera } = chase;
    this.lens = camera;
    this.entities.hideSelf = !!me && camera.position.distanceTo(this.head.set(me[0], 1, me[1])) < TOO_NEAR;

    if (this.reveal) overlay.snapFade(1);
    else if (world.portalPending && !calm) overlay.fadeTowards(1, FADE_OUT_MS, now);
    else if (overlay.faded > 0 && !world.portalPending) overlay.fadeTowards(0, calm ? 0 : FADE_IN_MS, now);
    overlay.stepFade(now);
    this.focusLabels(view, me, now);
    const mine = world.avatars.get(world.selfId);
    if (town && mine && !world.portalPending && now - this.since > WARM_AFTER_MS && this.stats.lastGap < 40)
      warmNearShops(world.map, mine.x, mine.y);
    if (!me || !this.stillAt || Math.hypot(me[0] - this.stillAt[0], me[1] - this.stillAt[1]) > 0.05) {
      this.stillAt = me ? [me[0], me[1]] : null;
      this.stillSince = now;
    }
    this.pipe.shot = CHASE_SHADOWS;
    try {
      this.entities.update(now, dt, view, camera);
      this.signs.update(view, camera);
      this.drops.update(view, now / 1000);
      this.cars.update(now, dt, view, camera, calm);
      // The shooter's fighters are still in the streets, seen from here too.
      if (town && (this.eyes.isBusy || this.fought))
        this.eyes.update(now, dt, offsetOf(view), camera, [this.w, this.h], calm);
      this.fought = this.eyes.isBusy;
      this.animate(view, camera, now, dt, calm, me);
    } catch (e) {
      if (this.errored++ % 300 === 0) console.error("3D follow view:", e);
    }
    this.drawEyeLevel(stage, chase, now, dt);
    this.warmAhead(now);
  }

  /** Nothing is cut away round somebody at eye level. */
  private atEyeLevel(): void {
    SEE.value.w = 0;
    this.pipe.followed = [];
  }

  private animate(
    view: RoomView,
    camera: Lens,
    now: number,
    dt: number,
    calm: boolean,
    me: [number, number] | null,
  ): void {
    view.frame?.({
      now,
      t: now / 1000,
      dt: dt / 1000,
      camera,
      overlay: this.overlay,
      me,
      calm,
      density: this.settings?.weather ?? 1,
    });
  }

  /** The end of a frame at eye level: the sky and shadows for that viewpoint, and the picture. */
  private drawEyeLevel(stage: RoomStage, from: EyeLevel, now: number, dt: number): void {
    const { view } = stage;
    const t = now / 1000;
    const dark = stage.update(dt / 1000, t, from);
    easeWalls(this.reveal ? 10 : dt / 1000);
    const cut = view.outdoors ? from.towardCamera() : outOf(from.camera.position, view.bounds, this.cutSide);
    view.tick(t, dt / 1000, cut);
    this.openDoors(stage, !view.outdoors && cut.lengthSq() > 0);
    lightPipeline(this.pipe, stage, dark);
    if (from === this.chase) {
      this.drawPending(stage, now, dark);
      this.pipe.shot = CHASE_SHADOWS;
    }
    this.pipe.render(stage.scene, from.camera, this.w, this.h, from.detailView);
    this.drawn.add(stage);
    this.reveal = null;
    this.stats.frames++;
    this.stats.lastGap = dt;
  }

  /** Whether the way out stands empty (`userData.leaf`), for a camera that looks in through it. */
  private openDoors(stage: RoomStage, open: boolean): void {
    if (this.opened === (open ? stage : null)) return;
    for (const s of new Set([this.opened, stage]))
      s?.scene.traverse((o) => {
        if (o.userData.leaf) o.visible = !(open && s === stage);
      });
    this.opened = open ? stage : null;
  }

  /** Back to the town from above: the camera on you again, wherever you came out. */
  private leaveEyeLevel(): void {
    this.wasEyes = false;
    this.chasing = false;
    if (this.stage) this.openDoors(this.stage, false);
    this.entities.hideSelf = false;
    this.pipe.shot = null;
    this.overlay.layer.classList.remove("eyes");
    this.selfAt = null;
  }

  /** The follow view's target on foot: you, and the way you are walking unless that is back toward the camera. */
  private walkTarget(
    view: RoomView,
    me: [number, number] | null,
    calm: boolean,
    entering: boolean,
  ): ChaseTarget {
    const a = world.avatars.get(world.selfId);
    const shape = world.room === "town" ? ON_FOOT : INDOORS;
    // Walking freely the figure is where the controls have it, this very frame.
    const [x, z] = a?.free ? view.toWorld(a.free.x, a.free.y) : (me ?? [0, 0]);
    const yaw = this.chase.yaw;
    // Coming into the view, start behind the way you face.
    if (entering && a) {
      const [fx, fz] = DIRS[a.facing];
      return { x, z, a: Math.atan2(fz, fx), speed: 0, wide: 0, ...shape };
    }
    const free = a?.free;
    const ahead = !calm && !!free && free.speed > 0.5 && Math.abs(angleDelta(yaw, free.a)) < SWING_WITHIN;
    // The lens opens a little at a run.
    const wide = free && free.speed > SPEED.walk * 1.2 && !calm ? 0.45 : 0;
    return { x, z, a: ahead ? free!.a : yaw, speed: ahead ? free!.speed : 0, wide, followMs: 35, ...shape };
  }

  /** The car the camera is to follow (`game/follow.ts`, in tiles), in the room's units. */
  private drivenTarget(view: RoomView): ChaseTarget | null {
    const at = follow.target?.();
    if (!at) return null;
    const [ox, oz] = offsetOf(view);
    return { ...at, x: at.x + ox, z: at.z + oz };
  }

  /** Where the car I'm in is, in the room's units. */
  private carSpot(view: RoomView): [number, number] | null {
    const car = world.room === "town" ? myCar() : null;
    return car ? view.toWorld(car.x - 0.5, car.y - 0.5) : null;
  }

  /** What the camera may not go through: the town's solids, the ones cars are driven into. */
  private obstructed(view: RoomView): Obstructed {
    const { solids } = townGround();
    if (this.solids?.of !== solids)
      this.solids = { of: solids, obstructed: obstructedBy(solids, offsetOf(view)) };
    return this.solids.obstructed;
  }

  /**
   * The grid way a push on screen means. From behind, it is the nearest of the eight to where the camera looks. In
   * the town view a key keeps its own diagonal of the screen at any turn, and a stick goes where it points.
   */
  private way(x: number, y: number, analog: boolean): Way | null {
    if (this.chasing) return wayFromYaw(this.chase.yaw, x, y);
    const az = this.rig.azimuth;
    if (analog) return wayFromYaw(Math.atan2(-Math.cos(az), -Math.sin(az)), x, y);
    const keys: Facing[] = [];
    if (x) keys.push(keyDirection(x > 0 ? "right" : "left", this.rig.quarter));
    if (y) keys.push(keyDirection(y > 0 ? "up" : "down", this.rig.quarter));
    return wayFromYaw(MAP_UP, ...vectorOf(keys));
  }

  /** While a room's code is on its way: the last room, frozen, under a closing veil. */
  private waiting(now: number): void {
    const stage = this.stage;
    this.overlay.fadeTowards(1, this.settings?.reduceMotion ? 0 : FADE_OUT_MS, now);
    this.overlay.stepFade(now);
    if (!stage) return;
    stage.update(0, now / 1000, this.rig);
    this.pipe.render(stage.scene, this.rig.camera, this.w, this.h, this.rig.detailView);
  }

  /** Where you stand in the room's units, from the game state: before your body has been drawn (a new room). */
  private spotOf(view: RoomView): [number, number] | null {
    const a = world.avatars.get(world.selfId);
    return a ? view.toWorld(a.x, a.y) : null;
  }

  private readonly seeAt = new THREE.Vector3();
  private readonly seeDepth = new THREE.Vector3();

  /** Where the ring that cuts trees and roofs away round you is, in render pixels. */
  private seeSelf(
    stage: RoomStage,
    me: [number, number] | null | undefined,
    camera: THREE.OrthographicCamera,
    dt: number,
    calm: boolean,
  ): void {
    if (!me) {
      SEE.value.w = 0;
      return;
    }
    const at = this.seeAt.set(me[0], 0.9, me[1]);
    const reveal = stage.occlusion.update(at, camera, dt, calm);
    const depth = -this.seeDepth.copy(at).applyMatrix4(camera.matrixWorldInverse).z;
    at.project(camera);
    const ratio = this.pipe.renderer.getPixelRatio();
    SEE.value.set(
      (at.x * 0.5 + 0.5) * this.w * ratio,
      (at.y * 0.5 + 0.5) * this.h * ratio,
      depth,
      (this.h / this.rig.viewShown) * 0.95 * ratio * Math.sqrt(reveal),
    );
  }

  private insetSeen = -1;

  private applyInsets(): void {
    const i = hudInset;
    this.rig.setInsets(i.left, i.top, i.right, i.bottom, this.w, this.h);
  }

  resize(w: number, h: number, _dpr: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.overlay.resize(this.w, this.h);
    this.rig.setAspect(this.w / this.h);
    this.applyInsets();
    if (this.settings) this.setQuality(this.settings);
  }

  setQuality(s: GraphicsSettings): void {
    this.settings = s;
    this.labelsAll = s.labels === "all";
    this.entities.calm = s.reduceMotion;
    this.entities.maxBursts = burstCap(s.weather);
    this.entities.maxTags = tagCap(s.tier);
    applyGraphics(this.pipe, s);
    liftSnow(this.pipe.style !== "voxel");
    // Medium builds lean rooms (plain boxes, fewer segments); a change of tier rebuilds what is built.
    const detail = s.tier === "medium" ? 0 : 1;
    if (detail !== this.detail) {
      const changed = this.detail !== null;
      this.detail = detail;
      setGeometryDetail(detail);
      if (changed) {
        this.forgetTown();
        this.key = "";
      }
    }
    this.stage?.applySettings(s);
    this.town?.stage.applySettings(s);
  }

  // MARK: Shops

  /** What the buy panel needs of this world (`render3d/shops`). */
  private readonly shopWorld: ShopWorld = {
    previewLook: (look) => this.entities.previewLook(look),
    renderStyle: () => ({
      style: this.pipe.style === "voxel" ? "voxel" : "classic",
      pixelSize: this.pipe.pixelSize,
      night: this.pipe.night > 0.5,
    }),
    startPlacement: (itemId, company) => this.startPlacement(itemId, company),
    applyDecor: (d) => this.applyDecor(d),
  };

  /** The display nearest a point of the window, within a few finger widths. */
  private shelfAt(clientX: number, clientY: number): { shop: ShopId; display: ShopDisplay } | null {
    const room = this.stage?.view.shop;
    if (!room) return null;
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector3();
    let best: ShopDisplay | null = null;
    let bestD = 30;
    for (const d of room.displays) {
      p.set(d.pos.x + SHOP_INSET[0], d.pos.y, d.pos.z + SHOP_INSET[1]).project(this.lens);
      const [x, y] = projectedTo(p, r);
      const dist = Math.hypot(x - clientX, y - clientY);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best ? { shop: room.id, display: best } : null;
  }

  /** E on a display tile of the map: the buy panel on the first thing sold there. */
  private openShelf(x: number, y: number): boolean {
    const room = this.stage?.view.shop;
    const d = room?.displays.find((q) => q.tile[0] + SHOP_INSET[0] === x && q.tile[1] + SHOP_INSET[1] === y);
    if (!room || !d || !this.shops) return false;
    this.shops.open(room.id, d.item);
    return true;
  }

  /** Clicks on shelves, the price tip and the placement ghost: in the capture phase, before the game's own walking. */
  private bindShopping(): void {
    const click = (e: MouseEvent) => {
      if (hud.get().panel) return;
      const hit = this.shelfAt(e.clientX, e.clientY);
      if (!hit || !this.shops) return;
      e.stopImmediatePropagation();
      this.shops.open(hit.shop, hit.display.item);
    };
    const move = (e: PointerEvent) => {
      if (!this.shops) return;
      const near = this.stage?.view.shop && !ghost.mode ? this.shelfAt(e.clientX, e.clientY) : null;
      const it = near?.display.item;
      this.shops.panel.tip(
        it ? `${it.name}${it.price ? ` · 🪙 ${it.price}` : ""}` : null,
        e.clientX,
        e.clientY,
      );
    };
    this.canvas.addEventListener("click", click, true);
    this.canvas.addEventListener("pointermove", move);
    this.off.push(() => {
      this.canvas.removeEventListener("click", click, true);
      this.canvas.removeEventListener("pointermove", move);
    });
  }

  // MARK: Placing furniture

  /** The Office placement mode for `itemId` (`game/furniture.ts`); it takes you to your Office first if you are elsewhere. */
  private startPlacement(itemId: string, company = false): boolean {
    if (!this.stage) return false;
    this.shops?.panel.close();
    return startPlace(itemId, company);
  }

  /** The furniture ghost (`game/furniture.ts` decides, this shows): the piece over its tile, green where it fits. */
  private showGhost(g: { item: string; tile: Tile | null; fits: boolean; rot: Rot } | null): void {
    const stage = this.stage;
    if (!g || !stage) return void this.placer.cancel();
    if (this.placer.itemId !== g.item && !this.placer.begin(g.item, stage.scene)) return;
    this.placer.aim(stage.view, g.tile, g.fits, g.rot);
  }

  // MARK: Picking

  /** The line of sight through a point of the window. */
  private rayAt(clientX: number, clientY: number): THREE.Ray | null {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const ndc = new THREE.Vector2(
      ((clientX - r.left) / r.width) * 2 - 1,
      -(((clientY - r.top) / r.height) * 2 - 1),
    );
    this.caster.setFromCamera(ndc, this.lens);
    return this.caster.ray;
  }

  /**
   * The tile under a point in the window. A person is their own tile; a prop that stands on a tile you can't
   * walk on (a desk, a door, a house) is that tile; otherwise the floor point under the click.
   */
  pick(clientX: number, clientY: number): Tile | null {
    const stage = this.stage;
    const ray = this.rayAt(clientX, clientY);
    if (!stage || !ray) return null;
    const who = this.entities.pick(ray);
    const person = who === null ? undefined : world.avatars.get(who);
    if (person) return { x: person.x, y: person.y };
    const { floor, prop } = castAt(ray, stage.view.group, this.caster);
    const view = stage.view;
    if (prop) {
      const [x, y] = view.toTile(prop.x, prop.z);
      if (world.map.contains(x, y) && !world.map.walkable(x, y)) return { x, y };
    }
    if (!floor) return null;
    const [x, y] = view.toTile(floor.x, floor.z);
    return { x, y };
  }

  // MARK: Debug

  /** The window position of a tile's middle (for tests that click on tiles). */
  screenOf(tx: number, ty: number, y = 0.2): [number, number] | null {
    const view = this.stage?.view;
    if (!view) return null;
    const [x, z] = view.toWorld(tx, ty);
    const at = new THREE.Vector3(x, y, z);
    const [sx, sy] = this.overlay.project(at, this.lens);
    const r = this.canvas.getBoundingClientRect();
    return [r.left + sx, r.top + sy];
  }

  /** Where a shelf of the shop you are in is in the window, by item id (tests); the first one without an id. */
  shelfScreen(itemId?: string): { id: string; name: string; price: number; at: [number, number] } | null {
    const d = this.stage?.view.shop?.displays.find((q) => !itemId || q.item.id === itemId);
    if (!d) return null;
    const p = new THREE.Vector3(d.pos.x + SHOP_INSET[0], d.pos.y, d.pos.z + SHOP_INSET[1]).project(this.lens);
    const r = this.canvas.getBoundingClientRect();
    return {
      id: d.item.id,
      name: d.item.name,
      price: d.item.price,
      at: projectedTo(p, r),
    };
  }

  dispose(): void {
    this.rig.flushZoom();
    dropWarmedShops();
    for (const f of this.off) f();
    // Only our own hooks: a renderer that replaced us may have mounted before we were disposed.
    if (this.hooks3d && viewHooks.zoom === this.hooks3d.zoom) {
      delete viewHooks.zoom;
      delete viewHooks.zoomBy;
      delete viewHooks.rotate;
      delete viewHooks.way;
      delete viewHooks.freeYaw;
      delete viewHooks.busy;
      delete viewHooks.look;
      delete viewHooks.swap;
      delete viewHooks.shop;
      delete viewHooks.toss;
      delete viewHooks.ghost;
    }
    this.placer.cancel();
    this.shops?.dispose();
    this.shops = null;
    this.signs.dispose();
    this.entities.dispose();
    this.drops.dispose();
    this.cars.dispose();
    this.eyes.dispose();
    if (this.stage && this.stage !== this.town?.stage) this.stage.dispose();
    this.town?.stage.dispose();
    this.dropAhead();
    this.stage = null;
    this.town = null;
    this.overlay.dispose();
    // Give the GPU context back now: browsers allow only a handful at once, and tiers can be switched often.
    this.canvas.removeEventListener("webglcontextlost", this.lost);
    this.pipe.dispose();
    this.pipe.renderer.forceContextLoss();
    this.canvas.remove();
    if ((window as unknown as { __r3d?: unknown }).__r3d === this)
      delete (window as unknown as { __r3d?: unknown }).__r3d;
  }
}
