/**
 * How High and Ultra light a surface. Every toon material in the game shares it: the patch sits on the material's
 * prototype, so an asset never has to ask for it. What it adds to three's toon shading:
 *
 *  - the sky's light by how much of the sky a point can see, and from where (`lightfield.ts` bakes it per room);
 *  - one bounce of coloured light off the floor (a top-down picture of the lit room, blurred);
 *  - every lamp and lit window in the room from one small volume, so no material loops over point lights;
 *  - clouds' shade drifting over the ground, and a warm edge to the sun's shadows;
 *  - what a colour is made of: wood grain, brick, plaster (`kit/cladding.ts`), or a faint blocky dapple on plain paint.
 *
 * Medium draws the classic bands: `setLook(false)` leaves three's own code in place.
 */
import * as THREE from "three";
import { addPatch, patchKey, type Shader } from "../kit/patches.ts";
import { noiseTexture } from "./noise.ts";
import { SURFACE_SPAN, SURFACES } from "./surfaces.ts";

/** One texel of open sky: what a room without a light field (an icon, a preview) reads. */
function solid(r: number, g: number, b: number, a: number): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(new Float32Array([r, g, b, a]), 1, 1, 1);
  t.type = THREE.FloatType;
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  t.userData.shared = true;
  return t;
}
// Open sky seen from anywhere: fully visible, its mean direction halfway up (see `lightfield.ts`).
export const OPEN_SKY = solid(0, 0.5, 0, 1);
export const NO_LAMPS = solid(0, 0, 0, 0);
export const NO_BOUNCE = (() => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  t.userData.shared = true;
  return t;
})();

/** The uniforms all lit materials share: one object each, so setting a value here sets it everywhere. */
export const SHADE = {
  uVis: { value: OPEN_SKY as THREE.Texture },
  uLampA: { value: NO_LAMPS as THREE.Texture },
  uLampB: { value: NO_LAMPS as THREE.Texture },
  uBounce: { value: NO_BOUNCE as THREE.Texture },
  uNoise: { value: null as THREE.Texture | null },
  uFieldMin: { value: new THREE.Vector3() },
  /** One over the field's size (x, z, then height: the volume's layers are heights). */
  uFieldInv: { value: new THREE.Vector3(1, 1, 1) },
  /** How far along its normal a surface looks up its light, so it never reads the inside of itself. */
  uFieldStep: { value: 0.2 },
  /** Bounce (0 while the bounce picture itself is drawn), lamps, cloud shade, dapple: how strong each is. */
  uShadeK: { value: new THREE.Vector4(0, 1, 0, 0) },
  /** The clouds' drift (x, z), their size, and how much of the sky they cover. */
  uCloudAt: { value: new THREE.Vector4(0, 0, 0.02, 0) },
  uSunW: { value: new THREE.Vector3(0, 1, 0) },
  uRelief: { value: 0.03 },
  /** What the soft light on people and pets is times (`alive`): more after dark, or a crowd is a row of shadows. */
  uAlive: { value: new THREE.Vector3(1.46, 1.2, 1) },
  /** The light on something hanging in the air: steam, breath. */
  uAir: { value: new THREE.Vector3(1, 1, 1) },
  /** How much brighter than its paint something that shines is: 1 outdoors by day. */
  uHot: { value: 1 },
  /** Seconds, and the wind: its direction on the floor and its strength. */
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(1, 0, 0.3) },
};

let look = false;
/** Whether lit materials are compiled with the full shading. Materials compiled before a change must be recompiled. */
export const lookOn = (): boolean => look;
/** Switches the shading; returns true when that changed (the caller then recompiles its scene's materials). */
export function setLook(on: boolean): boolean {
  if (on === look) return false;
  look = on;
  if (on) SHADE.uNoise.value ??= noiseTexture();
  return true;
}

/** How deep the materials' relief is, in world units from the lowest to the highest point. */
const RELIEF = 0.03;
/** Pixels to a unit under which it is finer than anyone can see, and left out. */
const RELIEF_FROM = 26;
export function reliefFor(px: number): void {
  SHADE.uRelief.value = RELIEF * Math.min(1, Math.max(0, (px - RELIEF_FROM) / RELIEF_FROM));
}

