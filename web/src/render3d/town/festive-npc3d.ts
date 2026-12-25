import { FESTIVE, type FestiveId, type FestiveNpc, festiveNpcOf } from "@tokenmaxxing/core/festive.ts";
import type { Facing } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { festiveNow } from "../../game/festive.ts";
import { talkToFestiveNpc } from "../../game/festive-npc.ts";
import type { LiveFrame, Sign } from "../rooms/rooms.ts";
import { pakBudiModel } from "./agustusan-npc3d.ts";
import { knudModel } from "./christmas3d.ts";
import { gerdaModel } from "./halloween3d-models.ts";
import { baltalerModel } from "./midsommer3d.ts";
import { nytarNpcModel } from "./nytar3d.ts";
import { gudrun3d } from "./paaske-npc3d.ts";
import { type LayerCtx, Seasonal } from "./seasonal3d.ts";

/**
 * The 3D models of the festive NPCs (`FestiveDef.npc`, `core/src/festive.ts`), one builder per theme.
 * It returns a group standing on y = 0 at the origin, facing +z, about 1.7 units tall. Build it with `Model` as
 * `pumpkins3d.ts` does, and `mergeStill` the still parts. Put `group.userData.tick = (t: number) => ...` on it for
 * an idle animation. With no entry, nothing is shown (the 2D sprite and the dialogue still work).
 */
export type NpcModel = (npc: FestiveNpc) => THREE.Object3D;

export const NPC_MODELS: Partial<Record<FestiveId, NpcModel>> = {
  halloween: gerdaModel,
  christmas: knudModel,
  sanktHans: baltalerModel,
  nytar: nytarNpcModel,
  paaske: gudrun3d,
  // Henning is built with the memorial (`befrielsen3d.ts`) and drawn there, so this stays empty.
  befrielsen: () => new THREE.Group(),
  agustusan: pakBudiModel,
};

/** How high over the floor its name stands: Nattevagt Niels wears a top hat. */
const nameHeight = (id: FestiveId): number => (id === "nytar" ? 2.3 : 1.95);

const TURN: Record<Facing, number> = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 };

/**
 * Spawns and despawns the theme's NPC in the 3D town: built the first frame its theme is on, taken down (geometry
 * and all) when the theme ends or changes while the page stays open. Not pickable and not a block, like the other
 * props; E on its tile talks (`game/festive-npc.ts`).
 */
export class FestiveNpc3d extends Seasonal<{ id: FestiveId; npc: FestiveNpc; root: THREE.Object3D }> {
  /** Built after the room is batched, outside its group. */
  static readonly afterBatch = true;
  private readonly toWorld: LayerCtx["toWorld"];

  constructor({ toWorld }: LayerCtx) {
    super("festive-npc");
    this.toWorld = toWorld;
  }

  protected on(): boolean {
    const f = festiveNow();
    return f !== null && festiveNpcOf(f) !== null && NPC_MODELS[f.id] !== undefined;
  }

  protected stale(shown: { id: FestiveId; npc: FestiveNpc }): boolean {
    const f = festiveNow();
    return shown.id !== f?.id || shown.npc !== festiveNpcOf(f);
  }

  protected build(): { id: FestiveId; npc: FestiveNpc; root: THREE.Object3D } {
    const id = festiveNow()!.id;
    const npc = FESTIVE[id].npc!;
    const root = NPC_MODELS[id]!(npc);
    const [x, z] = this.toWorld(npc.x, npc.y);
    root.position.set(x, 0, z);
    root.rotation.y = TURN[npc.facing];
    root.traverse((o) => {
      o.userData.nopick = true;
      o.userData.noBlock = true;
    });
    this.group.add(root);
    return { id, npc, root };
  }

  /** Its name over its head, a button for E, as in 2D. */
  signs(): Sign[] {
    if (!this.built) return [];
    const { id, npc } = this.built;
    const [x, z] = this.toWorld(npc.x, npc.y);
    return [
      {
        key: "festive-npc",
        at: [x, nameHeight(id), z],
        kind: "label",
        text: npc.name,
        onClick: talkToFestiveNpc,
      },
    ];
  }

  protected show({ root }: { root: THREE.Object3D }, { t }: LiveFrame): void {
    root.userData.tick?.(t);
  }
}
