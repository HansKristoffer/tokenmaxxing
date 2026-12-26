/**
 * What stands in town by the hundred on Medium (trees, bushes, field walls), cast whole: a few of each are put together
 * from their balls and boxes, once, with their colours on the corners, and each one in town is one of those, turned
 * and scaled. A tree is then one piece to place, to watch and to batch, where it was a dozen.
 *
 * Only for Medium: the full tiers grow theirs from leaves and lay their stones in textures.
 */
import * as THREE from "three";
import { RANK } from "../engine/front.ts";
import { toon } from "../kit/kit.ts";
import { type Piece, writePieces } from "../perf/pieces.ts";

const casts = new Map<string, THREE.BufferGeometry>();
/** As many ranks as there are pieces in the biggest casting, or nearly. */
const RANKS = 24;
let paint: THREE.MeshToonMaterial | null = null;

/** The casting called `key`: `make` is asked for the model the first time. All of it is in plain colours. */
export function cast(key: string, make: () => THREE.Object3D): THREE.Mesh {
  let g = casts.get(key);
  if (!g) {
    const model = make();
    model.updateMatrixWorld(true);
    const pieces: Piece[] = [];
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      pieces.push({
        geometry: m.geometry,
        matrix: m.matrixWorld,
        color: (m.material as THREE.MeshToonMaterial).color,
      });
    });
    // Balls of one shape lean into each other here, on planes no box round them tells of: each has a rank of its own.
    pieces.forEach((p, i) => {
      p.rank = (i % RANKS) * 0.25;
    });
    g = writePieces(pieces);
    // Seen past as one piece, by the middle its batch gives it; its pieces keep their ranks.
    const marks = g.getAttribute("seeAt");
    g.setAttribute(
      RANK,
      new THREE.BufferAttribute(
        Float32Array.from({ length: marks.count }, (_, i) => marks.getW(i) - 2),
        1,
      ),
    );
    g.deleteAttribute("seeAt");
    g.userData.shared = true;
    casts.set(key, g);
  }
  if (!paint) {
    paint = toon("#ffffff").clone();
    paint.vertexColors = true;
    // Its white goes with every other plain colour into one batch (`perf/bake.ts`).
    paint.userData = { shared: true, cast: true };
  }
  const mesh = new THREE.Mesh(g, paint);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Lets go of the castings whose key begins so: last season's trees. */
export function scrap(prefix: string): void {
  for (const [key, g] of casts) {
    if (!key.startsWith(prefix)) continue;
    g.dispose();
    casts.delete(key);
  }
}
