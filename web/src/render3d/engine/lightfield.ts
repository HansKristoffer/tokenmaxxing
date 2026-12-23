/**
 * A room's soft light, worked out once and read by every surface in it (`shade.ts`).
 *
 * The room is filled with a coarse grid. Each cell knows how much of the sky it sees and roughly where (from a few
 * dozen shadow maps drawn from all over the sky), and what the lamps and lit windows round it give. Beside it is a
 * small picture of the lit floor from above, blurred: the light that bounces up off it. A surface reads two or three
 * textures and gets soft shade under eaves and trees, pools round every lamp and the lawn's green on a white wall.
 *
 * The sky is baked again when the room's still geometry changes, the lamps when one changes, the bounce when the
 * light does.
 */
import * as THREE from "three";
import { sceneEpoch } from "../perf/bake.ts";
import type { NightGlow } from "../town/props.ts";
import { NO_BOUNCE, NO_LAMPS, OPEN_SKY, SHADE } from "./shade.ts";

export interface FieldBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

/** How many directions the sky is looked at from. */
const SKY_DIRS = 44;
/** How many of them a frame takes when a room already shown has changed; a new room takes them all under the veil. */
const DIRS_A_FRAME = 4;
/** Edge of the depth map drawn for each, and of the bounce picture. */
const SKY_MAP = 768;
const BOUNCE_MAP = 256;
/** The most cells along the room's longer side, and the size a cell is never under or over (world units). */
const MAX_CELLS = 168;
const MIN_CELL = 0.24;
/** The grid starts a little under the floor, so the floor itself reads whole cells. */
const BELOW = 0.25;
const FIRELIGHT = "#ffb163";
/** The camera that looks straight down on the room: how high it hangs, and how near and far it sees. */
const ABOVE = { y: 40, near: 1, far: 60 };
/** How often a room is looked over for lamps added to it. */
const LOOK_FOR_LAMPS_MS = 1500;
/** The most lamps one room lights its surfaces with. */
const MAX_LAMPS = 160;

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const SKY_FRAG = /* glsl */ `
uniform sampler2DShadow uDepth;
uniform mat4 uTo;
uniform vec3 uMin;
uniform vec3 uSize;
uniform float uY;
uniform vec3 uDir;
uniform float uWeight;
uniform float uCell;
varying vec2 vUv;
float seen(vec3 p) {
  vec4 s = uTo * vec4(p, 1.0);
  if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  return textureLod(uDepth, vec3(s.xy, s.z - 0.0012), 0.0);
}
void main() {
  vec3 p = vec3(uMin.x + vUv.x * uSize.x, uY, uMin.z + vUv.y * uSize.z);
  float o = uCell * 0.32;
  float v = seen(p + vec3(o, 0.0, o * 0.4)) + seen(p + vec3(-o * 0.4, 0.0, o))
    + seen(p + vec3(-o, 0.0, -o * 0.4)) + seen(p + vec3(o * 0.4, 0.0, -o));
  v *= 0.25;
  gl_FragColor = vec4(uDir * v, v) * uWeight;
}`;

