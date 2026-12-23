/**
 * Small life in the town on High and Ultra, all of it a function of the clock: butterflies over the meadows on a warm
 * day, gulls wheeling over the island (their shadows cross the square), fireflies round the pond on a summer night,
 * and smoke that thins as it climbs. A handful of instanced draws; nothing here is kept between frames.
 */
import * as THREE from "three";
import { FLAT_FRAGMENT, FLAT_VERTEX, flatMaterial } from "../engine/flatlit.ts";
import { seeded } from "../kit/kit.ts";
import { hash } from "./ground3d.ts";

const BUTTERFLIES = 22;
const GULLS = 6;
const FIREFLIES = 46;

const WINGED_VERTEX = /* glsl */ `
attribute vec3 aWing;
varying vec3 vPaint;
varying float vCutZ;
${FLAT_VERTEX}
uniform vec3 uTones[5];
uniform float uGull;
void main() {
  // instanceColor: which tone, its own beat, how fast it beats.
  float beat = uTime * instanceColor.b + instanceColor.g * 6.28318;
  float flap = uGull > 0.5 ? sin(beat) * 0.45 * smoothstep(-0.2, 0.7, sin(uTime * 0.35 + instanceColor.g * 20.0)) + 0.16 : sin(beat) * 1.15 + 0.25;
  vec3 at = position;
  // aWing: how far out along the wing (signed), the tip's extra bend, its shade.
  float out1 = abs(aWing.x);
  float lift = flap * out1 + (uGull > 0.5 ? cos(beat) * 0.18 * aWing.y : 0.0);
  at.y += sin(lift) * out1;
  at.x = aWing.x == 0.0 ? at.x : sign(aWing.x) * (abs(at.x) - out1 + cos(lift) * out1);
  vec4 world = modelMatrix * instanceMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  vCutZ = 1e6;
#ifndef LEAF_DEPTH
  vec3 n = normalize(vec3(-sign(aWing.x) * sin(lift), 1.0, 0.0));
  vec3 paint = uTones[int(instanceColor.r)] * mix(1.0, 0.22, aWing.z);
  vPaint = paint * litAt(world.xyz, normalize(mat3(instanceMatrix) * n), 0.5, 0.4);
#else
  vPaint = vec3(0.0);
#endif
}`;
const FLAT_OUT = /* glsl */ `
varying vec3 vPaint;
${FLAT_FRAGMENT}
void main() { gl_FragColor = vec4(vPaint, 1.0); }`;

