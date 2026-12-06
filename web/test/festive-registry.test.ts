import { afterEach, expect, setSystemTime, test } from "bun:test";
import { FESTIVE, type FestiveId } from "@tokenmaxxing/core/festive.ts";
import { plotId, townMap } from "@tokenmaxxing/core/maps.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { frameAt, layerAt } from "./support.ts";

installHeadlessGlobals();
// Some of the 3D modules reach the network client, which reads the page origin on import.
Object.assign(globalThis.location, { origin: "http://localhost" });

const { NPC_SPRITES } = await import("../src/art/festive-npc.ts");
const { world } = await import("../src/game/world.ts");
const { NPC_MODELS } = await import("../src/render3d/town/festive-npc3d.ts");
const { Seasonal } = await import("../src/render3d/town/seasonal3d.ts");
const { TOWN_LAYERS } = await import("../src/render3d/town/town-layers.ts");

const map = townMap([plotId(-2, 0), plotId(0, 2), plotId(1, -1)]);
const toWorld = (tx: number, ty: number): [number, number] => [tx - map.x0 + 1.5, ty - map.y0 + 1.5];
const JUNE = new Date("2027-06-10T12:00:00Z");

/** A moment on each festive theme's peak day, and on the calendar's own days (J-dag, Fastelavn, the pumpkins). */
const DAYS: Record<FestiveId | "jdag" | "fastelavn" | "pumpkins", string> = {
  halloween: "2026-10-31T20:00Z",
  christmas: "2026-12-24T17:00Z",
  sanktHans: "2026-06-23T20:00Z",
  nytar: "2026-12-31T22:30Z",
  paaske: "2026-04-05T16:30Z",
  befrielsen: "2026-05-04T19:30Z",
  agustusan: "2026-08-17T09:00Z",
  jdag: "2026-11-06T21:30Z",
  fastelavn: "2027-02-07T12:00Z",
  pumpkins: "2026-10-27T20:00Z",
};

afterEach(() => setSystemTime());

test("every festive NPC has a 2D sprite and a 3D model that stands on the floor", () => {
  for (const id of Object.keys(FESTIVE) as FestiveId[]) {
    const npc = FESTIVE[id].npc;
    if (!npc) continue;
    expect(NPC_SPRITES[id], id).toBeFunction();
    const model = NPC_MODELS[id]!(npc);
    model.userData.tick?.(1.2);
    const box = new THREE.Box3().setFromObject(model);
    // Henning is built with the memorial, so his entry is empty.
    if (box.isEmpty()) continue;
    expect(box.min.y, id).toBeGreaterThan(-0.2);
    expect(box.max.y, id).toBeGreaterThan(0.8);
    expect(box.max.y, id).toBeLessThan(3.5);
  }
});

test("the 3D town's seasonal layers show only on their days, in a handful of meshes each, and are gone after", () => {
  Object.assign(world, { room: "town", map });
  const shown = (o: THREE.Object3D) => {
    let n = 0;
    o.traverse((c) => {
      let on: boolean = (c as THREE.Mesh).isMesh;
      for (let p: THREE.Object3D | null = c; on && p; p = p.parent) on = p.visible;
      if (on) n++;
    });
    return n;
  };
  for (const [day, iso] of Object.entries(DAYS)) {
    setSystemTime(new Date(iso));
    const layers = TOWN_LAYERS.map((Layer) => new Layer(layerAt(toWorld, map)));
    for (const layer of layers) layer.update(frameAt(0));
    const counts = layers.map((l) => shown(l.group));
    expect(Math.max(...counts), day).toBeGreaterThan(0);
    for (const n of counts) expect(n, day).toBeLessThan(160);

    setSystemTime(JUNE);
    for (const layer of layers) {
      layer.update(frameAt(1));
      expect(shown(layer.group), day).toBe(0);
      if (layer instanceof Seasonal) expect(layer.group.children, day).toHaveLength(0);
      layer.dispose?.();
    }
  }
});
