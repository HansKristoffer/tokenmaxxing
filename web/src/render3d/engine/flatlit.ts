/**
 * Lighting for things made of thousands of slips: leaves, grass, flowers. It is the same light every other surface
 * gets (`shade.ts`: sun and its shadows, the sky's share, bounce, lamps, clouds), but worked out once a slip, in the
 * vertex shader. A leaf is a few pixels: one tone for all of it looks painted, and costs next to nothing to fill.
 */
import * as THREE from "three";
import { SEE } from "./seethrough.ts";
import { FIELD_GLSL, SHADE } from "./shade.ts";

const blanks = new WeakMap<THREE.WebGLRenderer, THREE.WebGLRenderTarget>();
/**
 * A stand-in while a shadow map is not there yet: a shadow sampler with nothing behind it is an error, not a black
 * texel. Made as three makes its own (the depth of a render target), which every driver knows.
 */
function blank(r: THREE.WebGLRenderer): THREE.Texture {
  let t = blanks.get(r);
  if (!t) {
    t = new THREE.WebGLRenderTarget(4, 4);
    const d = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    t.depthTexture = d;
    const before = r.getRenderTarget();
    r.setRenderTarget(t);
    r.clear();
    r.setRenderTarget(before);
    blanks.set(r, t);
  }
  return t.depthTexture!;
}
export function dropBlank(r: THREE.WebGLRenderer): void {
  blanks.get(r)?.dispose();
  blanks.delete(r);
}

/** Set by the pipeline each frame; shared by every flat-lit material. */
export const FLAT = {
  uSunMap: { value: null as THREE.Texture | null },
  uSunTo: { value: new THREE.Matrix4() },
  uLiveMap: { value: null as THREE.Texture | null },
  uLiveTo: { value: new THREE.Matrix4() },
  /** Whether each map is there (x still, y live). */
  uSunOn: { value: new THREE.Vector2() },
  /** Irradiance: the sun square on, the open sky, the ground where no bounce is baked. */
  uSunE: { value: new THREE.Color() },
  uSkyE: { value: new THREE.Color() },
  uGroundE: { value: new THREE.Color() },
  uSnowE: { value: 0 },
  /** The size of the picture being drawn, in its pixels: `uSee` is in them. */
  uPicture: { value: new THREE.Vector2(1, 1) },
  uSee: SEE,
};

export function bindSun(
  r: THREE.WebGLRenderer,
  still: THREE.DirectionalLight | undefined,
  live: THREE.DirectionalLight | undefined,
): void {
  const depthOf = (l: THREE.DirectionalLight | undefined) =>
    l?.castShadow ? (l.shadow.map?.depthTexture ?? null) : null;
  const [a, b] = [depthOf(still), depthOf(live)];
  FLAT.uSunMap.value = a ?? blank(r);
  FLAT.uLiveMap.value = b ?? FLAT.uSunMap.value;
  if (a) FLAT.uSunTo.value.copy(still!.shadow.matrix);
  if (b) FLAT.uLiveTo.value.copy(live!.shadow.matrix);
  FLAT.uSunOn.value.set(a ? 1 : 0, b ? 1 : 0);
}