const LAMP_FRAG = /* glsl */ `
uniform sampler2D uLamps;
uniform highp sampler3D uVis;
uniform int uCount;
uniform vec3 uMin;
uniform vec3 uSize;
uniform float uY;
uniform int uOut;
uniform sampler2D uTops;
uniform float uTopsOn;
varying vec2 vUv;
// How high the topmost thing over (or under) a point is: a table's top, a seat, the floor.
float topAt(vec3 q) {
  vec2 uv = vec2((q.x - uMin.x) / uSize.x, 1.0 - (q.z - uMin.z) / uSize.z);
  return ${(ABOVE.y - ABOVE.near).toFixed(1)} - textureLod(uTops, uv, 0.0).x * ${(ABOVE.far - ABOVE.near).toFixed(1)};
}
void main() {
  vec3 p = vec3(uMin.x + vUv.x * uSize.x, uY, uMin.z + vUv.y * uSize.z);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${MAX_LAMPS}; i++) {
    if (i >= uCount) break;
    vec4 at = texelFetch(uLamps, ivec2(0, i), 0);
    vec3 to = at.xyz - p;
    float d2 = dot(to, to);
    if (d2 > at.w * at.w) continue;
    vec4 light = texelFetch(uLamps, ivec2(1, i), 0);
    vec4 face = texelFetch(uLamps, ivec2(2, i), 0);
    float d = sqrt(d2);
    float reach = 1.0 - pow(d / at.w, 4.0);
    float fall = reach * reach / (pow(max(d, 0.35), 1.45));
    vec3 dir = to / max(d, 1e-3);
    // A window or a sign shines one way (face.w = 1), a lantern all round (0).
    fall *= mix(1.0, smoothstep(-0.25, 0.7, dot(-dir, face.xyz)), face.w);
    // What stands between: cells that see almost no sky are inside something solid.
    float clear = 1.0;
    for (int k = 1; k <= 6; k++) {
      vec3 q = p + to * (float(k) / 7.5);
      float open = textureLod(uVis, (q - uMin).xzy / uSize.xzy, 0.0).w;
      clear *= smoothstep(0.012, 0.075, open);
      // Under a table, with the lamp over it: the cells are too coarse to know its top. What hangs over the lamp too
      // (its own shade, an eave) is not between them.
      if (uTopsOn > 0.5) {
        float top = topAt(q);
        clear *= 1.0 - 0.62 * smoothstep(0.04, 0.2, top - q.y) * smoothstep(0.02, 0.1, at.y - top);
      }
    }
    fall *= mix(clear, 1.0, 0.06);
    float lum = dot(light.rgb, vec3(0.3, 0.6, 0.1)) * fall;
    sum += uOut == 0 ? vec4(light.rgb * fall, 1.0) : vec4(dir * lum, lum);
  }
  gl_FragColor = sum;
}`;

interface Lamp {
  at: THREE.Vector3;
  radius: number;
  /** What it gives at full: colour times strength. */
  color: THREE.Color;
  face: THREE.Vector3;
  /** 1 for something that shines one way, 0 for all round. */
  sided: number;
  /** A real light of the scene: its colour, strength and place are read every frame. */
  light?: THREE.PointLight;
  /** Only lit when the town's lamps are; a street lamp also dims with the price of power. */
  night: boolean;
  street: boolean;
  /** How bright it has been of late: a candle's flicker is not worth working the room's light out again for. */
  steady: number;
}

/** Lamps of a town this near each other, shining the same way, light the ground as one (world units). */
const TOGETHER = 1.5;
/** How bright a lamp is, for which of them count most. */
const loudness = (l: Lamp): number => l.color.r + l.color.g + l.color.b;
/**
 * A row of windows, a lantern and the sign beside it: each of those is one lamp, as strong as all of them together.
 * `lamps` come strongest first.
 */
function gathered(lamps: readonly Lamp[]): Lamp[] {
  const out: Lamp[] = [];
  for (const l of lamps) {
    const near = out.find(
      (o) =>
        !o.light &&
        !l.light &&
        o.night === l.night &&
        o.street === l.street &&
        o.sided === l.sided &&
        o.at.distanceTo(l.at) < TOGETHER &&
        (!l.sided || o.face.dot(l.face) > 0.7),
    );
    if (!near) {
      out.push(l);
      continue;
    }
    const share = loudness(l) / (loudness(near) + loudness(l) || 1);
    near.at.lerp(l.at, share);
    near.color.add(l.color);
    near.radius = Math.max(near.radius, l.radius);
  }
  return out;
}

const v3 = new THREE.Vector3();
const box = new THREE.Box3();
const size = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();
const tmpColor = new THREE.Color();

/** The mean colour of a painted texture, so a lit sign shines in the colour it is painted. */
const means = new WeakMap<object, THREE.Color>();
function meanOf(t: THREE.Texture): THREE.Color {
  const known = means.get(t);
  if (known) return known;
  const out = new THREE.Color(0.5, 0.5, 0.5);
  const img = t.image as HTMLCanvasElement | undefined;
  if (img?.width && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = c.height = 4;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (g) {
      g.drawImage(img, 0, 0, 4, 4);
      const d = g.getImageData(0, 0, 4, 4).data;
      let [r, gr, b] = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3]! / 255;
        r += d[i]! * a;
        gr += d[i + 1]! * a;
        b += d[i + 2]! * a;
      }
      const n = d.length * 63.75;
      out.setRGB(r / n, gr / n, b / n, THREE.SRGBColorSpace);
    }
  }
  means.set(t, out);
  return out;
}

