/**
 * What moves under a root, so that the batching (`bake.ts`) can leave it alone. How everything stands is noted once and
 * compared again after the clock has been moved on. What a node says of itself is compared, not where it ends up in
 * the world: a town is tens of thousands of nodes, and working out all their world matrices each time was most of
 * what looking cost.
 */
import type * as THREE from "three";
import type { NightGlow } from "../town/props.ts";

/** Two places this close are the same one. */
const SAME = 1e-5;
/** Numbers kept for a node: its matrix, or its place, turn and scale when it makes its matrix from those. */
const EACH = 16;

const standsAt = (o: THREE.Object3D, out: Float64Array, at: number): void => {
  if (!o.matrixAutoUpdate) {
    out.set(o.matrix.elements, at);
    return;
  }
  const { position: p, quaternion: q, scale: s } = o;
  out[at] = p.x;
  out[at + 1] = p.y;
  out[at + 2] = p.z;
  out[at + 3] = q.x;
  out[at + 4] = q.y;
  out[at + 5] = q.z;
  out[at + 6] = q.w;
  out[at + 7] = s.x;
  out[at + 8] = s.y;
  out[at + 9] = s.z;
};

/**
 * A night glow's swap of materials is batched as a day and a night copy (`bake.ts`): moving the clock on must not count
 * it as a change, or every lamp and window in town stays out of the batches.
 */
const paintOf = (m: THREE.Mesh): THREE.Material =>
  (m.userData.nightGlow as NightGlow | undefined)?.day ?? (m.material as THREE.Material);

export class Moves {
  /** Which of `meshes` have moved, changed their paint or been hidden since. */
  readonly moved = new Set<number>();
  /** From the root down (it is not among them: a wall that lowers may move, what is in it must not), parents first. */
  private readonly nodes: THREE.Object3D[] = [];
  /** Of each node: where its parent is in `nodes`, -1 when that is the root. */
  private readonly parent: number[] = [];
  private readonly nodeOf: number[];
  private readonly stood: Float64Array;
  private readonly shown: boolean[];
  private readonly paint: THREE.Material[];
  private readonly look: Map<THREE.Material, string>;

  constructor(
    private readonly root: THREE.Object3D,
    private readonly meshes: readonly THREE.Mesh[],
    /** Says all that shows of a material. */
    private readonly stateOf: (m: THREE.Material) => string,
  ) {
    const known = new Map<THREE.Object3D, number>([[root, -1]]);
    const place = (o: THREE.Object3D): number => {
      const at = known.get(o);
      if (at !== undefined) return at;
      const above = o.parent ? place(o.parent) : -1;
      known.set(o, this.nodes.length);
      this.parent.push(above);
      return this.nodes.push(o) - 1;
    };
    this.nodeOf = meshes.map(place);
    this.stood = new Float64Array(this.nodes.length * EACH);
    this.nodes.forEach((o, i) => {
      standsAt(o, this.stood, i * EACH);
    });
    this.shown = meshes.map((m) => m.visible);
    this.paint = meshes.map(paintOf);
    this.look = this.states();
  }

  /** Many pieces share a paint: each is read once a time, as a tick can change it in place. */
  private states(): Map<THREE.Material, string> {
    const out = new Map<THREE.Material, string>();
    for (const m of this.meshes) {
      const paint = paintOf(m);
      if (!out.has(paint)) out.set(paint, this.stateOf(paint));
    }
    return out;
  }

  /** Compares everything with how it stood, and adds what has moved to `moved`. */
  compare(): void {
    const now = new Float64Array(EACH);
    const isMoved = new Uint8Array(this.nodes.length);
    this.nodes.forEach((o, i) => {
      const above = this.parent[i]!;
      const isElsewhere = o.parent !== (above < 0 ? this.root : this.nodes[above]);
      if (isElsewhere || (above >= 0 && isMoved[above])) {
        isMoved[i] = 1;
        return;
      }
      standsAt(o, now, 0);
      const long = o.matrixAutoUpdate ? 10 : EACH;
      for (let k = 0; k < long; k++)
        if (Math.abs(now[k]! - this.stood[i * EACH + k]!) > SAME) {
          isMoved[i] = 1;
          return;
        }
    });
    const states = this.states();
    this.meshes.forEach((m, i) => {
      if (this.moved.has(i)) return;
      const isSame =
        !isMoved[this.nodeOf[i]!] &&
        m.visible === this.shown[i] &&
        states.get(paintOf(m)) === this.look.get(this.paint[i]!);
      if (!isSame) this.moved.add(i);
    });
  }
}