/** World position, for materials of this look and any patch that asks for it: the last thing a vertex works out. */
const VERTEX_PARS = /* glsl */ `
#define LOOK
attribute vec3 surf;
varying vec3 vSurf;
varying vec3 vAt;
varying vec3 vOwn;`;
const VERTEX_AT = /* glsl */ `
  {
    vec4 lookAt4 = vec4(transformed, 1.0);
#ifdef USE_BATCHING
    lookAt4 = batchingMatrix * lookAt4;
#endif
#ifdef USE_INSTANCING
    lookAt4 = instanceMatrix * lookAt4;
#endif
    vAt = (modelMatrix * lookAt4).xyz;
    vOwn = transformed;
    vSurf = surf;
  }`;

export const FIELD_GLSL = /* glsl */ `
uniform sampler3D uVis;
uniform sampler3D uLampA;
uniform sampler3D uLampB;
uniform sampler2D uBounce;
uniform vec3 uFieldMin;
uniform vec3 uFieldInv;
uniform float uFieldStep;
uniform vec4 uShadeK;
uniform vec3 uSunW;

vec3 fieldUvw(vec3 p) { return (p - uFieldMin).xzy * uFieldInv; }
// The share of the sky's light a surface facing n gets at p: 1 for an open field's floor, a half for its walls.
// Some always finds its way in: light that has bounced more than the once that is baked.
float skyShare(vec3 uvw, vec3 n) {
  vec4 v = texture(uVis, uvw);
  return 0.24 + 0.76 * clamp(v.w * 0.5 + dot(v.xyz, n), 0.0, 1.0);
}
// What the lamps and lit windows round p give a surface facing n.
vec3 lampLight(vec3 uvw, vec3 n) {
  vec4 d = texture(uLampB, uvw);
  vec3 toward = d.xyz / max(d.w, 1e-4);
  float one = min(length(toward), 1.0);
  // One lamp near: light from its side. Many round about: light from everywhere.
  float facing = max(0.0, dot(n, toward) * 0.8 + one * 0.2);
  return texture(uLampA, uvw).rgb * (facing + (1.0 - one) * 0.45);
}
vec3 bounceAt(vec2 xz, float blur) {
  vec2 uv = vec2((xz.x - uFieldMin.x) * uFieldInv.x, 1.0 - (xz.y - uFieldMin.z) * uFieldInv.y);
  return textureLod(uBounce, uv, blur).rgb;
}
// 'flatN' is the surface without its relief. Lamps shine close by and from below as often as above: on the lip of every
// board their light drew a bright line, so they see less of the relief than the sky does.
// 'lift' is for the living: how much more of the sky's light they get. Of a lamp's they take a little of that only, or
// whoever stood under one burnt out.
vec3 lookAmbient(vec3 p, vec3 n, vec3 flatN, vec3 sky, vec3 ground, vec3 lift) {
  vec3 uvw = fieldUvw(p + n * uFieldStep);
  float open = skyShare(uvw, n);
  vec3 floorLight = bounceAt(p.xz + n.xz * 0.8, 3.0) * 3.14159;
  // Shade is not flat either: the sky is brighter on the sun's side, so a wall out of the sun still shows its boards.
  float side = 1.0 + 0.30 * dot(n, uSunW);
  vec3 light = (sky * open * side + mix(ground, floorLight, uShadeK.x) * (1.0 - open)) * lift;
  // By day no lamp is lit: a branch on a uniform, so the two looks into their volumes are not made at all.
  if (uShadeK.y > 0.0) light += lampLight(uvw, normalize(mix(flatN, n, 0.3))) * uShadeK.y * mix(vec3(1.0), lift, 0.3);
  return light;
}`;

const FRAGMENT_PARS = /* glsl */ `
#define LOOK
varying vec3 vAt;
varying vec3 vOwn;
varying vec3 vSurf;
uniform mediump sampler2DArray uSurfaces;
uniform sampler2D uNoise;
uniform vec4 uCloudAt;
uniform float uRelief;
${FIELD_GLSL}
// The sun through the clouds: 1 in the clear, less under one.
float cloudShade(vec3 p) {
  if (uShadeK.z <= 0.0) return 1.0;
  vec2 at = (p.xz - uSunW.xz * (p.y / max(uSunW.y, 0.2))) * uCloudAt.z + uCloudAt.xy;
  // Its first level always: asked inside a branch, where a pixel's neighbours may not answer.
  float c = textureLod(uNoise, at, 0.0).r;
  return 1.0 - uShadeK.z * smoothstep(1.0 - uCloudAt.w, 1.12 - uCloudAt.w, c);
}
// A shadow's edge is warm: red light carries furthest into it.
vec3 sunEdge(float seen) { return vec3(pow(seen, 0.72), seen, pow(seen, 1.18)); }
float dappleHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1130, 0.1370));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}`;