export interface FieldLight {
  sun: THREE.DirectionalLight;
  /** 0 by day to 1 once every lamp is lit. */
  glow: number;
  /** How bright the street lamps burn, 0 to 1. */
  dim: number;
  /** Anything else the bounce depends on (snow lying, a festive tint), as a number that moves with it. */
  tint: number;
}

export class LightField {
  readonly min = new THREE.Vector3();
  readonly size = new THREE.Vector3();
  private readonly cell: number;
  private readonly nx: number;
  private readonly nz: number;
  private readonly ny: number;
  private vis: THREE.WebGL3DRenderTarget | null = null;
  /** The sky's share being worked out again, and how far that has come. */
  private next: THREE.WebGL3DRenderTarget | null = null;
  private done = 0;
  private lampA: THREE.WebGL3DRenderTarget | null = null;
  private lampB: THREE.WebGL3DRenderTarget | null = null;
  private bounce: THREE.WebGLRenderTarget | null = null;
  private bakedFor = -1;
  private readonly probe = new THREE.DirectionalLight(0xffffff, 0);
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly flat = new THREE.Camera();
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly lampMat: THREE.ShaderMaterial;
  private readonly lampData = new Float32Array(MAX_LAMPS * 3 * 4);
  private readonly lampTex: THREE.DataTexture;
  private lamps: Lamp[] = [];
  /** All that shines in the scene, strongest first: `lamps` are those that fit. */
  private found: Lamp[] = [];
  private lampsFor = -1;
  private lampsEpoch = -1;
  private lampsSeen = -1e9;
  private readonly lampSig = new Float32Array(MAX_LAMPS * 4);
  private lampAt = -1e9;
  private lit = false;
  private readonly above: THREE.OrthographicCamera;
  private bounceSig: number[] = [];
  private bounceAt = -1e9;
  /** Which shape of the room the picture from above (its depth: how high things stand) was drawn of. */
  private topsFor = -1;

