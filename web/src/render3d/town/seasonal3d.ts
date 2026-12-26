import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import * as THREE from "three";
import { disposeObject } from "../engine/dispose.ts";
import type { LiveFrame, Sign } from "../rooms/rooms.ts";

/** What a seasonal layer is built from: the town's map, its tiles to world units, and its built scene. */
export interface LayerCtx {
  map: GameMap;
  toWorld: (tx: number, ty: number) => [number, number];
  /** The town's own group, before it is batched (Befrielsen finds its window sills in it). */
  scene: THREE.Object3D;
}

/** A seasonal layer of the 3D town (a holiday's scenery, a festive theme's NPC): `room-town.ts` runs `TOWN_LAYERS`. */
export interface TownLayer {
  readonly group: THREE.Group;
  update(f: LiveFrame): void;
  signs?(): Sign[];
  dispose?(): void;
}

/** Marks a piece of scenery: clicks and the see-through probe pass it by, and the Voxel style leaves its shape. */
export const markScenery = (o: THREE.Object3D): void => {
  o.userData.nopick = true;
  o.userData.noBlock = true;
};

/**
 * A layer that is there only part of the year: built the first frame `on()` says so, shown while it does, and
 * taken down (geometry and all) when it stops. Built after the town is batched and baked: `nobatch` keeps it out
 * of the batches, and `live`/`noBake` keep the bake from hiding and sleeping its group while it is empty.
 */
export abstract class Seasonal<Built> implements TownLayer {
  readonly group = new THREE.Group();
  protected built: Built | null = null;

  constructor(name: string) {
    this.group.name = name;
    this.group.userData.nobatch = true;
    this.group.userData.live = true;
    this.group.userData.noBake = true;
    this.group.visible = false;
  }

  /** Whether it is there now. */
  protected abstract on(): boolean;
  /** Builds it into `group`, the first frame it is on. What it builds is marked as scenery (`markScenery`). */
  protected abstract build(): Built;
  /** Moves it, each frame it is on. */
  protected abstract show(built: Built, f: LiveFrame): void;
  /** Whether what was built is out of date while it is still on (it is built again). */
  protected stale(_built: Built): boolean {
    return false;
  }

  update(f: LiveFrame): void {
    const on = this.on();
    if (!on || (this.built && this.stale(this.built))) this.clear();
    if (!on) return;
    if (!this.built) {
      this.built = this.build();
      // After its merges: the batching skips what is marked.
      this.group.traverse(markScenery);
    }
    this.group.visible = true;
    this.show(this.built, f);
  }

  private clear(): void {
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      disposeObject(c);
    }
    this.built = null;
    this.group.visible = false;
  }

  dispose(): void {
    this.clear();
  }
}
