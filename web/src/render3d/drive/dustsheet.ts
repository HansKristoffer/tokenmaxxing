/**
 * The sheet a new car stands under in the garage, and its coming off: cloth let fall over whatever model it is given,
 * then pulled back from the nose to the tail. No physics: the cloth is a net whose height is the car's own, and where
 * it is folded over, it lies on itself.
 */
import * as THREE from "three";

/** Cells along and across. */
const NX = 72;
const NZ = 44;
/** Cloth beyond the car, each way in all, tiles. */
const SPARE = [0.74, 0.86] as const;
/** How far out from the car it still lies flat, and how far further it takes to reach the floor. */
const HANG = 0.1;
const FALL = 0.17;
/** How high the fold rolls. */
const ROLL = 0.17;

/**
 * The highest point of `root` over each corner of the net, 0 where there is none: its triangles laid flat, which is
 * far cheaper than asking with rays.
 */
export function heights(root: THREE.Object3D, lx: number, lz: number, nx = NX, nz = NZ): Float32Array {
  const out = new Float32Array((nx + 1) * (nz + 1));
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert();
  const m = new THREE.Matrix4();
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    m.multiplyMatrices(home, mesh.matrixWorld);
    const pos = mesh.geometry.getAttribute("position");
    const { index } = mesh.geometry;
    const count = index?.count ?? pos.count;
    for (let t = 0; t + 2 < count; t += 3) {
      for (const [k, v] of p.entries())
        v.fromBufferAttribute(pos, index ? index.getX(t + k) : t + k)
          .applyMatrix4(m)
          .set((v.x / lx + 0.5) * nx, v.y, (v.z / lz + 0.5) * nz);
      raise(out, p, nx, nz);
    }
  });
  return out;
}

function raise(out: Float32Array, [a, b, c]: readonly THREE.Vector3[], nx: number, nz: number): void {
  const area = (b!.x - a!.x) * (c!.z - a!.z) - (c!.x - a!.x) * (b!.z - a!.z);
  // Seen from above it is a line: whatever it joins has it covered.
  if (Math.abs(area) < 1e-9) return;
  const lo = (k: "x" | "z") => Math.max(0, Math.ceil(Math.min(a![k], b![k], c![k])));
  const hi = (k: "x" | "z", n: number) => Math.min(n, Math.floor(Math.max(a![k], b![k], c![k])));
  let isMissed = true;
  for (let j = lo("z"); j <= hi("z", nz); j++)
    for (let i = lo("x"); i <= hi("x", nx); i++) {
      const u = ((b!.x - i) * (c!.z - j) - (c!.x - i) * (b!.z - j)) / area;
      const v = ((c!.x - i) * (a!.z - j) - (a!.x - i) * (c!.z - j)) / area;
      const w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const at = j * (nx + 1) + i;
      out[at] = Math.max(out[at]!, u * a!.y + v * b!.y + w * c!.y);
      isMissed = false;
    }
  if (!isMissed) return;
  // A footrest or a mirror's stalk falls between the threads of the net, and would stick out through the sheet.
  const mid = (k: "x" | "y" | "z") => (a![k] + b![k] + c![k]) / 3;
  const [i, j] = [Math.round(mid("x")), Math.round(mid("z"))];
  if (i < 0 || j < 0 || i > nx || j > nz) return;
  out[j * (nx + 1) + i] = Math.max(out[j * (nx + 1) + i]!, mid("y"));
}

/** The car's heights spread a little (it hangs clear of bumpers) and smoothed: cloth never dips far between two rises. */
function drape(h: Float32Array): Float32Array {
  const at = (i: number, j: number) => j * (NX + 1) + i;
  const near = new Float32Array(h.length);
  const reach = (a: number, n: number) => [Math.max(0, a - 2), Math.min(n, a + 2)] as const;
  for (let j = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++) {
      const [[i0, i1], [j0, j1]] = [reach(i, NX), reach(j, NZ)];
      for (let b = j0; b <= j1; b++)
        for (let a = i0; a <= i1; a++) near[at(i, j)] = Math.max(near[at(i, j)]!, h[at(a, b)]!);
    }
  let soft = near.slice();
  for (let pass = 0; pass < 9; pass++) {
    const next = soft.slice();
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) {
        const sum =
          soft[at(Math.max(0, i - 1), j)]! +
          soft[at(Math.min(NX, i + 1), j)]! +
          soft[at(i, Math.max(0, j - 1))]! +
          soft[at(i, Math.min(NZ, j + 1))]!;
        next[at(i, j)] = Math.max(near[at(i, j)]!, sum / 4);
      }
    soft = next;
  }
  return soft;
}

export class DustSheet {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  private readonly lx: number;
  private readonly lz: number;
  private readonly on: Float32Array;
  /** Where every corner is with the sheet lying as it fell. */
  private readonly rest: Float32Array;

  constructor(
    car: THREE.Object3D,
    private readonly size: { length: number; width: number },
  ) {
    this.lx = size.length + SPARE[0];
    this.lz = size.width + SPARE[1];
    this.on = drape(heights(car, this.lx, this.lz));
    const g = new THREE.PlaneGeometry(this.lx, this.lz, NX, NZ).rotateX(-Math.PI / 2);
    this.rest = this.fall(g);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.MeshLambertMaterial({ color: "#d3cbdf", side: THREE.DoubleSide }),
    );
    // It throws a shadow but takes none: its own fold would lie on it in hard patches.
    this.mesh.castShadow = true;
    this.pull(0);
  }

  private fall(g: THREE.PlaneGeometry): Float32Array {
    const { length, width } = this.size;
    const pos = g.getAttribute("position");
    const rest = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) {
      const [x, z] = [pos.getX(k), pos.getZ(k)];
      const out = Math.hypot(Math.max(0, Math.abs(x) - length / 2), Math.max(0, Math.abs(z) - width / 2));
      const drop = Math.max(0, 1 - Math.max(0, out - HANG) / FALL);
      const wave =
        Math.min(1, Math.max(0, out - 0.06) / 0.2) * (Math.sin(x * 17) * Math.cos(z * 13) * 0.05 + 0.03);
      rest[k * 3] = x + (Math.abs(x) > length / 2 ? Math.sin(z * 15) * 0.045 : 0);
      rest[k * 3 + 1] = Math.max(0.015, this.on[k]! * drop ** 0.7 + wave + 0.02);
      rest[k * 3 + 2] = z + (Math.abs(z) > width / 2 ? Math.sin(x * 15) * 0.045 : 0);
    }
    return rest;
  }

  /** `off` 0 is the car covered, 1 the sheet gone over the tail. */
  pull(off: number): void {
    const { rest, on, lx } = this;
    const pos = this.mesh.geometry.getAttribute("position");
    const fold = lx * (0.5 - off * 1.02);
    for (let k = 0; k < pos.count; k++) {
      let x = rest[k * 3]!;
      let y = rest[k * 3 + 1]!;
      let z = rest[k * 3 + 2]!;
      const over = off > 0 ? x - fold : 0;
      if (over > 0) {
        // Folded back over the crease, it lies on the sheet that is still on.
        const col = Math.max(0, Math.min(NX, Math.round(((fold - over) / lx + 0.5) * NX)));
        const under = on[Math.floor(k / (NX + 1)) * (NX + 1) + col]!;
        x = fold - over * 0.86 + Math.min(over, ROLL) * 0.4;
        y = under + ROLL * Math.min(1, over / ROLL) + 0.05 + Math.sin(z * 9 + over * 7) * 0.03;
        z *= 1 - Math.min(0.24, over * 0.12);
      }
      pos.setXYZ(k, x, y, z);
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
