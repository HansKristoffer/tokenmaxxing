/**
 * Which of two surfaces on one plane is in front: the smaller piece's, always. A door's frame ends flush with the wall it
 * is in, a roof's edge with the gable under it; which of them a depth buffer then shows changes from pixel to pixel and
 * from frame to frame, and it flickers. So every piece has a rank by its size, in `seeAt.w` over the 2 that marks it
 * (`seethrough.ts`), and its depth is a hair nearer for it. Nothing moves: no seam opens, and no shadow shifts.
 */
import * as THREE from "three";
import { addPatch } from "../kit/patches.ts";

/** A piece this long, corner to corner, or longer has rank 0; one half as long is `STEP` over it, up to `MOST`. */
const LONGEST = 16;
const STEP = 0.75;
const MOST = 6;
/** What is flat is a picture or a sign laid on something: it goes before what is not. */
const FLAT = 1;
/** Two pieces of one size are told apart by where they are and their paint: up to this much of a rank. */
const TELL = 0.6;
/** What a rank is worth: in world units, for up close, and as a share of the depth buffer, for far off. */
const NEARER = 0.00015;
const SHARE = 2e-6;
/** Ranks nearer to each other than this may come out the same (what a GPU rounds). For the test that looks for them. */
export const SAME_RANK = 0.1;
/** Pieces that share a plane are set at least this far apart, in no more than so many steps. */
const CLEAR = 0.25;
const TRIES = 16;
/** Two sides this near each other (world units) are on one plane; one under this height that faces down is never seen. */
const PLANE = 0.0015;
const OVERHEAD = 1.2;

/** The rank of a piece `w` by `h` by `d`; `seed` is any number of its own. */
export function rankOf(w: number, h: number, d: number, seed: number): number {
  const long = Math.max(Math.hypot(w, h, d), 1e-3);
  const isFlat = Math.min(w, h, d) < 1e-4;
  const bySize = Math.min(MOST, Math.max(0, Math.log2(LONGEST / long) * STEP)) + (isFlat ? FLAT : 0);
  const own = Math.sin(seed * 78.233) * 43758.5453;
  return bySize + (own - Math.floor(own)) * TELL;
}

const AXES = ["x", "y", "z"] as const;
/**
 * The ranks of pieces that are drawn together, by the boxes round them: each by its size (`rankOf`, with its seed), and
 * those that would come out about the same though they share a plane, set apart.
 */
export function ranksFor(boxes: readonly THREE.Box3[], seeds: readonly number[]): number[] {
  const ranks = boxes.map(({ min, max }, i) =>
    rankOf(max.x - min.x, max.y - min.y, max.z - min.z, seeds[i]!),
  );
  /** Of each piece, those on a plane of its, wherever they overlap. */
  const beside = new Map<number, Set<number>>();
  const meet = (i: number, j: number) => {
    const known = beside.get(i);
    if (known) known.add(j);
    else beside.set(i, new Set([j]));
  };
  for (const [a, axis] of AXES.entries()) {
    const [u, v] = [AXES[(a + 1) % 3]!, AXES[(a + 2) % 3]!];
    for (const side of ["min", "max"] as const) {
      const at = (i: number) => boxes[i]![side][axis];
      // In a row by where that side is: only the next few can be on its plane.
      const row = boxes
        .map((_, i) => i)
        .filter((i) => axis !== "y" || side === "max" || at(i) > OVERHEAD)
        .sort((i, j) => at(i) - at(j));
      for (let k = 0; k < row.length; k++) {
        const i = row[k]!;
        const { min, max } = boxes[i]!;
        for (let n = k + 1; n < row.length && at(row[n]!) - at(i) < PLANE; n++) {
          const j = row[n]!;
          if (Math.abs(ranks[i]! - ranks[j]!) > 1) continue;
          const other = boxes[j]!;
          const isOver =
            min[u] < other.max[u] && max[u] > other.min[u] && min[v] < other.max[v] && max[v] > other.min[v];
          if (isOver) meet(Math.max(i, j), Math.min(i, j));
        }
      }
    }
  }
  // One after the other, each clear of those before it.
  for (const i of [...beside.keys()].sort((p, q) => p - q)) {
    const others = [...beside.get(i)!].map((j) => ranks[j]!);
    for (let t = 0; t < TRIES && others.some((r) => Math.abs(r - ranks[i]!) < CLEAR); t++) ranks[i]! += CLEAR;
  }
  return ranks;
}

/**
 * What was several pieces before it was one geometry keeps their ranks, a number to a corner, for `markMiddle` and
 * `writePieces` to pass on.
 */
export const RANK = "rank";
/** Notes the rank of `g`, one piece of what it will be merged into, on its corners. */
export function noteRank(g: THREE.BufferGeometry, rank: number): void {
  const all = new Float32Array(g.getAttribute("position").count).fill(rank);
  g.setAttribute(RANK, new THREE.BufferAttribute(all, 1));
}

const patch = (sh: Parameters<THREE.Material["onBeforeCompile"]>[0]) => {
  sh.vertexShader = sh.vertexShader
    .replace(
      "#include <common>",
      "#include <common>\n#ifndef SEE_AT\n#define SEE_AT\nattribute vec4 seeAt;\n#endif",
    )
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
  float frontRank = max(seeAt.w - 2.0, 0.0);
  float frontOne = isPerspectiveMatrix(projectionMatrix)
    ? projectionMatrix[3][2] / max(gl_Position.w, 0.1)
    : projectionMatrix[2][2];
  gl_Position.z += frontRank * (frontOne * ${NEARER.toFixed(6)} - gl_Position.w * ${SHARE.toExponential(1)});`,
    );
};

/** Teaches `mat` to mind the ranks. One with a shader of its own is left alone. */
export function mindRanks(mat: THREE.Material): void {
  if (!(mat as THREE.ShaderMaterial).isShaderMaterial) addPatch(mat, "front", patch);
}
