/**
 * The town's sky and weather (ported from `web/src/game/sky.ts`): a sun that rises and sets, stars and a phased
 * moon, clouds, fog (as thick as the visibility says), drizzle, rain, storms with lightning, snow that settles on
 * roofs, and a pond that ices over below freezing (`cold3d.ts`). The light follows the game's clock smoothly:
 * lamps and windows switch on at dusk and dim in by degrees, and the sun swings round the sky.
 */

import { type Festive, festiveFog } from "@tokenmaxxing/core/festive.ts";
import { worldWall } from "@tokenmaxxing/core/range.ts";
import { CALM, fogOf, iceOver, type Light, moonPhase, type Weather } from "@tokenmaxxing/core/sky.ts";
import * as THREE from "three";
import { festiveGrade, festiveSky } from "../../game/festive-palette.ts";
import { isEye, type Lens } from "../engine/lens.ts";
import type { RoomLight } from "../engine/pipeline.ts";
import { lookOn } from "../engine/shade.ts";
import { ICE } from "./cold3d.ts";
import { setStreetLampDim } from "./props.ts";
import { snowOn } from "./snow3d.ts";

interface FxStageRef {
  name: string;
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  target: THREE.Vector3;
}

/** What the stage lends the effects: its stages and its lamps. */
interface FxHost {
  stages: FxStageRef[];
  town: FxStageRef;
  /** The stage being shown. */
  current: () => string;
  /** Lamps and windows on or off (the part of night that is a switch, not a dimmer). */
  applyNight: (on: boolean) => void;
}

/** The game's side of the sky: its clock, the server's weather and its sun. */
interface FxOptions {
  /** Now, in ms: the game's sky clock. */
  clock: () => number;
  /** The weather to show (already with winter's snow rule). */
  weather: () => Weather;
  /** The sun's light at a time (the game's, over Copenhagen). */
  light: (ms: number) => Light;
  /** How bright the street lamps burn, 0..1 (dimmed while power is expensive: `game/grid.ts`). */
  lampDim?: () => number;
  /** The festive theme in play (the game's `festiveNow`): tints the sky and light, brings Halloween's ground mist. */
  festive?: () => Festive | null;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const col = (hex: string) => new THREE.Color(hex);
const constants = new Map<string, THREE.Color>();
/** A colour that is only read (mixed from, copied): made once, not parsed from its string every frame. */
const fixed = (hex: string): THREE.Color => {
  let c = constants.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    constants.set(hex, c);
  }
  return c;
};
const mixTo = (out: THREE.Color, a: THREE.Color, b: THREE.Color, k: number) =>
  out.copy(a).lerp(b, clamp01(k));
const scratch = new THREE.Color();
const tmpColA = new THREE.Color();
const tmpColB = new THREE.Color();
const tmpColC = new THREE.Color();
const tmpColD = new THREE.Color();
const tmpHemi = new THREE.Color();
const tmpSun = new THREE.Color();
const tmpBg = new THREE.Color();
const murkGrey = new THREE.Color(0.7, 0.72, 0.76);
const skyAt = new THREE.Vector3();
const windVec = new THREE.Vector2();
const rainVel = new THREE.Vector3();
const rainDir = new THREE.Vector3();
const UP_Y = new THREE.Vector3(0, 1, 0);
/** A 0..255 sRGB triple as a colour, in a shared scratch (read it before the next call). */
const srgb = (c: readonly [number, number, number]) =>
  scratch.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
const MIST = "#b9a6d8";