const AMBIENT = /* glsl */ `#include <lights_fragment_begin>
  vec3 lookN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 lookFlatN = normalize((vec4(nonPerturbedNormal, 0.0) * viewMatrix).xyz);
  vec3 lookLift = vec3(1.0);
#if NUM_HEMI_LIGHTS > 0
  irradiance = lookAmbient(vAt, lookN, lookFlatN, hemisphereLights[0].skyColor, hemisphereLights[0].groundColor, lookLift) + ambientLightColor;
#else
  irradiance = lookAmbient(vAt, lookN, lookFlatN, ambientLightColor, ambientLightColor * 0.6, lookLift);
#endif`;

/**
 * What a plain colour is made of (`kit/cladding.ts`): its grain over the paint, and its relief. Paint on nothing in
 * particular gets two sizes of blocky dapple. Painted pictures have their own marks. The paint itself (and the snow
 * that lies on it, `snow3d.ts`) goes on after.
 */
const CLAD = /* glsl */ `
#ifndef USE_MAP
  vec2 cladAt = vSurf.xy / ${SURFACE_SPAN.toFixed(1)};
  vec2 cladDx = dFdx(cladAt);
  vec2 cladDy = dFdy(cladAt);
  float cladLayer = floor(vSurf.z - 0.5);
  float cladH = 0.5;
  if (vSurf.z > 80.0) {
    // A window: dark inside, a pale sky lying across it in slanting bands.
    float slant = fract(vSurf.x * 1.15 + vSurf.y * 1.5);
    float band = smoothstep(0.30, 0.34, slant) * smoothstep(0.62, 0.58, slant) + 0.6 * smoothstep(0.70, 0.73, slant) * smoothstep(0.80, 0.77, slant);
    float drift = textureLod(uNoise, vAt.xz * 0.05 + vAt.y * 0.11 + uCloudAt.xy * 3.0, 0.0).r;
    diffuseColor.rgb = mix(vec3(0.20, 0.27, 0.34), vec3(1.5, 1.12, 1.0), 0.28 + 0.22 * drift + 0.32 * band);
  } else if (vSurf.z > 0.5) {
    vec4 cladS = textureGrad(uSurfaces, vec3(cladAt, cladLayer), cladDx, cladDy);
    diffuseColor.rgb *= cladS.rgb * cladS.rgb * 2.0;
    cladH = cladS.a;
  } else if (vSurf.z < -0.5 && uShadeK.w > 0.0) {
    vec3 dp = vOwn + 0.013;
    float fine = dappleHash(floor(dp * 9.0));
    float broad = dappleHash(floor(dp * 3.0) + 17.0);
    diffuseColor.rgb *= 1.0 + uShadeK.w * ((fine - 0.5) * 0.7 + (broad - 0.5) * 0.6);
  }
#endif
#include <color_fragment>`;
/** The relief: a surface leans where its height changes from one pixel to the next. */
const CLAD_NORMAL = /* glsl */ `#include <normal_fragment_maps>
#ifndef USE_MAP
  vec3 cladPx = dFdx(-vViewPosition);
  vec3 cladPy = dFdy(-vViewPosition);
  float clearOfSnow = 1.0;
  if (vSurf.z > 0.5 && vSurf.z < 80.0 && uRelief > 0.0) {
    float hx = textureGrad(uSurfaces, vec3(cladAt + cladDx, cladLayer), cladDx, cladDy).a - cladH;
    float hy = textureGrad(uSurfaces, vec3(cladAt + cladDy, cladLayer), cladDx, cladDy).a - cladH;
    vec3 r1 = cross(cladPy, normal);
    vec3 r2 = cross(normal, cladPx);
    float det = dot(cladPx, r1);
    vec3 lean = sign(det) * (hx * r1 + hy * r2) * CLAD_DEPTH * clearOfSnow;
    normal = normalize(abs(det) * normal - lean);
  }
#endif`;

function shadeToon(sh: Shader): void {
  Object.assign(sh.uniforms, SHADE, { uSurfaces: SURFACES });
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", `#include <common>${VERTEX_PARS}`)
    .replace("#include <fog_vertex>", `#include <fog_vertex>${VERTEX_AT}`);
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", `#include <common>${FRAGMENT_PARS}`)
    .replace("#include <color_fragment>", CLAD)
    .replace("#include <normal_fragment_maps>", CLAD_NORMAL.replace("CLAD_DEPTH", "uRelief"))
    .replace("#include <lights_fragment_begin>", AMBIENT);
}