/** `litAt(p, n, wrap, thin)`: the light on a slip at `p` facing `n`, over pi: times its paint is its colour. */
export const FLAT_VERTEX = /* glsl */ `
precision highp sampler3D;
precision highp sampler2DShadow;
uniform sampler2DShadow uSunMap;
uniform sampler2DShadow uLiveMap;
uniform mat4 uSunTo;
uniform mat4 uLiveTo;
uniform vec2 uSunOn;
uniform vec3 uSunE;
uniform vec3 uSkyE;
uniform vec3 uGroundE;
uniform float uSnowE;
uniform sampler2D uNoise;
uniform vec4 uCloudAt;
uniform float uTime;
uniform vec3 uWind;
${FIELD_GLSL}
float inShade(sampler2DShadow map, mat4 to, vec3 p, float soft) {
  vec4 s = to * vec4(p, 1.0);
  if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  float z = s.z - 0.0009;
  vec2 t = soft / vec2(textureSize(map, 0));
  return (texture(map, vec3(s.xy + vec2(t.x, t.y * 0.4), z)) + texture(map, vec3(s.xy + vec2(-t.x * 0.4, t.y), z))
    + texture(map, vec3(s.xy + vec2(-t.x, -t.y * 0.4), z)) + texture(map, vec3(s.xy + vec2(t.x * 0.4, -t.y), z))) * 0.25;
}
float cloudOver(vec3 p) {
  vec2 at = (p.xz - uSunW.xz * (p.y / max(uSunW.y, 0.2))) * uCloudAt.z + uCloudAt.xy;
  return 1.0 - uShadeK.z * smoothstep(1.0 - uCloudAt.w, 1.12 - uCloudAt.w, textureLod(uNoise, at, 0.0).r);
}
vec3 litAt(vec3 p, vec3 n, float wrap, float thin) {
  float seen = uSunOn.x > 0.5 ? inShade(uSunMap, uSunTo, p, 1.6) : 1.0;
  // One look is enough for the shadow of someone walking by: no two slips agree on where its edge is anyway.
  if (uSunOn.y > 0.5 && seen > 0.0) {
    vec4 s = uLiveTo * vec4(p, 1.0);
    if (all(lessThan(abs(s.xyz - 0.5), vec3(0.5)))) seen *= texture(uLiveMap, vec3(s.xy, s.z - 0.0009));
  }
  float d = dot(n, uSunW);
  float facing = clamp((d + wrap) / (1.0 + wrap), 0.0, 1.0);
  vec3 sun = uSunE * vec3(pow(seen, 0.72), seen, pow(seen, 1.18)) * cloudOver(p);
  // Light that comes through from behind, gone yellow-green.
  vec3 through = sun * thin * clamp(0.25 - d * 0.75, 0.0, 1.0) * vec3(0.95, 1.1, 0.42);
  vec3 uvw = fieldUvw(p + n * uFieldStep);
  float open = skyShare(uvw, n);
  vec3 up = mix(uGroundE, bounceAt(p.xz, 3.0) * 3.14159, uShadeK.x);
  return (sun * facing + through + uSkyE * open * (1.0 + 0.30 * dot(n, uSunW)) + up * (1.0 - open) + (uShadeK.y > 0.0 ? lampLight(uvw, n) * uShadeK.y : vec3(0.0))) / 3.14159;
}
uniform vec4 uSee;
uniform vec2 uPicture;
// What is left of a slip whose middle is at p (in the camera's space) as the player's cutaway opens: they shrink
// away from the hole rather than being cut by it.
float clearOf(vec4 p) {
  if (uSee.w <= 0.0 || -p.z > uSee.z - 0.5) return 1.0;
  vec4 at = projectionMatrix * p;
  return smoothstep(uSee.w * 0.62, uSee.w * 1.12, distance((at.xy / at.w * 0.5 + 0.5) * uPicture, uSee.xy));
}
vec3 windAt(vec3 p) {
  // Gusts cross the island; everything leans with them and trembles on its own beat.
  float gust = textureLod(uNoise, p.xz * 0.016 - uWind.xy * uTime * 0.022, 0.0).r;
  float beat = sin(uTime * 2.1 + p.x * 1.7 + p.z * 1.3) * 0.5 + sin(uTime * 3.3 + p.x * 0.9 - p.z * 2.1) * 0.25;
  float push = uWind.z * (gust * 1.25 - 0.18 + beat * 0.22);
  return vec3(uWind.x * push, 0.0, uWind.y * push);
}`;

/** The player's cutaway for what is not slips (a crown's dark heart, a trunk): a hole with a ragged edge. */
export const FLAT_FRAGMENT = /* glsl */ `
uniform vec4 uSee;
varying float vCutZ;
void cutaway() {
  if (uSee.w <= 0.0 || vCutZ > uSee.z - 0.5) return;
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (distance(gl_FragCoord.xy, uSee.xy) < uSee.w * (0.80 + 0.28 * grain)) discard;
}`;

/** A material for slips: `vertex` places and paints them, `fragment` may shade across one. */
export function flatMaterial(opts: {
  vertexShader: string;
  fragmentShader: string;
  uniforms?: Record<string, THREE.IUniform>;
  side?: THREE.Side;
}): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    vertexShader: opts.vertexShader,
    fragmentShader: opts.fragmentShader,
    side: opts.side ?? THREE.DoubleSide,
  });
  // Assigned after: the constructor would clone them, and these are shared by reference.
  m.uniforms = { ...SHADE, ...FLAT, ...(opts.uniforms ?? {}) };
  m.userData.dynamic = true;
  return m;
}