/** Two wings (and for a gull a body), flat, nose towards +z: x is out along the wing. */
function wings(gull: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const wing: number[] = [];
  const tri = (pts: [number, number, number, number][]) => {
    // Each corner: x, z, how much it bends at the tip, its shade.
    for (const [x, z, tip, shade] of pts) {
      pos.push(x, 0, z);
      wing.push(x, tip, shade);
    }
  };
  for (const s of [-1, 1]) {
    if (gull) {
      tri([
        [0, 0.07, 0, 0],
        [s * 0.3, 0.12, 0, 0],
        [0, -0.09, 0, 0],
      ]);
      tri([
        [s * 0.3, 0.12, 0, 0],
        [s * 0.3, -0.05, 0, 0],
        [0, -0.09, 0, 0],
      ]);
      tri([
        [s * 0.3, 0.12, 0, 0],
        [s * 0.6, -0.02, 1, 0.9],
        [s * 0.3, -0.05, 0, 0.1],
      ]);
    } else {
      tri([
        [0, 0.02, 0, 0.9],
        [s * 0.6, 0.62, 0, 0.35],
        [s * 0.72, 0.1, 0, 0],
      ]);
      tri([
        [0, 0.02, 0, 0.9],
        [s * 0.72, 0.1, 0, 0],
        [s * 0.42, -0.5, 0, 0.2],
      ]);
    }
  }
  if (gull) {
    const body: [number, number, number][] = [
      [0, 0.26, 0.1],
      [0.055, 0.02, 0],
      [-0.055, 0.02, 0],
      [0, -0.24, 0],
    ];
    const put = (i: number) => {
      const [x, z, shade] = body[i]!;
      pos.push(x, 0.012, z);
      wing.push(0, 0, shade);
    };
    for (const i of [0, 1, 2, 2, 1, 3]) put(i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aWing", new THREE.Float32BufferAttribute(wing, 3));
  return g;
}

const GLOW_VERTEX = /* glsl */ `
varying vec2 vDot;
varying float vLit;
void main() {
  vDot = uv * 2.0 - 1.0;
  vLit = instanceColor.r;
  vec4 mid = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float size = length(instanceMatrix[0].xyz);
  gl_Position = projectionMatrix * (mid + vec4(position.xy * size, 0.0, 0.0));
}`;
const GLOW_FRAGMENT = /* glsl */ `
varying vec2 vDot;
varying float vLit;
void main() {
  float r = length(vDot);
  float core = smoothstep(0.24, 0.12, r);
  float halo = pow(max(0.0, 1.0 - r), 2.6);
  gl_FragColor = vec4((vec3(1.7, 2.1, 0.5) * core + vec3(0.40, 0.55, 0.10) * halo) * vLit, 0.0);
}`;

const PUFF_VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vPuff;
varying vec3 vLight;
varying float vCutZ;
${FLAT_VERTEX}
void main() {
  vec3 at = position;
  vec4 world = modelMatrix * instanceMatrix * vec4(at, 1.0);
  vec3 mid = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float lump = textureLod(uNoise, (at.xy + at.z * 0.7) * 0.21 + mid.xz * 0.3 + instanceColor.g, 0.0).g - 0.5;
  world.xyz += normalize(at) * lump * 0.4 * length(instanceMatrix[0].xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
  vCutZ = -(viewMatrix * vec4(mid, 1.0)).z;
  vN = normalize((viewMatrix * vec4(normalize(at), 0.0)).xyz);
  vPuff = instanceColor;
  vLight = litAt(mid, normalize(at * 0.8 + vec3(0.0, 0.6, 0.0)), 0.7, 0.0);
}`;
const PUFF_FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vPuff;
varying vec3 vLight;
${FLAT_FRAGMENT}
void main() {
  cutaway();
  // Thick in the middle, nothing at the rim: a soft ball without a texture.
  float body = smoothstep(0.05, 0.95, vN.z);
  gl_FragColor = vec4(vec3(0.74, 0.74, 0.76) * vLight, body * body * vPuff.r);
}`;

/** What smoke and steam are drawn with, on spheres: an instance's red is how thick it is, its green which lumps it has. */
export function puffMaterial(): THREE.ShaderMaterial {
  const mat = flatMaterial({
    vertexShader: PUFF_VERTEX,
    fragmentShader: PUFF_FRAGMENT,
    side: THREE.FrontSide,
  });
  mat.transparent = true;
  mat.depthWrite = false;
  return mat;
}

export interface LifeSpots {
  /** Meadow and flower tiles (world x, z), and points round the pond. */
  meadows: readonly (readonly [number, number])[];
  pond: readonly (readonly [number, number])[];
  /** Chimney tops (world x, y, z). */
  chimneys: readonly (readonly [number, number, number])[];
  size: readonly [number, number];
}

export class TownLife {
  readonly group = new THREE.Group();
  private readonly butterflies: THREE.InstancedMesh;
  private readonly gulls: THREE.InstancedMesh;
  private readonly fireflies: THREE.InstancedMesh;
  private readonly puffs: THREE.InstancedMesh | null = null;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();
  private readonly homes: (readonly [number, number])[];
  private readonly own: { dispose(): void }[] = [];

  constructor(private readonly spots: LifeSpots) {
    this.group.name = "life";
    this.group.userData.live = true;
    this.group.userData.nopick = true;
    const winged = (gull: boolean, tones: string[], n: number) => {
      const uniforms = {
        uTones: { value: Array.from({ length: 5 }, (_, i) => new THREE.Color(tones[i % tones.length]!)) },
        uGull: { value: gull ? 1 : 0 },
      };
      const mat = flatMaterial({ vertexShader: WINGED_VERTEX, fragmentShader: FLAT_OUT, uniforms });
      const mesh = new THREE.InstancedMesh(wings(gull), mat, n);
      mesh.frustumCulled = false;
      if (gull) {
        const depth = flatMaterial({ vertexShader: WINGED_VERTEX, fragmentShader: FLAT_OUT, uniforms });
        depth.defines = { LEAF_DEPTH: "" };
        mesh.customDepthMaterial = depth;
        mesh.castShadow = true;
        this.own.push(depth);
      }
      this.own.push(mat, mesh.geometry);
      this.group.add(mesh);
      return mesh;
    };
    this.butterflies = winged(false, ["#f6f3e6", "#f2b632", "#e0662c", "#7fa6e8", "#f7e36a"], BUTTERFLIES);
    this.gulls = winged(true, ["#f4f4f0"], GULLS);
    for (let i = 0; i < BUTTERFLIES; i++)
      this.butterflies.setColorAt(i, this.c.setRGB(i % 5, hash(i, 1, 95), 17 + hash(i, 2, 95) * 9));
    for (let i = 0; i < GULLS; i++)
      this.gulls.setColorAt(i, this.c.setRGB(0, hash(i, 3, 95), 4.4 + hash(i, 4, 95)));
    const glowMat = new THREE.ShaderMaterial({
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    this.fireflies = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), glowMat, FIREFLIES);
    this.fireflies.frustumCulled = false;
    this.fireflies.setColorAt(0, this.c.setRGB(1, 1, 1));
    this.group.add(this.fireflies);
    this.own.push(glowMat, this.fireflies.geometry);
    if (spots.chimneys.length) {
      const mat = puffMaterial();
      this.puffs = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(1, 3),
        mat,
        spots.chimneys.length * 9,
      );
      this.puffs.frustumCulled = false;
      this.puffs.setColorAt(0, this.c.setRGB(1, 1, 1));
      this.group.add(this.puffs);
      this.own.push(mat, this.puffs.geometry);
    }
    const rnd = seeded(31);
    this.homes = Array.from({ length: BUTTERFLIES }, () => {
      const at = spots.meadows[Math.floor(rnd() * spots.meadows.length)] ?? [0, 0];
      return [at[0] + rnd() - 0.5, at[1] + rnd() - 0.5] as const;
    });
  }

  /**
   * `day` is 1 at noon and 0 at night; `mild` how much of the season's warmth there is (0 in winter); `fair` 0 in
   * rain; `wind` along the floor.
   */
  update(t: number, day: number, mild: number, fair: number, wind: THREE.Vector2, calm: boolean): void {
    const { m, q, e, p, s } = this;
    const flying = day * mild * fair;
    const b = this.butterflies;
    b.visible = flying > 0.1;
    if (b.visible) {
      for (let i = 0; i < BUTTERFLIES; i++) {
        const [hx, hz] = this.homes[i]!;
        // They wander between blossoms: a loose knot of slow circles, with a flutter on top.
        const k = i * 1.7;
        const at = (u: number): [number, number, number] => [
          hx + Math.sin(u * 0.31 + k) * 1.3 + Math.sin(u * 0.83 + k * 2.1) * 0.45,
          0.42 + Math.sin(u * 0.57 + k) * 0.2 + Math.abs(Math.sin(u * 2.6 + k)) * 0.09,
          hz + Math.cos(u * 0.27 + k * 1.3) * 1.3 + Math.cos(u * 0.91 + k) * 0.45,
        ];
        const [x, y, z] = at(t);
        const [nx, , nz] = at(t + 0.12);
        q.setFromEuler(e.set(-0.35, Math.atan2(nx - x, nz - z), Math.sin(t * 3 + k) * 0.2));
        const size = i / BUTTERFLIES < flying ? 0.095 + (i % 4) * 0.012 : 0;
        b.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.setScalar(size)));
      }
      b.instanceMatrix.needsUpdate = true;
    }
    const g = this.gulls;
    g.visible = day > 0.12 && fair > 0.3;
    if (g.visible) {
      const [w, d] = this.spots.size;
      for (let i = 0; i < GULLS; i++) {
        const k = i * 2.3;
        const far = 0.32 + hash(i, 5, 95) * 0.28;
        const way = i % 2 ? 1 : -1;
        const at = (u: number): [number, number, number] => {
          const a = way * u * (0.085 + hash(i, 6, 95) * 0.04) + k;
          return [
            w / 2 + Math.cos(a) * w * far + Math.sin(u * 0.13 + k) * 5,
            6.6 + hash(i, 7, 95) * 2.4 + Math.sin(u * 0.21 + k) * 0.7,
            d / 2 + Math.sin(a) * d * (far + 0.12) + Math.cos(u * 0.11 + k) * 4,
          ];
        };
        const [x, y, z] = at(t);
        const [nx, ny, nz] = at(t + 0.3);
        const turn = Math.atan2(nx - x, nz - z);
        q.setFromEuler(e.set(-Math.atan2(ny - y, Math.hypot(nx - x, nz - z)), turn, -way * 0.34));
        g.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.setScalar(0.92)));
      }
      g.instanceMatrix.needsUpdate = true;
    }
    const f = this.fireflies;
    const out = (1 - day) ** 3 * mild * fair;
    f.visible = out > 0.05 && this.spots.pond.length > 0;
    if (f.visible) {
      for (let i = 0; i < FIREFLIES; i++) {
        const [hx, hz] = this.spots.pond[i % this.spots.pond.length]!;
        const k = i * 3.1;
        p.set(
          hx + Math.sin(t * 0.21 + k) * 1.1 + Math.sin(t * 0.63 + k * 1.7) * 0.3,
          0.35 + (Math.sin(t * 0.37 + k * 0.7) * 0.5 + 0.5) * 0.75,
          hz + Math.cos(t * 0.19 + k * 1.2) * 1.1 + Math.cos(t * 0.71 + k) * 0.3,
        );
        // Each glows and goes dark on its own slow beat.
        const lit = calm ? 0.7 : Math.max(0, Math.sin(t * (0.7 + (i % 5) * 0.12) + k)) ** 2;
        f.setMatrixAt(i, m.compose(p, q.identity(), s.setScalar(0.17)));
        f.setColorAt(i, this.c.setRGB(lit * out, 0, 0));
      }
      f.instanceMatrix.needsUpdate = true;
      f.instanceColor!.needsUpdate = true;
    }
    if (this.puffs) {
      const n = 9;
      this.spots.chimneys.forEach(([x, y, z], c) => {
        for (let i = 0; i < n; i++) {
          const k = c * 2.7 + i / n;
          const life = (t * 0.115 + k) % 1;
          const seed = Math.floor(t * 0.115 + k) * 13 + i * 7 + c * 31;
          const sway = (hash(seed, 1, 96) - 0.5) * 0.5;
          p.set(
            x + (wind.x * 0.75 + 0.22 + sway * 0.5) * life ** 1.35 * 2.1 + Math.sin(life * 7 + seed) * 0.05,
            y + life * (2.0 - Math.min(1, wind.length() * 0.3) * 0.7),
            z + (wind.y * 0.75 + sway * 0.4) * life ** 1.35 * 2.1,
          );
          this.puffs!.setMatrixAt(
            c * n + i,
            m.compose(p, q.identity(), s.setScalar(0.085 + life ** 0.7 * 0.34)),
          );
          const thick = Math.min(1, life * 9) * (1 - life) ** 1.4;
          this.puffs!.setColorAt(c * n + i, this.c.setRGB(thick * 0.62, hash(seed, 2, 96), 0));
        }
      });
      this.puffs.instanceMatrix.needsUpdate = true;
      this.puffs.instanceColor!.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const o of this.own) o.dispose();
    this.group.removeFromParent();
  }
}