/**
 * For people and pets: the sky's light reaches them warmer and a little stronger than it does the scenery. A blue
 * shade turned skin grey, and in a town this busy whoever is alive should be what the eye finds first.
 */
export function alive<M extends THREE.MeshToonMaterial>(mat: M): M {
  addPatch(mat, "alive", (sh) => {
    if (!look) return;
    sh.uniforms.uAlive = SHADE.uAlive;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uAlive;")
      .replace("vec3 lookLift = vec3(1.0);", "vec3 lookLift = uAlive;");
  });
  return mat;
}

/** The full look's own diffuse in place of three's lookup in the band texture: a hair of wrap, no texture read. */
{
  const chunk = THREE.ShaderChunk.lights_toon_pars_fragment;
  const key =
    "vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;";
  if (chunk.includes(key))
    THREE.ShaderChunk.lights_toon_pars_fragment = chunk.replace(
      key,
      `#ifdef LOOK
	vec3 irradiance = saturate( dot( geometryNormal, directLight.direction ) * 0.95 + 0.05 ) * directLight.color;
#else
	${key}
#endif`,
    );
}

// On the prototype: every toon material, however it was made. A material's own patches (`addPatch`) run after it.
THREE.MeshToonMaterial.prototype.onBeforeCompile = function (this: THREE.MeshToonMaterial, sh) {
  if (look) shadeToon(sh);
};
THREE.MeshToonMaterial.prototype.customProgramCacheKey = function (this: THREE.MeshToonMaterial) {
  return patchKey(this);
};

/**
 * Steam and breath (`userData.soft` on a see-through ball's material): thick in the middle, nothing at the rim, and as
 * bright as the air it hangs in. A plain white ball looked like one, most of all at night.
 */
function soften(sh: Shader): void {
  for (const k of ["uAir", "uLampA", "uFieldMin", "uFieldInv"] as const) sh.uniforms[k] = SHADE[k];
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vSoftN;\nvarying vec3 vSoftAt;")
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
  vec3 softN = normal;
  vec4 softAt = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  softN = mat3(instanceMatrix) * softN;
  softAt = instanceMatrix * softAt;
#endif
  vSoftN = normalMatrix * softN;
  vSoftAt = (modelMatrix * softAt).xyz;`,
    );
  sh.fragmentShader = sh.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
varying vec3 vSoftN;
varying vec3 vSoftAt;
uniform vec3 uAir;
uniform sampler3D uLampA;
uniform vec3 uFieldMin;
uniform vec3 uFieldInv;`,
    )
    .replace(
      "#include <opaque_fragment>",
      `float softBody = smoothstep(0.05, 0.95, normalize(vSoftN).z);
  diffuseColor.a *= softBody * softBody;
  outgoingLight *= uAir + textureLod(uLampA, (vSoftAt - uFieldMin).xzy * uFieldInv, 0.0).rgb * 0.4;
  #include <opaque_fragment>`,
    );
}

/** What shines by itself (`glow` in `kit/kit.ts`): over-bright, and paler the hotter it is, like a neon tube's core. */
THREE.MeshBasicMaterial.prototype.onBeforeCompile = function (this: THREE.MeshBasicMaterial, sh) {
  if (look && this.userData.soft) soften(sh);
  const heat = this.userData.hot as number | undefined;
  if (!look || !heat) return;
  sh.uniforms.uHot = SHADE.uHot;
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float uHot;")
    .replace(
      "#include <opaque_fragment>",
      `outgoingLight = mix(outgoingLight, vec3(max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))), ${(0.12 * heat).toFixed(3)} * step(1.001, uHot)) * (1.0 + (uHot - 1.0) * ${heat.toFixed(3)});
  #include <opaque_fragment>`,
    );
};
THREE.MeshBasicMaterial.prototype.customProgramCacheKey = function (this: THREE.MeshBasicMaterial) {
  return `${patchKey(this)}|${look ? `${this.userData.hot ?? 0}${this.userData.soft ? "soft" : ""}` : 0}`;
};

/** Tells `patches.ts` which look a program is compiled for: part of every patched material's key. */
patchKey.look = () => (look ? "look" : "");
