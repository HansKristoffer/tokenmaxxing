import * as THREE from "three";
import { gateState, gateText } from "../../game/raidfx.ts";
import { hud } from "../../store.ts";
import { disposeObject } from "../engine/dispose.ts";
import type { Sign } from "../rooms/rooms.ts";

/**
 * The raid dungeon's gate in town: open (the swirling portal), or shut with a portcullis between a week's end and Monday
 * 08:00. It sits over the town's gate model and changes with `hud.raid`.
 */

const openRaid = () => hud.set({ panel: { kind: "raid" } });

export class GateLive {
  readonly group = new THREE.Group();
  private readonly bars = new THREE.Group();
  private readonly sign: Sign;

  /** `at` is the gate model's origin in world units (the town puts it a quarter tile south of its tile's middle). */
  constructor(at: [number, number]) {
    this.group.userData.live = true;
    this.group.userData.nobatch = true;
    this.group.name = "gate-live";
    this.group.position.set(at[0], 0, at[1]);
    // The portcullis: iron bars over the way down.
    const iron = new THREE.MeshToonMaterial({ color: "#1c1924" });
    const bar = new THREE.BoxGeometry(0.06, 1.7, 0.06);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(bar, iron);
      m.position.set(-0.48 + i * 0.16, 0.95, 0.3);
      m.userData.nopick = true;
      this.bars.add(m);
    }
    const rail = new THREE.BoxGeometry(1.1, 0.06, 0.07);
    for (const y of [0.35, 1.0, 1.7]) {
      const m = new THREE.Mesh(rail, iron);
      m.position.set(0, y, 0.3);
      m.userData.nopick = true;
      this.bars.add(m);
    }
    // And a veil over the portal's glow.
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 1.7),
      new THREE.MeshBasicMaterial({ color: "#0b0912", transparent: true, opacity: 0.6, depthWrite: false }),
    );
    veil.position.set(0, 0.95, 0.27);
    veil.userData.nopick = true;
    this.bars.add(veil);
    this.bars.visible = false;
    this.group.add(this.bars);

    this.sign = {
      key: "gate",
      at: [at[0], 2.75, at[1]],
      kind: "label",
      text: "",
      cls: "dark",
      onClick: openRaid,
    };
  }

  /** Once a frame. */
  update(): void {
    this.bars.visible = gateState(hud.get().raid) === "shut";
  }

  signs(): Sign[] {
    const text = gateText(hud.get().raid);
    if (text === null) return [];
    this.sign.text = text;
    return [this.sign];
  }

  dispose(): void {
    this.group.removeFromParent();
    disposeObject(this.group);
  }
}
