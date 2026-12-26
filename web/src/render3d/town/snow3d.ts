/**
 * The snow lying in the 3D town (2D: `game/snow.ts`): a shader patch that lays it on every face that looks up. It
 * colours the surface before the lighting, so shadows, dusk and lamps fall on it like on anything else. It lies in
 * drifts on a grid of eight texels to the tile: thick on lawns, trees and roofs, thin and trodden on paths and
 * paving, whose stones show through.
 */

import * as THREE from "three";
import { addPatch } from "../kit/patches.ts";

/** Snow in the light, in a drift's hollow, and the odd bright grain. */
const SNOW = { value: new THREE.Color() };
const HOLLOW = { value: new THREE.Color() };
const GLINT = { value: new THREE.Color() };
/** How much the snow on the ground is brightened: the classic (pixel) style lights flat ground dimly. */
const LIFT = { value: 1 };

/** The snow's paint for a look: the classic one's toon bands are bright, the full one's light needs it nearly white. */
export function liftSnow(classic: boolean): void {
  SNOW.value.set(classic ? "#c2d1e4" : "#eef2f7");
  HOLLOW.value.set(classic ? "#9db1cd" : "#c9d5e6");
  GLINT.value.set(classic ? "#e4edf8" : "#ffffff");
  LIFT.value = classic ? 1.7 : 1;
}
liftSnow(false);

/** On the corners of what has a roof over it, 1: no snow lies there. Left out, it is out in the open. */
export const ROOFED = "roofed";

const VERTEX_HEAD = /* glsl */ `
attribute float roofed;
varying float vSnowUp;
varying vec3 vSnowAt;`;

const VERTEX_AT = /* glsl */ `
  vec4 snowAt = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  snowAt = batchingMatrix * snowAt;
#endif
#ifdef USE_INSTANCING
  snowAt = instanceMatrix * snowAt;
#endif
  vSnowAt = (modelMatrix * snowAt).xyz;`;

const FRAGMENT_HEAD = /* glsl */ `
varying float vSnowUp;
varying vec3 vSnowAt;
uniform float uSnow;
uniform vec3 uSnowLit;
uniform vec3 uSnowHollow;
uniform vec3 uSnowGlint;
uniform float uSnowLift;
float snowHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float snowNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), f.x),
    mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0, 1.0)), f.x),
    f.y);
}`;

const FRAGMENT_LAY = /* glsl */ `
  if (uSnow > 0.001 && vSnowUp > 0.5) {
    vec2 cell = floor(vSnowAt.xz * 8.0);
    float drift = snowNoise(cell / 14.0) * 0.7 + snowNoise(cell / 4.0) * 0.3;
    float grain = snowHash(cell);
    float grass = smoothstep(0.0, 0.06, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
    // At ground level what isn't green is a path, paving or water: snow lies thin there.
    float aloft = smoothstep(0.03, 0.12, vSnowAt.y);
    float cover = mix(mix(0.3, 0.88, grass), 0.86, aloft) + (drift - 0.5) * 0.3 + (grain - 0.5) * 0.1;
#ifdef LOOK
    // The full tiers lay it thick: no tile or plank shows through on a roof.
    cover = max(cover, aloft * 1.05);
#endif
    vec3 snow = mix(uSnowHollow, uSnowLit, smoothstep(0.28, 0.72, drift));
    snow *= 0.96 + 0.08 * grain;
    if (grain > 0.985) snow = uSnowGlint;
    snow *= mix(uSnowLift, 1.0, aloft);
    diffuseColor.rgb = mix(diffuseColor.rgb, snow, clamp(cover, 0.0, 1.0) * smoothstep(0.5, 0.8, vSnowUp) * uSnow);
  }`;

/** Lays snow on `mat`, as deep as `amount` says (0..1). */
export function snowOn(mat: THREE.MeshToonMaterial, amount: { value: number }): void {
  addPatch(mat, "snowy", (sh) => {
    Object.assign(sh.uniforms, {
      uSnow: amount,
      uSnowLit: SNOW,
      uSnowHollow: HOLLOW,
      uSnowGlint: GLINT,
      uSnowLift: LIFT,
    });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>${VERTEX_HEAD}`)
      .replace(
        "#include <beginnormal_vertex>",
        "#include <beginnormal_vertex>\n  vSnowUp = normalize(mat3(modelMatrix) * objectNormal).y * (1.0 - roofed);",
      )
      .replace("#include <project_vertex>", `#include <project_vertex>${VERTEX_AT}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>${FRAGMENT_HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>${FRAGMENT_LAY}`)
      // And smooth: what is under it has no relief left (`CLAD_NORMAL` in `engine/shade.ts`).
      .replace(
        "float clearOfSnow = 1.0;",
        "float clearOfSnow = 1.0 - 0.9 * uSnow * smoothstep(0.5, 0.8, vSnowUp);",
      );
  });
}