  constructor(b: FieldBox, staticLayer: number) {
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    this.cell = Math.max(MIN_CELL, Math.max(w, d) / MAX_CELLS);
    this.nx = Math.max(4, Math.ceil(w / this.cell));
    this.nz = Math.max(4, Math.ceil(d / this.cell));
    const tall = b.height + 1.2 + BELOW;
    this.ny = Math.max(6, Math.min(14, Math.ceil(tall / Math.max(0.36, this.cell))));
    this.min.set(b.minX, -BELOW, b.minZ);
    this.size.set(w, tall, d);
    const p = this.probe;
    p.castShadow = true;
    p.shadow.autoUpdate = false;
    p.shadow.mapSize.set(SKY_MAP, SKY_MAP);
    this.lampTex = new THREE.DataTexture(this.lampData, 3, MAX_LAMPS, THREE.RGBAFormat, THREE.FloatType);
    const shared = {
      uMin: { value: this.min },
      uSize: { value: this.size },
    };
    const add = {
      vertexShader: QUAD_VERT,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    } as const;
    this.skyMat = new THREE.ShaderMaterial({
      ...add,
      fragmentShader: SKY_FRAG,
      uniforms: {
        ...shared,
        uDepth: { value: null },
        uTo: { value: new THREE.Matrix4() },
        uY: { value: 0 },
        uDir: { value: new THREE.Vector3() },
        uWeight: { value: 1 / SKY_DIRS },
        uCell: { value: this.cell },
      },
    });
    this.lampMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: LAMP_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...shared,
        uLamps: { value: this.lampTex },
        uVis: { value: OPEN_SKY },
        uCount: { value: 0 },
        uY: { value: 0 },
        uOut: { value: 0 },
        uTops: { value: null },
        uTopsOn: { value: 0 },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.skyMat);
    this.quad.frustumCulled = false;
    const c = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, ABOVE.near, ABOVE.far);
    c.position.set(b.minX + w / 2, ABOVE.y, b.minZ + d / 2);
    c.up.set(0, 0, -1);
    c.lookAt(b.minX + w / 2, 0, b.minZ + d / 2);
    c.layers.set(staticLayer);
    c.updateMatrixWorld();
    this.above = c;
  }

  private volume(): THREE.WebGL3DRenderTarget {
    const t = new THREE.WebGL3DRenderTarget(this.nx, this.nz, this.ny, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.ClampToEdgeWrapping;
    return t;
  }

  /** The height of the middle of layer `i`. */
  private layerY(i: number): number {
    return this.min.y + ((i + 0.5) / this.ny) * this.size.y;
  }

  /**
   * Looks at the sky from every cell: one depth map of the still scene per direction, added into the volume.
   * `cast` draws the still casters into a light's own shadow map.
   */
  private bakeSky(r: THREE.WebGLRenderer, cast: (light: THREE.DirectionalLight) => void): void {
    this.next ??= this.volume();
    const p = this.probe;
    const mid = v3.copy(this.min).addScaledVector(this.size, 0.5).clone();
    const reach = this.size.length() / 2 + 0.5;
    const cam = p.shadow.camera;
    cam.left = cam.bottom = -reach;
    cam.right = cam.top = reach;
    cam.near = 1;
    cam.far = reach * 2 + 20;
    cam.updateProjectionMatrix();
    const u = this.skyMat.uniforms;
    const autoClear = r.autoClear;
    r.autoClear = false;
    this.quad.material = this.skyMat;
    const until = this.vis ? Math.min(SKY_DIRS, this.done + DIRS_A_FRAME) : SKY_DIRS;
    for (let i = this.done; i < until; i++) {
      // Even over the upper half of the sphere, spun by the golden angle.
      const y = 1 - (i + 0.5) / SKY_DIRS;
      const a = i * 2.399963;
      const flat = Math.sqrt(1 - y * y);
      u.uDir!.value.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
      p.position.copy(mid).addScaledVector(u.uDir!.value, reach + 10);
      p.target.position.copy(mid);
      p.updateMatrixWorld();
      p.target.updateMatrixWorld();
      p.shadow.needsUpdate = true;
      cast(p);
      u.uDepth!.value = p.shadow.map!.depthTexture;
      u.uTo!.value.copy(p.shadow.matrix);
      for (let l = 0; l < this.ny; l++) {
        u.uY!.value = this.layerY(l);
        r.setRenderTarget(this.next, l);
        if (i === 0) {
          r.setClearColor(0x000000, 0);
          r.clear(true, false, false);
        }
        r.render(this.quad, this.flat);
      }
    }
    r.autoClear = autoClear;
    this.done = until;
    if (until < SKY_DIRS) return;
    // Whole: it takes the old one's place, and what was worked out through that is stale.
    [this.vis, this.next] = [this.next, this.vis];
    this.next?.dispose();
    this.next = null;
    p.shadow.map?.dispose();
    p.shadow.map = null;
    this.lampSig.fill(-1);
    this.bounceSig = [];
  }

  /** Finds what shines in the scene: its real lights, and everything painted to glow. */
  private findLamps(scene: THREE.Scene): void {
    const out: Lamp[] = [];
    const inside = (p: THREE.Vector3) =>
      p.x > this.min.x - 1 &&
      p.x < this.min.x + this.size.x + 1 &&
      p.z > this.min.z - 1 &&
      p.z < this.min.z + this.size.z + 1;
    scene.traverse((o) => {
      const l = o as THREE.PointLight;
      if (l.isPointLight) {
        out.push({
          at: new THREE.Vector3(),
          radius: (l.userData.reach as number | undefined) ?? (l.distance || 6),
          color: new THREE.Color(),
          face: new THREE.Vector3(),
          sided: 0,
          light: l,
          night: false,
          street: false,
          steady: -1,
        });
        return;
      }
      const m = o as THREE.Mesh;
      if (m.userData.fire) {
        const [w, h] = [m.scale.x, m.scale.y];
        const at = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
        at.y += h * 0.5;
        if (!inside(at)) return;
        const size = Math.sqrt(w * h);
        out.push({
          at,
          radius: 1.5 + size * 4,
          color: new THREE.Color(FIRELIGHT).multiplyScalar(0.55 + size * 3),
          face: new THREE.Vector3(),
          sided: 0,
          night: false,
          street: false,
          steady: 1,
        });
        return;
      }
      if (!m.isMesh || m.userData.noLamp || m.name.startsWith("baked")) return;
      const glow = m.userData.nightGlow as NightGlow | undefined;
      const mat = (glow ? glow.night : m.material) as THREE.MeshBasicMaterial;
      if (!mat || Array.isArray(mat) || !mat.isMeshBasicMaterial || mat.transparent) return;
      if (!glow && !m.userData.lamp && this.outdoors) return;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.actor) return;
      const g = m.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox!);
      box.getSize(size);
      const s = [size.x, size.y, size.z];
      const thin = s[0]! <= s[1]! && s[0]! <= s[2]! ? 0 : s[1]! <= s[2]! ? 1 : 2;
      const scale = m.matrixWorld.getMaxScaleOnAxis();
      const area = (s.reduce((a, x) => a * Math.max(x, 1e-3), 1) / Math.max(s[thin]!, 1e-3)) * scale * scale;
      if (area < 0.0012) return;
      const flat = s[thin]! < 0.35 * Math.max(...s.filter((_, i) => i !== thin));
      const face = new THREE.Vector3(thin === 0 ? 1 : 0, thin === 1 ? 1 : 0, thin === 2 ? 1 : 0);
      face.applyMatrix3(normalMatrix.getNormalMatrix(m.matrixWorld)).normalize();
      // A lamp head shines down, not up into its own shade.
      if (thin === 1 && face.y > 0) face.negate();
      const at = box.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld);
      if (flat) at.addScaledVector(face, 0.16);
      if (!inside(at)) return;
      const color = new THREE.Color(mat.color);
      if (mat.map) color.multiply(meanOf(mat.map));
      const strength = Math.min(1.6, 0.42 + Math.sqrt(area) * 1.5) * ((m.userData.lamp as number) ?? 1);
      color.multiplyScalar(strength);
      out.push({
        at,
        radius: (m.userData.reach as number | undefined) ?? Math.min(5.5, 1.7 + Math.sqrt(area) * 3.4),
        color,
        face,
        sided: flat ? 1 : 0,
        night: !!glow,
        street: !!m.userData.street,
        steady: 1,
      });
    });
    // The strongest first, in case there are more than the table holds; a street lamp always has its place.
    const weight = (l: Lamp) => (l.light ? 99 : (l.street ? 9 : 0) + loudness(l));
    const byWeight = (list: Lamp[]) => list.sort((a, b) => weight(b) - weight(a));
    byWeight(out);
    this.found = this.outdoors ? byWeight(gathered(out)) : out;
    const lamps = this.found.slice(0, MAX_LAMPS);
    // The same lamps as before keep their volume; a new set is worked out afresh.
    const same =
      lamps.length === this.lamps.length &&
      lamps.every(
        (l, i) =>
          l.light === this.lamps[i]!.light && l.at.equals(this.lamps[i]!.light ? l.at : this.lamps[i]!.at),
      );
    if (same) return;
    this.lamps = lamps;
    this.lampSig.fill(-1);
  }

  /** Whether the room is under the sky: there, only what is marked as a lamp shines (a sign is not one by day). */
  outdoors = false;

  /** Works the lamps' volume out again when one of them has changed enough to see. */
  private bakeLamps(r: THREE.WebGLRenderer, glow: number, dim: number, now: number): void {
    const sig = this.lampSig;
    let worst = 0;
    let any = false;
    this.lamps.forEach((l, i) => {
      const o = i * 12;
      const d = this.lampData;
      if (l.light) {
        l.light.getWorldPosition(l.at);
        let shown = true;
        for (let p: THREE.Object3D | null = l.light; p; p = p.parent) if (p.userData.dark) shown = false;
        const now1 = shown ? l.light.intensity : 0;
        // Eased towards, unless it was switched or turned well up or down.
        const jump = Math.abs(now1 - l.steady) > 0.45 * Math.max(now1, l.steady, 0.05);
        l.steady = l.steady < 0 || jump ? now1 : l.steady + (now1 - l.steady) * 0.02;
        tmpColor.copy(l.light.color).multiplyScalar(l.steady * ((l.light.userData.gain as number) ?? 1));
      } else tmpColor.copy(l.color).multiplyScalar((l.night ? glow : 1) * (l.street ? dim : 1));
      d[o] = l.at.x;
      d[o + 1] = l.at.y;
      d[o + 2] = l.at.z;
      d[o + 3] = l.radius;
      d[o + 4] = tmpColor.r;
      d[o + 5] = tmpColor.g;
      d[o + 6] = tmpColor.b;
      d[o + 8] = l.face.x;
      d[o + 9] = l.face.y;
      d[o + 10] = l.face.z;
      d[o + 11] = l.sided;
      const lum = tmpColor.r + tmpColor.g + tmpColor.b;
      any ||= lum > 0.01;
      const s = i * 4;
      const moved =
        Math.abs(sig[s]! - l.at.x) + Math.abs(sig[s + 1]! - l.at.y) + Math.abs(sig[s + 2]! - l.at.z);
      worst = Math.max(worst, moved * 2, Math.abs(sig[s + 3]! - lum) / Math.max(0.4, sig[s + 3]!, lum));
    });
    if (!any && !this.lit) return;
    // A small change (dusk creeping in) waits its turn; a switch, or a lamp carried a step, shows at once.
    if (worst < 0.03 || (worst < 0.3 && now - this.lampAt < 250) || now - this.lampAt < 30) return;
    this.lampAt = now;
    this.lit = any;
    this.lamps.forEach((l, i) => {
      const o = i * 12;
      sig[i * 4] = l.at.x;
      sig[i * 4 + 1] = l.at.y;
      sig[i * 4 + 2] = l.at.z;
      sig[i * 4 + 3] = this.lampData[o + 4]! + this.lampData[o + 5]! + this.lampData[o + 6]!;
    });
    this.lampA ??= this.volume();
    this.lampB ??= this.volume();
    this.lampTex.needsUpdate = true;
    const u = this.lampMat.uniforms;
    u.uCount!.value = this.lamps.length;
    u.uVis!.value = this.vis?.texture ?? OPEN_SKY;
    u.uTops!.value = this.bounce?.depthTexture ?? null;
    u.uTopsOn!.value = this.topsFor >= 0 ? 1 : 0;
    this.quad.material = this.lampMat;
    for (const [out, target] of [this.lampA, this.lampB].entries()) {
      u.uOut!.value = out;
      for (let l = 0; l < this.ny; l++) {
        u.uY!.value = this.layerY(l);
        r.setRenderTarget(target, l);
        r.render(this.quad, this.flat);
      }
    }
  }

  /** Draws the lit room from above when its light has changed, for the light that comes up off the floor. */
  private bakeBounce(r: THREE.WebGLRenderer, scene: THREE.Scene, light: FieldLight, now: number): void {
    const s = light.sun;
    const t = s.target.position;
    // The sun's own direction, not its place: it follows the player about.
    v3.copy(s.position).sub(t).normalize();
    const sig = [v3.x, v3.y, v3.z, s.color.r * s.intensity, s.color.b * s.intensity, light.glow, light.tint];
    const old = this.bounceSig;
    const changed = old.length ? Math.max(...sig.map((x, i) => Math.abs(x - old[i]!))) : 9;
    if (changed < 0.03 || (changed < 0.5 && now - this.bounceAt < 900)) return;
    this.bounceSig = sig;
    this.bounceAt = now;
    this.bounce ??= new THREE.WebGLRenderTarget(BOUNCE_MAP, BOUNCE_MAP, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthTexture: new THREE.DepthTexture(BOUNCE_MAP, BOUNCE_MAP, THREE.FloatType),
    });
    const background = scene.background;
    const needs = r.shadowMap.needsUpdate;
    r.shadowMap.needsUpdate = false;
    scene.background = null;
    r.setClearColor(0x000000, 1);
    r.setRenderTarget(this.bounce);
    r.clear();
    r.render(scene, this.above);
    r.setClearColor(0x000000, 0);
    scene.background = background;
    r.shadowMap.needsUpdate = needs;
    if (this.topsFor === this.bakedFor) return;
    // New heights: the lamps are worked out again with what stands in their way.
    this.topsFor = this.bakedFor;
    this.lampSig.fill(-1);
  }

  /**
   * Before the scene is drawn: the sky's share and the lamps, if they are stale. `shape` counts changes to the room's
   * still geometry; `within` runs its work inside a render, where three can draw shadow maps.
   */
  before(
    r: THREE.WebGLRenderer,
    scene: THREE.Scene,
    shape: number,
    within: (work: (cast: (light: THREE.DirectionalLight) => void) => void) => void,
    light: FieldLight,
    now: number,
  ): void {
    if (this.bakedFor !== shape) {
      this.bakedFor = shape;
      this.done = 0;
      this.lampsFor = -1;
    }
    if (this.done < SKY_DIRS) within((cast) => this.bakeSky(r, cast));
    // Lamps come with the room's shape, and with what is put up in it later (a string of lights, a bonfire).
    const added = sceneEpoch();
    if (this.lampsFor !== shape || (added !== this.lampsEpoch && now - this.lampsSeen > LOOK_FOR_LAMPS_MS)) {
      this.lampsFor = shape;
      this.lampsEpoch = added;
      this.lampsSeen = now;
      this.findLamps(scene);
    }
    this.bakeLamps(r, light.glow, light.dim, now);
  }

  /** After it is drawn (its shadow maps are fresh): the bounce, for the next frames. */
  after(r: THREE.WebGLRenderer, scene: THREE.Scene, light: FieldLight, now: number): void {
    this.bind(0);
    this.bakeBounce(r, scene, light, now);
  }

  /** Points every lit material at this room's light. */
  bind(bounce = this.bounce ? 1 : 0): void {
    SHADE.uVis.value = this.vis?.texture ?? OPEN_SKY;
    SHADE.uLampA.value = this.lit && this.lampA ? this.lampA.texture : NO_LAMPS;
    SHADE.uLampB.value = this.lit && this.lampB ? this.lampB.texture : NO_LAMPS;
    SHADE.uBounce.value = bounce && this.bounce ? this.bounce.texture : NO_BOUNCE;
    SHADE.uFieldMin.value.copy(this.min);
    SHADE.uFieldInv.value.set(1 / this.size.x, 1 / this.size.z, 1 / this.size.y);
    SHADE.uFieldStep.value = this.cell * 0.75;
    SHADE.uShadeK.value.x = bounce;
    // Indoors there is little else: a room is lit by its lamps.
    SHADE.uShadeK.value.y = this.lit ? (this.outdoors ? 1 : 1.45) : 0;
  }

  /** The lamps' light, cell by cell: what mist between them glows with. */
  get lampMap(): THREE.Texture {
    return this.lit && this.lampA ? this.lampA.texture : NO_LAMPS;
  }

  /** Lamps were added or taken away without the room's shape changing. */
  relamp(): void {
    this.lampsFor = -1;
  }

  dispose(): void {
    unbindField();
    this.vis?.dispose();
    this.next?.dispose();
    this.next = null;
    this.lampA?.dispose();
    this.lampB?.dispose();
    this.bounce?.dispose();
    this.vis = this.lampA = this.lampB = null;
    this.bounce = null;
    this.probe.shadow.map?.dispose();
    this.lampTex.dispose();
    this.skyMat.dispose();
    this.lampMat.dispose();
    this.quad.geometry.dispose();
  }
}

/** Lit materials read open sky and no lamps: for what has no room round it (an icon, a preview). */
export function unbindField(): void {
  SHADE.uVis.value = OPEN_SKY;
  SHADE.uLampA.value = NO_LAMPS;
  SHADE.uLampB.value = NO_LAMPS;
  SHADE.uBounce.value = NO_BOUNCE;
  SHADE.uFieldMin.value.set(0, 0, 0);
  SHADE.uFieldInv.value.set(1, 1, 1);
  SHADE.uShadeK.value.x = 0;
  SHADE.uShadeK.value.y = 0;
}