const SKY_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // As far off as can be, so it only fills what nothing stands in front of.
  gl_Position.z = gl_Position.w;
}
`;
const SKY_FRAG = /* glsl */ `
varying vec2 vUv;
uniform vec3 top; uniform vec3 hor; uniform vec3 cloudCol;
uniform float dark; uniform float time; uniform float cloud; uniform float flash;
uniform float aspect; uniform float wind; uniform float moonAge; uniform float murk;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1.,0.)), f.x), mix(h(i+vec2(0.,1.)), h(i+vec2(1.,1.)), f.x), f.y); }
float fbm(vec2 p){
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a*n(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main(){
  vec3 c = mix(hor, top, smoothstep(0.0, 1.0, vUv.y));
  vec2 p = vec2(vUv.x * aspect, vUv.y);
  float night = dark * dark * (1.0 - cloud * 0.9);
  // Stars: a few hundred cells, some bigger, all twinkling.
  vec2 g = p * 64.0; vec2 id = floor(g); float r = h(id);
  float rad = 0.16 + 0.22 * h(id + 3.0);
  float star = step(0.975, r) * step(length(fract(g) - 0.5), rad) * (0.6 + 0.4 * sin(time * 2.0 + r * 60.0));
  c += vec3(0.9, 0.93, 1.0) * star * night * (0.5 + 0.5 * vUv.y);
  // The moon, at its phase: the lit side bright, the rest a faint disc.
  vec2 mc = vec2(aspect * 0.78, 0.8); float R = 0.05;
  vec2 d = (p - mc) / R; float len = length(d);
  float a = 6.2831853 * moonAge;
  if (len < 1.0) {
    float nz = sqrt(1.0 - len*len);
    float lit = smoothstep(-0.04, 0.04, dot(vec3(d, nz), vec3(sin(a), 0.0, -cos(a))));
    float crater = 0.06 * step(0.8, h(floor(d * 6.0)));
    vec3 mcol = mix(vec3(0.16, 0.2, 0.33), vec3(0.96, 0.94, 0.86) - crater, lit);
    c = mix(c, mcol, night);
  } else c += vec3(0.8, 0.85, 1.0) * 0.12 * exp(-(len - 1.0) * 3.5) * night;
  // Clouds drifting with the wind: more of them the heavier the cover.
  float f = fbm(p * 2.4 + vec2(time * wind * 0.012, 0.0));
  float m = smoothstep(0.66 - cloud * 0.36, 0.86 - cloud * 0.3, f)
    * (0.35 + 0.65 * smoothstep(0.0, 0.5, vUv.y + cloud * 0.3));
  c = mix(c, cloudCol, m * (0.55 + 0.4 * cloud));
  c = mix(c, c * vec3(0.7, 0.74, 0.8), murk);
  c += vec3(0.75, 0.8, 1.0) * flash * (0.35 + 0.65 * m);
  gl_FragColor = vec4(c, 1.0);
}
`;

/**
 * The same sky from eye level: a dome, worked out from the way each pixel looks. The sun stands where the light comes
 * from; clouds lie on a ceiling and thin out to the horizon; and under it, for the tiers that draw no sea, a flat one.
 */
const DOME_VERT = /* glsl */ `
uniform vec3 uRay0; uniform vec3 uRayX; uniform vec3 uRayY;
varying vec3 vRay;
void main(){
  vec2 at = position.xy + 0.5;
  vRay = uRay0 + uRayX * at.x + uRayY * at.y;
  gl_Position = vec4(position.xy * 2.0, 1.0, 1.0);
}
`;
const DOME_FRAG = SKY_FRAG.replace(
  "varying vec2 vUv;",
  "varying vec3 vRay; uniform vec3 uSunAt; uniform vec3 uSunCol; uniform vec3 uSea;",
).replace(
  /void main\(\)\{[\s\S]*$/,
  /* glsl */ `void main(){
  vec3 d = normalize(vRay);
  float up = max(d.y, 0.0);
  vec3 c = mix(hor, top, pow(smoothstep(0.0, 0.75, up), 0.62));
  // Haze lies on the horizon, brighter on the sun's side.
  float toSun = dot(d, uSunAt);
  c += uSunCol * (0.16 * pow(max(toSun, 0.0), 6.0) + 0.06 * pow(1.0 - up, 6.0)) * (1.0 - dark) * (1.0 - cloud * 0.7);
  float night = dark * dark * (1.0 - cloud * 0.9);
  if (night > 0.01 && d.y > 0.0) {
    vec2 g = vec2(atan(d.x, d.z) * 28.0, d.y * 46.0); vec2 id = floor(g); float r = h(id);
    float rad = 0.10 + 0.16 * h(id + 3.0);
    float star = step(0.962, r) * smoothstep(rad, rad * 0.4, length(fract(g) - 0.5)) * (0.6 + 0.4 * sin(time * 2.0 + r * 60.0));
    c += vec3(0.9, 0.93, 1.0) * star * night * smoothstep(0.02, 0.25, d.y);
  }
  // The sun, or at night the moon at its phase, where the shadows say it is.
  vec3 side = normalize(cross(uSunAt, vec3(0.0, 1.0, 0.0)));
  vec3 over = cross(side, uSunAt);
  if (toSun > 0.0) {
    vec2 q = vec2(dot(d, side), dot(d, over)) / 0.042;
    float len = length(q);
    float disc = smoothstep(1.0, 0.86, len);
    float clear = 1.0 - cloud * 0.85;
    c = mix(c, uSunCol * 1.5 + 0.35, disc * (1.0 - dark) * clear);
    c += uSunCol * 0.5 * exp(-len * 0.55) * (1.0 - dark) * clear;
    if (len < 1.0) {
      float a = 6.2831853 * moonAge;
      float nz = sqrt(1.0 - len * len);
      float lit = smoothstep(-0.04, 0.04, dot(vec3(q, nz), vec3(sin(a), 0.0, -cos(a))));
      c = mix(c, mix(vec3(0.16, 0.2, 0.33), vec3(0.96, 0.94, 0.86) - 0.06 * step(0.8, h(floor(q * 6.0))), lit), night);
    } else c += vec3(0.8, 0.85, 1.0) * 0.10 * exp(-(len - 1.0) * 1.6) * night;
  }
  if (d.y > 0.004) {
    // The ceiling the clouds hang on: near overhead, far away at the horizon.
    vec2 p = d.xz / (d.y + 0.16) * 0.62;
    float f = fbm(p * 1.9 + vec2(time * wind * 0.006, 0.0));
    float m = smoothstep(0.62 - cloud * 0.36, 0.84 - cloud * 0.3, f) * smoothstep(0.0, 0.22, d.y + cloud * 0.12);
    // Lit from the sun's side, their bellies in shade.
    float thick = fbm(p * 1.9 + vec2(time * wind * 0.006, 0.0) - uSunAt.xz * 0.22);
    vec3 lit = cloudCol * (0.80 + 0.32 * clamp(f - thick + 0.35, 0.0, 1.0));
    c = mix(c, lit, m * (0.62 + 0.36 * cloud));
    c += vec3(0.75, 0.8, 1.0) * flash * (0.35 + 0.65 * m);
  } else if (d.y < 0.0) {
    c = mix(c, uSea, smoothstep(0.0, -0.16, d.y) * 0.85);
    float wave = n(vec2(d.x, d.z) / max(-d.y, 0.02) * 2.0 + time * 0.3);
    c += (wave - 0.5) * 0.05 * smoothstep(0.0, -0.1, d.y);
  }
  c = mix(c, c * vec3(0.7, 0.74, 0.8), murk);
  gl_FragColor = vec4(c, 1.0);
}
`,
);

const RAIN_MAX = 900;
const SNOW_MAX = 700;
const REACH = 17;

/** How fast the rain falls, in world units a second. */
const fallSpeed = (w: Weather): number => (w.kind === "drizzle" ? 9 : w.kind === "storm" ? 17 : 14);

/** The lightning's brightness `e` seconds after a strike: a double flicker, then a fade out. */
function flashCurve(e: number): number {
  if (e < 0.07) return 0.9;
  if (e < 0.13) return 0.15;
  if (e < 0.2) return 0.8;
  if (e < 0.5) return 0.8 * (1 - (e - 0.2) / 0.3);
  return 0;
}

class Particles {
  readonly group = new THREE.Group();
  private readonly rain: THREE.InstancedMesh;
  private readonly snow: THREE.InstancedMesh;
  private readonly rainPos: THREE.Vector3[] = [];
  private readonly snowPos: THREE.Vector3[] = [];
  private readonly ripples: { m: THREE.Mesh; age: number }[] = [];
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly instanceScale = new THREE.Vector3(1, 1, 1);
  private readonly bolt = new THREE.Group();
  /** A bolt's segments: one box, stretched to each one's length, and one material. */
  private readonly boltBox = new THREE.BoxGeometry(0.07, 1, 0.07);
  private readonly boltMat = new THREE.MeshBasicMaterial({
    color: "#f4f7ff",
    transparent: true,
    depthWrite: false,
  });
  private boltUntil = 0;
  private flashAt = -9;
  private nextBolt = 0;
  flash = 0;
  density = 1;
  calm = false;

  constructor() {
    const rnd = (a: number) => (Math.random() - 0.5) * 2 * a;
    this.rain = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.014, 0.5, 0.014),
      new THREE.MeshBasicMaterial({ color: "#bcd8ff", transparent: true, opacity: 0.6, depthWrite: false }),
      RAIN_MAX,
    );
    this.snow = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.07, 0.07, 0.07),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.95, depthWrite: false }),
      SNOW_MAX,
    );
    for (const m of [this.rain, this.snow]) {
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    }
    for (let i = 0; i < RAIN_MAX; i++) {
      this.rainPos.push(new THREE.Vector3(rnd(REACH), Math.random() * 11, rnd(REACH)));
    }
    for (let i = 0; i < SNOW_MAX; i++) {
      this.snowPos.push(new THREE.Vector3(rnd(REACH), Math.random() * 10, rnd(REACH)));
    }
    // Eighteen ripple rings, reused as the rain lands, each one starting spent (age 9).
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.06, 0.09, 12),
        new THREE.MeshBasicMaterial({
          color: "#d6e4fa",
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.group.add(m);
      this.ripples.push({ m, age: 9 });
    }
    this.group.add(this.bolt);
  }

  /** A bolt and its flash, now. */
  private strike(t: number, centre: THREE.Vector3): void {
    this.bolt.clear();
    const x = centre.x + (Math.random() - 0.5) * 16;
    const z = centre.z + (Math.random() - 0.5) * 12;
    let px = x;
    let py = 15;
    let pz = z;
    while (py > 0.05) {
      const ny = Math.max(0, py - 1 - Math.random() * 1.2);
      const nx = px + (Math.random() - 0.5) * 1.2;
      const nz = pz + (Math.random() - 0.5) * 1.2;
      const seg = new THREE.Mesh(this.boltBox, this.boltMat);
      seg.scale.y = Math.hypot(nx - px, ny - py, nz - pz);
      seg.position.set((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2);
      seg.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(nx - px, ny - py, nz - pz).normalize(),
      );
      this.bolt.add(seg);
      px = nx;
      py = ny;
      pz = nz;
    }
    this.boltUntil = t + 0.35;
    this.flash = 1;
    this.flashAt = t;
  }

  update(dt: number, t: number, w: Weather, centre: THREE.Vector3, wind: THREE.Vector2): void {
    const falls = w.kind === "rain" || w.kind === "drizzle" || w.kind === "storm";
    const snows = w.kind === "snow";
    // The full look lays its own rain over the finished picture (`engine/post.ts`), and its rings on the wet ground.
    const drawn = falls && !lookOn();
    const rainN = drawn
      ? Math.round(w.intensity * RAIN_MAX * this.density * (w.kind === "drizzle" ? 0.7 : 1))
      : 0;
    const snowN = snows ? Math.round(w.intensity * SNOW_MAX * this.density) : 0;
    this.rain.count = rainN;
    this.snow.count = snowN;
    this.group.position.set(centre.x, 0, centre.z);
    // Rain: streaks slanted with the wind.
    if (rainN) {
      rainVel.set(wind.x * 3, -fallSpeed(w), wind.y * 3);
      rainDir.copy(rainVel).normalize().negate();
      this.q.setFromUnitVectors(UP_Y, rainDir);
      const k = w.kind === "drizzle" ? 0.6 : w.kind === "storm" ? 1.4 : 1;
      this.instanceScale.set(1, k, 1);
      for (let i = 0; i < rainN; i++) {
        const p = this.rainPos[i]!;
        p.addScaledVector(rainVel, dt * (0.8 + (i % 7) * 0.06));
        if (p.y < 0.05) {
          if (Math.random() < 0.05) this.drop(p.x, p.z);
          p.set((Math.random() - 0.5) * 2 * REACH, 10 + Math.random() * 3, (Math.random() - 0.5) * 2 * REACH);
        }
        this.m4.compose(p, this.q, this.instanceScale);
        this.rain.setMatrixAt(i, this.m4);
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }
    if (snowN) {
      this.q.identity();
      for (let i = 0; i < snowN; i++) {
        const p = this.snowPos[i]!;
        this.instanceScale.setScalar(0.44 + (i % 5) * 0.13);
        p.y -= dt * (0.7 + (i % 5) * 0.15) * (1 + w.intensity);
        p.x += (wind.x * 0.5 + Math.sin(t * 0.9 + i) * 0.4) * dt;
        p.z += (wind.y * 0.5 + Math.cos(t * 0.8 + i * 1.7) * 0.3) * dt;
        if (p.y < 0.05) {
          p.set((Math.random() - 0.5) * 2 * REACH, 9 + Math.random() * 2, (Math.random() - 0.5) * 2 * REACH);
        }
        this.m4.compose(p, this.q, this.instanceScale);
        this.snow.setMatrixAt(i, this.m4);
      }
      this.snow.instanceMatrix.needsUpdate = true;
    }
    // Ripples where it lands.
    for (const r of this.ripples) {
      r.age += dt;
      const k = r.age / 0.45;
      r.m.visible = k < 1 && drawn;
      if (r.m.visible) {
        r.m.scale.setScalar(1 + k * 3);
        (r.m.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
      }
    }
    // Lightning: now and then in a storm, a double flicker and a bolt.
    if (w.kind === "storm" && !this.calm) {
      if (t > this.nextBolt) {
        this.strike(t, centre);
        this.nextBolt = t + 5 + Math.random() * 8;
      }
    }
    const e = t - this.flashAt;
    this.flash = this.calm ? 0 : flashCurve(e);
    this.bolt.visible = t < this.boltUntil && (e < 0.2 || Math.floor(e * 40) % 2 === 0);
  }

  private drop(x: number, z: number): void {
    const r = this.ripples.find((q) => q.age > 0.45);
    if (!r) return;
    r.age = 0;
    r.m.position.set(x, 0.11, z);
  }
}

/** How deep the snow lies, shared by every patched material (materials outlive a town and its `Fx`). */
const SNOW = { value: 0 };

/**
 * No snow on anything: for a room indoors. Its furniture shares the town's materials, so snow left lying from
 * outside would whiten every table top; back outside it settles again.
 */
export const meltSnow = (): void => {
  SNOW.value = 0;
};

/** Seconds the light takes to catch up with the clock. */
const BLEND = 0.35;

export class Fx {
  private readonly host: FxHost;
  private readonly particles = new Particles();
  private readonly opts: FxOptions;
  private readonly sky: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** The sky from eye level (`DOME_FRAG`), made when somebody first looks. */
  private dome: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  /** 0..1 how deep the snow lies; shared by every patched material. */
  private readonly snowAmt = SNOW;
  private snowScan = 0;
  private readonly fogBank: THREE.Mesh[] = [];
  private weather: Weather = { ...CALM };
  private shown: Weather = { ...this.weather };
  /** 0..1 how wet the ground is: quickly in a shower, dry again a minute or two after. */
  private wet = 0;
  /** 0..1 how thick the fog is, eased (`fogOf`). */
  private fog = 0;
  /** 0..1 how thick a festive mist lies on the ground. */
  private mist = 0;
  /** The glow and dimmer the lamps were last set to, so they are only touched when these move. */
  private lampsApplied = { glow: 0, dim: 1 };
  /** The street lamps' dimmer, eased toward `lampDim` so they fade rather than blink. */
  private dim = 1;
  private lit = { dark: 0, warm: 0, glow: 0 };
  /** The sun's height in degrees, as last lit. */
  private elevation = 40;
  private nightOn = false;
  /** The festive theme in play, as of the last frame. */
  private festive: Festive | null = null;
  private lightsAt = -9;
  private pointLights = new Map<string, THREE.PointLight[]>();
  private flashBoost = 0;
  private lastT = performance.now() / 1000;

  /** 0 to 1: how much of the rain and snow to draw (the graphics settings'). */
  set density(d: number) {
    this.particles.density = d;
  }

  /** How far the rain and snow spread round the middle. 1 is `REACH` (17 units) each way; wider for a wider view. */
  set spread(k: number) {
    this.particles.group.scale.set(k, 1, k);
  }

  /** No lightning flashes. */
  set calm(on: boolean) {
    this.particles.calm = on;
  }

  constructor(host: FxHost, opts: FxOptions) {
    this.host = host;
    this.opts = opts;
    this.sky = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        uniforms: {
          top: { value: col("#5aa5e8") },
          hor: { value: col("#cfe8f8") },
          cloudCol: { value: col("#ffffff") },
          dark: { value: 0 },
          time: { value: 0 },
          cloud: { value: 0 },
          flash: { value: 0 },
          aspect: { value: 1.6 },
          wind: { value: 2 },
          moonAge: { value: 0.5 },
          murk: { value: 0 },
        },
        depthWrite: false,
      }),
    );
    this.sky.frustumCulled = false;
    // After everything solid: most of the picture is town, and would only be painted over.
    this.sky.renderOrder = 1000;
    // Snow settles on every upward-facing surface (ground, roofs, benches) via a shader patch, see `whiten`.
    this.whiten(host.town.scene);
    // Fog banks: soft white slabs drifting over the ground.
    const fogMat = new THREE.MeshBasicMaterial({
      color: "#e4e9ee",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), fogMat.clone());
      m.scale.set(5 + Math.random() * 4, 0.6 + Math.random() * 0.5, 3 + Math.random() * 2);
      m.position.set(Math.random() * 34, 0.5 + Math.random() * 1.5, Math.random() * 30);
      m.userData.speed = 0.15 + Math.random() * 0.25;
      m.visible = false;
      host.town.scene.add(m);
      this.fogBank.push(m);
    }
    host.town.scene.add(this.particles.group);
  }

  /** How dark the sky is now, 0 (day) to 1 (night), as last shown. */
  clockDark(): number {
    return this.lit.dark;
  }

  /** Tells the full look's light what the sky is doing (`RoomLight` in `engine/pipeline.ts`). */
  describe(l: RoomLight): void {
    const u = this.sky.material.uniforms;
    l.glow = clamp01((this.lit.glow - 0.3) / 0.45);
    l.dim = this.dim;
    l.sky.elevation = this.elevation;
    l.sky.dark = this.lit.dark;
    l.sky.cloud = this.shown.cloud;
    l.sky.flash = this.flashBoost;
    l.sky.tintK = 0;
    if (this.festive) {
      const g = festiveGrade(this.festive, this.lit.dark, this.lit.warm);
      l.sky.tint.copy(srgb(g.rgb as [number, number, number]));
      l.sky.tintK = Math.min(1, g.k * 1.5);
    }
    l.wind.copy(windVec);
    l.tint = this.snowAmt.value;
    l.mist.k = Math.max(this.fog, this.mist);
    l.mist.far = this.fog;
    l.mist.color.copy(fixed(this.mist > this.fog ? MIST : "#e4e9ee"));
    l.skyHigh.copy(u.top!.value);
    l.skyLow.copy(u.hor!.value);
    if (l.water) {
      const w = this.shown;
      const wet = w.kind === "rain" || w.kind === "drizzle" || w.kind === "storm";
      l.water.rain = wet ? clamp01(w.intensity) : 0;
      l.water.streaks = l.water.rain * this.particles.density * (w.kind === "drizzle" ? 0.7 : 1);
      l.water.fall.set(windVec.x * 3, -fallSpeed(w), windVec.y * 3);
      l.water.wet = this.wet;
      l.water.ice = ICE.value;
    }
  }

  /** Whether the sky dome is in the scene being shown (the town) rather than a plain background. */
  hasSky(): boolean {
    return this.sky.parent !== null;
  }

  /** The sky's colour at the horizon right now (for atmospheric haze). */
  horizon(): THREE.Color {
    return this.sky.material.uniforms.hor!.value;
  }

  private current(): FxStageRef {
    return this.host.stages.find((s) => s.name === this.host.current()) ?? this.host.town;
  }

  /** Jumps the light and weather to where the clock and weather say, with no blend: for a room just built. */
  settle(t: number, camera: Lens): void {
    ICE.value = iceOver(this.opts.weather()) ? 1 : 0;
    this.fog = fogOf(this.opts.weather());
    const w = this.opts.weather();
    this.wet =
      w.kind === "rain" || w.kind === "storm" || w.kind === "drizzle" ? clamp01(0.45 + w.intensity * 0.8) : 0;
    this.snowAmt.value = w.kind === "snow" && w.intensity > 0.05 ? 1 : 0;
    for (let i = 0; i < 3; i++) {
      this.lastT = t - 0.5;
      this.update(0, t, camera);
    }
  }

  /** Call once a frame, after the stage's own update. */
  update(_dt: number, t: number, camera: Lens): void {
    // Our own frame time (the renderer clamps its dt, which would slow the weather on a slow machine).
    const dt = Math.min(0.5, Math.max(0.001, t - this.lastT));
    this.lastT = t;
    const ms = this.opts.clock();
    const stage = this.current();
    const inTown = stage === this.host.town;
    const l = this.opts.light(ms);

    // Weather eases in and out.
    this.weather = this.opts.weather();
    const w = this.weather;
    const k = Math.min(1, dt * 1.5);
    const shown = this.shown;
    const fade = Math.min(1, dt * 3);
    if (shown.kind === w.kind) shown.intensity = lerp(shown.intensity, w.intensity, fade);
    else {
      // Cross over: fade the old intensity out first, then switch.
      shown.intensity = lerp(shown.intensity, 0, fade);
      if (shown.intensity < 0.05 || w.kind === "clear" || w.kind === "cloudy" || w.kind === "fog") {
        shown.kind = w.kind;
      }
    }
    shown.cloud = lerp(shown.cloud, w.cloud, k);
    shown.windMs = lerp(shown.windMs, w.windMs, k);
    shown.windDir = w.windDir;

    this.fog = lerp(this.fog, fogOf(w), k);
    const fog = this.fog;
    this.festive = this.opts.festive?.() ?? null;
    // Halloween's mist rides on the night; the weather's fog (`fog`) still alone greys the sky.
    const mist = festiveFog(this.festive) * (0.3 + 0.7 * this.lit.dark);
    this.mist = lerp(this.mist, mist, k);
    const haze = Math.max(fog, mist);

    // The light of the sky, with clouds dimming it.
    const storm = shown.kind === "storm" ? 0.2 : 0;
    const murk = shown.cloud * 0.35 + storm + 0.1 * fog;
    const glowTarget = Math.min(
      1,
      Math.max(l.darkness, l.warmth * 0.5, shown.cloud * 0.25 * (shown.kind === "storm" ? 2 : 1)),
    );
    const blend = Math.min(1, dt / BLEND);
    this.lit.dark = lerp(this.lit.dark, l.darkness, blend);
    this.lit.warm = lerp(this.lit.warm, l.warmth, blend);
    this.lit.glow = lerp(this.lit.glow, glowTarget, blend);
    const { dark, warm, glow } = this.lit;
    this.flashBoost = this.particles.flash;
    this.elevation = l.elevation;
    this.applyLight(dark, warm, murk, ms, l.elevation);

    // Lamps and windows come on once it's dim enough.
    if (!this.nightOn && glow > 0.4) {
      this.nightOn = true;
      this.host.applyNight(true);
    } else if (this.nightOn && glow < 0.3) {
      this.nightOn = false;
      this.host.applyNight(false);
    }
    this.dim = lerp(this.dim, this.opts.lampDim?.() ?? 1, Math.min(1, dt * 0.8));
    this.applyPointLights(glow, t);

    // The dome.
    if (inTown) {
      if (this.sky.parent !== stage.scene) stage.scene.add(this.sky);
      const eye = isEye(camera);
      this.sky.visible = !eye;
      let [sw, sh] = [1.6, 1];
      if (isEye(camera)) this.lookUp(camera, stage);
      else {
        if (this.dome) this.dome.visible = false;
        // Centred on the frustum, not the camera: the rig slides the window off-centre to clear the HUD.
        skyAt.set((camera.left + camera.right) / 2, (camera.top + camera.bottom) / 2, -150);
        this.sky.position.copy(skyAt.applyQuaternion(camera.quaternion)).add(camera.position);
        this.sky.quaternion.copy(camera.quaternion);
        sw = (camera.right - camera.left) * 1.05;
        sh = (camera.top - camera.bottom) * 1.05;
        this.sky.scale.set(sw, sh, 1);
      }
      const u = this.sky.material.uniforms;
      const day = fixed("#4f9be0");
      const dayH = fixed("#bfe3f7");
      const warmT = fixed("#5a78b8");
      const warmH = fixed("#ffb27a");
      const nightT = fixed("#070b1c");
      const nightH = fixed("#1a2145");
      const grey = fixed("#8c97a6");
      const greyH = fixed("#c3c9d0");
      const top = mixTo(tmpColA, day, warmT, warm * 0.85);
      const hor = mixTo(tmpColB, dayH, warmH, warm * 0.85);
      top.lerp(nightT, clamp01(dark ** 1.3));
      hor.lerp(nightH, clamp01(dark ** 1.3));
      const fest = this.festive;
      if (fest) {
        // Violet-orange or candle and snow-blue, mostly at dusk and in the dark.
        const g = festiveGrade(fest, dark, warm);
        const sk = festiveSky(fest.id);
        const kk = clamp01(g.k * 1.1);
        const dk = dark ** 0.8;
        top.lerp(mixTo(tmpColC, fixed(sk.duskTop), fixed(sk.nightTop), dk), kk);
        hor.lerp(mixTo(tmpColC, fixed(sk.duskHor), fixed(sk.nightHor), dk), kk);
      }
      const gk = clamp01(shown.cloud * 0.6 + storm * 2 + Math.min(0.3, fog * 0.6)) * (1 - dark * 0.7);
      const gScale = 1 - dark * 0.8 - storm;
      top.lerp(tmpColC.copy(grey).multiplyScalar(gScale), clamp01(gk));
      hor.lerp(tmpColC.copy(greyH).multiplyScalar(gScale), clamp01(gk));
      u.top!.value.copy(top);
      u.hor!.value.copy(hor);
      mixTo(
        u.cloudCol!.value,
        fixed("#ffffff"),
        mixTo(tmpColD, fixed("#ffb89a"), fixed("#1b2038"), dark),
        Math.max(warm * 0.6, dark),
      ).multiplyScalar(1 - storm * 2.2);
      u.dark!.value = dark;
      u.time!.value = t;
      u.cloud!.value = shown.cloud;
      u.flash!.value = this.flashBoost;
      u.aspect!.value = sw / sh;
      u.wind!.value = shown.windMs;
      u.moonAge!.value = moonPhase(ms).age;
      u.murk!.value = murk * 0.5;
      // Fog fades the far end of the slab into the horizon. The full look lays its own over the finished picture.
      if ((haze > 0.05 || eye) && !lookOn()) {
        if (!stage.scene.fog) stage.scene.fog = new THREE.Fog(hor.getHex(), 60, 90);
        const f = stage.scene.fog as THREE.Fog;
        f.color.copy(hor);
        // From eye level there is always a little air between you and the far side of town.
        f.near = eye ? lerp(26, 6, haze) : lerp(90, 46, haze);
        f.far = eye ? lerp(150, 34, haze) : lerp(120, 78, haze);
      } else {
        stage.scene.fog = null;
      }
    } else if (this.sky.parent) this.sky.removeFromParent();

    // Weather in the town (the indoor stages stay dry).
    const heading = (shown.windDir * Math.PI) / 180;
    const gust = Math.min(1, shown.windMs / 10);
    windVec.set(-Math.sin(heading) * gust * 2.5, Math.cos(heading) * gust * 1.2);
    this.particles.group.visible = inTown;
    this.particles.update(dt, t, shown, isEye(camera) ? camera.position : this.host.town.target, windVec);

    // Snow settles on up-facing surfaces and melts away; fog banks drift.
    const snowy = shown.kind === "snow" && shown.intensity > 0.05;
    this.snowAmt.value = lerp(this.snowAmt.value, snowy ? 1 : 0, Math.min(1, dt * 0.5));
    // The pond freezes below 0 °C and thaws above it, over half a minute or so.
    ICE.value = clamp01(ICE.value + (iceOver(w) ? 1 : -1) * dt * 0.04);
    const raining = shown.kind === "rain" || shown.kind === "storm" || shown.kind === "drizzle";
    const soak = raining ? clamp01(0.45 + shown.intensity * 0.8) : 0;
    this.wet = clamp01(
      this.wet +
        Math.sign(soak - this.wet) * Math.min(Math.abs(soak - this.wet), dt * (raining ? 0.12 : 0.012)),
    );
    this.snowScan -= dt;
    if (this.snowScan <= 0) {
      this.snowScan = 1.5;
      this.whiten(this.host.town.scene); // pick up props built since the last pass
    }
    for (const m of this.fogBank) {
      const mat = m.material as THREE.MeshBasicMaterial;
      const want = 0.14 * fog + 0.2 * Math.max(0, mist - fog);
      mat.color.copy(fixed(mist > fog ? MIST : "#e4e9ee"));
      mat.opacity = lerp(mat.opacity, want, Math.min(1, dt));
      m.visible = mat.opacity > 0.01 && inTown && !lookOn();
      m.position.x += m.userData.speed * dt * (windVec.x >= 0 ? 1 : -1);
      if (m.position.x > 40) m.position.x = -6;
      if (m.position.x < -6) m.position.x = 40;
    }
  }

  /** The dome behind a first-person picture: the same weather, seen from under it. */
  private lookUp(camera: THREE.PerspectiveCamera, stage: FxStageRef): void {
    if (!this.dome) {
      const shared = this.sky.material.uniforms;
      this.dome = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, depthWrite: false }),
      );
      // The flat sky's own uniforms: whatever sets one sets the other.
      this.dome.material.uniforms = {
        ...shared,
        uRay0: { value: new THREE.Vector3() },
        uRayX: { value: new THREE.Vector3() },
        uRayY: { value: new THREE.Vector3() },
        uSunAt: { value: new THREE.Vector3(0, 1, 0) },
        uSunCol: { value: new THREE.Color() },
        uSea: { value: new THREE.Color() },
      };
      this.dome.frustumCulled = false;
      this.dome.renderOrder = 1000;
    }
    const { dome } = this;
    if (dome.parent !== stage.scene) stage.scene.add(dome);
    dome.visible = true;
    const u = dome.material.uniforms;
    const e = camera.matrixWorld.elements;
    const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const tx = ty * camera.aspect;
    const [x, y, z] = [rainVel.fromArray(e, 0), rainDir.fromArray(e, 4), skyAt.fromArray(e, 8)];
    u.uRay0!.value.copy(z).negate().addScaledVector(x, -tx).addScaledVector(y, -ty);
    u.uRayX!.value.copy(x).multiplyScalar(2 * tx);
    u.uRayY!.value.copy(y).multiplyScalar(2 * ty);
    u.uSunAt!.value.copy(stage.sun.position).sub(stage.sun.target.position).normalize();
    u.uSunCol!.value.copy(stage.sun.color);
    u.uSea!.value.copy(u.top!.value).lerp(u.hor!.value, 0.25).multiplyScalar(0.62);
  }

  private applyLight(dark: number, warm: number, murk: number, ms: number, elevation: number): void {
    const dayHemi = fixed("#fff4e0");
    const warmHemi = fixed("#ffc89a");
    const nightHemi = fixed("#879aff");
    const daySun = fixed("#fff1d6");
    const warmSun = fixed("#ff9a5c");
    const nightSun = fixed("#9fb0ff");
    const wall = worldWall(ms);
    const hours = wall.hour + wall.minute / 60;
    const flash = this.flashBoost;
    const darkPow = clamp01(dark ** 1.4);
    // Morning on the left, evening on the right. The moon has an arc of its own, highest at midnight: on the sun's, the
    // light (and every shadow) jumped across the sky as the day turned over. One hands over to the other at dusk.
    const sunAz = Math.max(-1.3, Math.min(1.3, (hours - 13) / 6));
    const moonAz = (hours >= 12 ? hours - 24 : hours) / 6;
    const az = lerp(sunAz, moonAz, darkPow);
    const elev = clamp01(elevation / 55);
    // Low sun, long shadows: a winter's noon in Denmark throws them as far as a summer's evening.
    const sunY = lerp(4.8, 15, Math.max(elev, dark * 0.6));
    const hemiInt = lerp(1.6, 0.55, dark) * (1 - murk * 0.25) * (1 - warm * 0.08) + flash * 2.4;
    const sunInt = Math.max(0.15, lerp(lerp(2.4, 1.8, warm), 0.35, dark) * (1 - murk * 1.1));
    mixTo(tmpHemi, dayHemi, warmHemi, warm * 0.8).lerp(nightHemi, darkPow);
    mixTo(tmpSun, daySun, warmSun, warm * 0.8).lerp(nightSun, darkPow);
    const fest = this.festive;
    if (fest) {
      const g = festiveGrade(fest, dark, warm);
      const fk = Math.min(1, g.k * 1.5);
      const fc = srgb(g.rgb as [number, number, number]);
      tmpHemi.lerp(fc, fk);
      tmpSun.lerp(fc, fk);
    }
    tmpHemi.lerp(murkGrey, murk * 0.5);
    tmpSun.lerp(murkGrey, murk * 0.5);
    mixTo(tmpBg, fixed("#1b1f2a"), fixed("#0f111a"), dark);
    for (const s of this.host.stages) {
      s.hemi.color.copy(tmpHemi);
      s.sun.color.copy(tmpSun);
      s.hemi.intensity = hemiInt;
      s.sun.intensity = sunInt;
      s.sun.position.set(s.target.x + az * 14 - 3, sunY, s.target.z + 10);
      s.sun.target.position.copy(s.target);
      (s.scene.background as THREE.Color | null)?.copy(tmpBg);
    }
  }

  /** Lamps shine in proportion to how dim it is: smoothly, not on and off. */
  private applyPointLights(glow: number, t: number): void {
    const dim = this.dim;
    const unchanged =
      Math.abs(glow - this.lampsApplied.glow) < 0.004 &&
      Math.abs(dim - this.lampsApplied.dim) < 0.004 &&
      t - this.lightsAt < 1.5;
    if (unchanged) return;

    this.lampsApplied.glow = glow;
    this.lampsApplied.dim = dim;
    setStreetLampDim(dim);
    // The lamp list is searched again every 1.5 s, not every frame: a room may have been built since.
    const refresh = t - this.lightsAt > 1.5;
    if (refresh) this.lightsAt = t;
    for (const s of this.host.stages) {
      let list = this.pointLights.get(s.name);
      if (!list || refresh) {
        const found: THREE.PointLight[] = [];
        s.scene.traverse((o) => {
          if (o instanceof THREE.PointLight && typeof o.userData.night === "number") found.push(o);
        });
        list = found;
        this.pointLights.set(s.name, list);
      }
      for (const p of list) {
        p.intensity = p.userData.night * glow * (p.userData.street ? dim : 1);
        p.visible = p.intensity > 0;
      }
    }
  }

  /**
   * Patches what was built since the last pass (a room's batches, just made by `Pipeline.prepare`) now, before
   * its shaders are compiled ahead. Left to the next pass, every batch would compile again 1.5 s after being shown.
   */
  rescan(): void {
    this.whiten(this.host.town.scene);
  }

  /** Teach every toon material in `root` to take snow (`snow3d.ts`), as deep as `snowAmt`. */
  private whiten(root: THREE.Object3D): void {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!(mat instanceof THREE.MeshToonMaterial) || mat.userData.snowy) continue;
        mat.userData.snowy = true;
        snowOn(mat, this.snowAmt);
      }
    });
  }
}
