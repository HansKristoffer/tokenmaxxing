/**
 * What High and Ultra do to a frame once the scene is drawn: contact shade from the depth buffer, bloom, and one
 * composite that lays the water, blends both in, adds haze and grades the colour.
 *
 * Water is not drawn as a surface. The camera is orthographic and the water is flat, so the composite works out where
 * each pixel's line of sight meets it: whatever lies lower than the water in the depth buffer is seen through it. A
 * reflection then runs straight up the screen, so a short march finds it. Ponds and the sea cost their own pixels and
 * no second pass over the scene.
 *
 * In first person (`Post(true)`, the shaders' `PERSPECTIVE`) every pixel has a line of sight of its own: depth is made
 * linear again, a pixel's size on the ground follows its distance, the sea runs out to the horizon, and a reflection
 * is marched through the world.
 */
import * as THREE from "three";
import type { LightField } from "./lightfield.ts";
import { NOISE_SIZE, noiseTexture } from "./noise.ts";
import { SEE } from "./seethrough.ts";
import { NO_LAMPS } from "./shade.ts";
import { WAVE_SIZE, WAVE_TILE, Waves } from "./waves.ts";

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Depth reads shared by the AO pass, its blur and the composite. */
const DEPTH = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float span;
varying vec2 vUv;

// By its level: a plain read inside a loop makes some drivers unroll it all.
#ifdef PERSPECTIVE
uniform vec2 uNearFar;
/** Pixels to a world unit, one unit away. */
uniform float uFocal;
float depthAt(vec2 uv) {
  float z = textureLod(tDepth, uv, 0.0).x;
  return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x));
}
float pxAt(float d) { return uFocal / max(d, 0.05); }
#else
float depthAt(vec2 uv) { return textureLod(tDepth, uv, 0.0).x * span; }
#endif
// The full-size pixel this (smaller) pixel stands for: its centre sits on a corner, where a depth read is a coin toss.
vec2 snap(vec2 uv) { return (floor(uv / texel) + 0.5) * texel; }
// Depth change per full-size pixel along this pixel's surface, from the smaller one-sided step (so not across an edge).
vec2 slope(vec2 uv, float d) {
  float dl = depthAt(uv - vec2(texel.x, 0.0));
  float dr = depthAt(uv + vec2(texel.x, 0.0));
  float du = depthAt(uv + vec2(0.0, texel.y));
  float dd = depthAt(uv - vec2(0.0, texel.y));
  float sx = abs(dr - d) < abs(d - dl) ? dr - d : d - dl;
  float sy = abs(du - d) < abs(d - dd) ? du - d : d - dd;
  return clamp(vec2(sx, sy), -2.0, 2.0);
}`;

/** A fixed sampling kernel avoids screen-anchored noise crawling over surfaces as the camera moves. */
const AO_FRAGMENT = /* glsl */ `
${DEPTH}
uniform float pxPerUnit;
#ifndef PERSPECTIVE
float pxAt(float d) { return pxPerUnit; }
#endif
uniform int aoSamples;
uniform float aoRadius;
uniform float aoStrength;

void main() {
  vec2 uv = snap(vUv);
  float d = depthAt(uv);
  if (d > span * 0.999) { gl_FragColor = vec4(1.0); return; }
  float px = pxAt(d);
#ifdef PERSPECTIVE
  // What is held in the hand is too near, and what is far too small, for any of this to show.
  if (d < 0.2 || aoRadius * px < 2.5) { gl_FragColor = vec4(1.0); return; }
#endif
  vec2 s = slope(uv, d);
  vec3 normal = normalize(vec3(s * px, 1.0));
  // Capped in pixels: zoomed in, a unit is over a hundred of them, and the few taps a pixel takes leave clouds.
  float R = min(aoRadius * px, 56.0);
  float occ = 0.0;
  for (int i = 0; i < 24; i++) {
    if (i >= aoSamples) break;
    float f = (float(i) + 0.5) / float(aoSamples);
    float a = (float(i) + 0.5) * 2.399963;
    // Rounded to the pixel the depth read lands in: a steep plane's half-pixel error would read as occlusion.
    vec2 o = floor(vec2(cos(a), sin(a)) * R * mix(f, sqrt(f), 0.4) + 0.5);
    float ds = depthAt(uv + o * texel);
    // Measure proximity in view space: raised furniture must not leave an AO copy on distant floor pixels.
    vec3 delta = vec3(o / px, d - ds);
    float distance = max(length(delta), 0.0001);
    float facing = max(dot(normal, delta) / distance - 0.1, 0.0);
    float nearby = 1.0 - smoothstep(aoRadius * 0.15, aoRadius, distance);
    occ += facing * nearby;
  }
  occ /= float(aoSamples);
  gl_FragColor = vec4(1.0 - clamp(occ * aoStrength, 0.0, 0.85));
}`;

/** Separable bilateral filtering smooths contact shading along surfaces without crossing silhouettes. */
const AO_BLUR = /* glsl */ `
${DEPTH}
uniform sampler2D tAo;
uniform vec2 blurStep;

void main() {
  vec2 uv = snap(vUv);
  float d = depthAt(uv);
  if (d > span * 0.999) { gl_FragColor = vec4(1.0); return; }
  vec2 s = slope(uv, d);
  float acc = 0.0;
  float wsum = 0.0;
  for (int j = -3; j <= 3; j++) {
    float offset = float(j);
    vec2 at = vUv + offset * blurStep;
    vec2 su = snap(at);
    float dz = depthAt(su) - d - dot(s, (su - uv) / texel);
    float w = exp(-offset * offset / 4.5) / (0.02 + dz * dz * 40.0);
    acc += texture2D(tAo, at).r * w;
    wsum += w;
  }
  gl_FragColor = vec4(acc / wsum);
}`;

/** The first step down also picks what blooms: what is brighter than the frame can show, and at night any lit thing. */
const BLOOM_DOWN = /* glsl */ `
uniform sampler2D tFrom;
uniform vec2 texel;
uniform float first;
uniform float night;
varying vec2 vUv;
vec3 pick(vec2 uv) {
  vec3 c = texture2D(tFrom, uv).rgb;
  if (first < 0.5) return c;
  c = min(c, vec3(9.0));
  float top = max(c.r, max(c.g, c.b));
  float low = min(c.r, min(c.g, c.b));
  // By day only what is over white blooms. In the dark a lamp or a sign does, by its colour, and pale walls don't.
  float day = smoothstep(1.15, 2.4, top);
  float dark = smoothstep(0.42, 1.0, top) * (0.35 + 0.65 * smoothstep(0.08, 0.4, top - low));
  c *= max(day, dark * night);
  // One white-hot pixel must not flash a whole block of the small picture as it moves.
  return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.25);
}
void main() {
  vec2 t = texel;
  vec3 c = pick(vUv) * 4.0;
  c += pick(vUv + vec2(-t.x, -t.y)) + pick(vUv + vec2(t.x, -t.y)) + pick(vUv + vec2(-t.x, t.y)) + pick(vUv + t);
  c += (pick(vUv + vec2(-2.0 * t.x, 0.0)) + pick(vUv + vec2(2.0 * t.x, 0.0)) + pick(vUv + vec2(0.0, -2.0 * t.y)) + pick(vUv + vec2(0.0, 2.0 * t.y))) * 0.5;
  gl_FragColor = vec4(c / 10.0, 1.0);
}`;

const BLOOM_UP = /* glsl */ `
uniform sampler2D tFrom;
uniform sampler2D tSame;
uniform vec2 texel;
uniform float spread;
varying vec2 vUv;
void main() {
  vec2 t = texel;
  vec3 c = texture2D(tFrom, vUv).rgb * 4.0;
  c += (texture2D(tFrom, vUv + vec2(t.x, 0.0)).rgb + texture2D(tFrom, vUv - vec2(t.x, 0.0)).rgb + texture2D(tFrom, vUv + vec2(0.0, t.y)).rgb + texture2D(tFrom, vUv - vec2(0.0, t.y)).rgb) * 2.0;
  c += texture2D(tFrom, vUv + t).rgb + texture2D(tFrom, vUv - t).rgb + texture2D(tFrom, vUv + vec2(t.x, -t.y)).rgb + texture2D(tFrom, vUv + vec2(-t.x, t.y)).rgb;
  gl_FragColor = vec4(mix(texture2D(tSame, vUv).rgb, c / 16.0, spread), 1.0);
}`;

/** How many ponds the composite tells from the sea. */
const PONDS = 6;
const NO_POND = new THREE.Vector4();

const WAVE_TURN = 17;
/** The water, as the composite sees it: `lookThrough` turns a pixel lower than its surface into water. */
const WATER = /* glsl */ `
uniform sampler2D tNoise;
uniform sampler2D tWaves;
uniform vec3 uCamO;
uniform vec3 uCamX;
uniform vec3 uCamY;
uniform vec3 uCamZ;
uniform float uTime;
uniform float uWaterY;
uniform vec4 uPonds[${PONDS}];
uniform float uIce;
uniform float uRain;
uniform float uWet;
uniform float uGloss;
uniform vec2 uWaterWind;
uniform vec3 uSunDir;
uniform vec3 uSunLit;
uniform vec3 uSkyLit;
uniform vec3 uSkyHigh;
uniform vec3 uSkyLow;
uniform vec3 uDomeHigh;
uniform vec3 uDomeLow;

#ifdef PERSPECTIVE
uniform vec3 uRayX;
uniform vec3 uRayY;
uniform mat4 uToClip;
// These two hang on how far off a pixel is: set for each, in main.
float uFoot;
float pxPerUnit;
// From the eye through a pixel, to one unit deep.
vec3 rayAt(vec2 uv) { return uCamZ + uRayX * uv.x + uRayY * uv.y; }
vec3 placeAt(vec2 uv, float d) { return uCamO + rayAt(uv) * (d * span); }
vec3 toEye(vec2 uv) { return -normalize(rayAt(uv)); }
#else
uniform float uFoot;
uniform float pxPerUnit;
vec3 placeAt(vec2 uv, float d) { return uCamO + uCamX * uv.x + uCamY * uv.y + uCamZ * d; }
vec3 toEye(vec2 uv) { return -uCamZ / span; }
#endif
// The noise and the waves at the detail a pixel shows. Asked for by its level, not left to the GPU: these are read inside
// branches, where it may not know how far apart neighbouring pixels look, and the water's edge would sparkle. A pixel
// covers the same piece of flat ground all over the picture (uFoot), so 'often', the texture's repeats to a world unit,
// is all it takes.
vec4 noiseAt(vec2 uv, float often, float softer) {
  return textureLod(tNoise, uv, max(log2(often * uFoot * ${NOISE_SIZE}.0) + softer, 0.0));
}
vec4 noiseAt(vec2 uv, float often) { return noiseAt(uv, often, 0.0); }
vec4 seaAt(vec2 uv, float often) { return textureLod(tWaves, uv, max(log2(often * uFoot * ${WAVE_SIZE}.0), 0.0)); }

float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// The surface's slope along x and z, and how high a wave stands there (0 to 1). At sea it is the tile of waves at two
// sizes, one turned a little (WAVE_TURN: much more and they weave), so that the eye finds no repeat in it; in the
// pond a breath of the same.
const vec2 TURN = vec2(${Math.cos((WAVE_TURN * Math.PI) / 180).toFixed(4)}, ${Math.sin((WAVE_TURN * Math.PI) / 180).toFixed(4)});
vec3 waveAt(vec2 p, bool pond) {
  if (pond) {
    vec4 a = seaAt(p * ${(2.4 / WAVE_TILE).toFixed(5)}, ${(2.4 / WAVE_TILE).toFixed(5)});
    return vec3(a.xy * 0.16, a.z);
  }
  // Gusts cross it: rough patches, and between them others where it lies nearly still. And no front runs straight for long.
  vec2 drift = uWaterWind * uTime;
  float wide = noiseAt(p * 0.0083 + drift * 0.0011, 0.0083).r * 0.65 + noiseAt(p * 0.026 - drift * 0.0016 + 0.4, 0.026).r * 0.35;
  float rough = 0.34 + 0.92 * smoothstep(0.36, 0.64, wide);
  // Only the broadest of the noise: its finer grain would stir the waves into swirls.
  p += vec2(textureLod(tNoise, p * 0.011 + 0.13, 4.5).r - 0.5, textureLod(tNoise, p * 0.011 + 0.61, 4.5).r - 0.5) * 5.0;
  vec4 a = seaAt(p * ${(1 / WAVE_TILE).toFixed(5)}, ${(1 / WAVE_TILE).toFixed(5)});
  vec4 b = seaAt(vec2(TURN.x * p.x + TURN.y * p.y, TURN.x * p.y - TURN.y * p.x) * ${(1 / WAVE_TILE / 1.9).toFixed(5)} + 0.37, ${(1 / WAVE_TILE / 1.9).toFixed(5)});
  return vec3((a.xy * 0.75 + vec2(TURN.x * b.x - TURN.y * b.y, TURN.y * b.x + TURN.x * b.y) * 0.55) * rough, (a.z * 0.6 + b.z * 0.4) * (0.62 + 0.38 * rough));
}
// A drop's rings, one to a cell, each starting at its own moment.
float drops(vec2 p) {
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 q = p * (1.7 + float(i) * 0.9) + float(i) * 7.3;
    vec2 id = floor(q);
    float r = hash21(id);
    float t = fract(uTime * 0.9 + r * 7.0);
    vec2 at = fract(q) - 0.5 - (vec2(hash21(id + 3.1), hash21(id + 9.7)) - 0.5) * 0.5;
    float d = length(at);
    sum += smoothstep(0.05, 0.0, abs(d - t * 0.42)) * (1.0 - t) * step(r, uRain);
  }
  return sum;
}`;

/**
 * Mist on the ground: how much of the line of sight to a point runs through a drifting layer that thins out upwards.
 * Roofs and heads stand out of it, and it glows where a lamp shines into it.
 */
const MIST = /* glsl */ `
uniform vec4 uMist;
uniform highp sampler3D tLamps;
uniform vec3 uFieldMin;
uniform vec3 uFieldInv;
#ifdef PERSPECTIVE
vec3 misty(vec3 c, vec3 P) {
  // The eye stands in it: from the eye out to what is seen, as far as that lies under the top of it.
  float top = 1.5 + 0.9 * uMist.w;
  vec3 D = P - uCamO;
  float far = length(D);
  D /= max(far, 1e-3);
  far = min(far, 48.0);
  float from = 0.0;
  if (uCamO.y > top) {
    if (D.y >= -1e-4) return c;
    from = (top - uCamO.y) / D.y;
  } else if (D.y > 1e-4) far = min(far, (top - uCamO.y) / D.y);
  if (far <= from) return c;
  vec2 w = uWaterWind * uTime;
  float thick = 0.0;
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec3 q = uCamO + D * mix(from, far, (float(i) + 0.5) / 6.0);
    float n = textureLod(tNoise, q.xz * 0.037 + w * 0.0035, 1.0).r * 0.6 + textureLod(tNoise, q.xz * 0.11 - w.yx * 0.006 + 0.3, 1.0).a * 0.4;
    float here = smoothstep(0.30, 0.78, n) * clamp(1.0 - q.y / top, 0.0, 1.0);
    thick += here;
    glow += here * textureLod(tLamps, (q - uFieldMin).xzy * uFieldInv, 0.0).rgb;
  }
  float hidden = 1.0 - exp(-thick / 6.0 * (far - from) * uMist.w * 0.17);
  vec3 light = uSunLit * max(uSunDir.y, 0.0) * 0.6 + uSkyLit * 1.25 + glow / max(thick, 1e-3) * 0.4;
  return mix(c, uMist.rgb * light, hidden * 0.9);
}
#else
vec3 misty(vec3 c, vec3 P) {
  vec3 V = -uCamZ / span;
  float top = 1.5 + 0.9 * uMist.w;
  float through = max(top - max(P.y, uWaterY), 0.0) / V.y;
  if (through <= 0.0) return c;
  vec2 w = uWaterWind * uTime;
  float thick = 0.0;
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec3 q = P + V * through * (float(i) + 0.5) / 4.0;
    float n = noiseAt(q.xz * 0.037 + w * 0.0035, 0.037).r * 0.6 + noiseAt(q.xz * 0.11 - w.yx * 0.006 + 0.3, 0.11).a * 0.4;
    float here = smoothstep(0.34, 0.78, n) * (1.0 - q.y / top);
    thick += here;
    glow += here * textureLod(tLamps, (q - uFieldMin).xzy * uFieldInv, 0.0).rgb;
  }
  float hidden = 1.0 - exp(-thick * 0.25 * through * uMist.w * 0.7);
  vec3 light = uSunLit * max(uSunDir.y, 0.0) * 0.6 + uSkyLit * 1.25 + glow / max(thick, 1e-3) * 0.4;
  return mix(c, uMist.rgb * light, hidden * 0.92);
}
#endif`;

/**
 * The falling rain, over the finished picture: drawn with the world, the pond bent every streak that fell in front of it.
 * Three depths of it, in the camera's own plane, so that it moves with the town and not like scratches on the lens.
 */
const RAIN = /* glsl */ `
/** How fast it falls across the picture, in world units a second, and how much of it there is, 0 to 1. */
uniform vec2 uFall;
uniform float uFallK;
float streaks(vec2 p, float wide, float tall, float many, float seed) {
  float speed = length(uFall);
  vec2 along = uFall / speed;
  float x = (p.x * along.y - p.y * along.x) / wide;
  float column = floor(x);
  float r = hash21(vec2(column, seed));
  float y = (dot(p, along) - uTime * speed * (0.9 + 0.25 * r)) / tall + r * 17.0;
  float h = hash21(vec2(column * 1.7 + seed, floor(y)));
  float at = (fract(x) - 0.2 - 0.6 * fract(h * 57.31)) * wide;
  float f = fract(y);
  float length1 = 0.22 + 0.5 * fract(h * 91.7);
  float body = smoothstep(0.0, 0.10, f) * smoothstep(length1, length1 * 0.5, f);
  float half1 = max(0.0055, 0.55 / pxPerUnit);
  return step(h, many) * body * (1.0 - smoothstep(half1 * 0.5, half1 * 1.3, abs(at)));
}
#ifdef PERSPECTIVE
vec3 raining(vec3 c, vec3 P) {
  // Three curtains round the eye, each drawn only over what stands behind it.
  vec3 r = normalize(rayAt(vUv));
  vec2 way = vec2(atan(r.x, r.z), r.y / max(length(r.xz), 0.15));
  float far = distance(P, uCamO);
  float near = 0.0;
  pxPerUnit = uFocal / 2.6;
  near += streaks(way * 2.6, 0.30, 1.9, 0.42 * uFallK, 3.0) * 0.30 * step(2.6, far);
  pxPerUnit = uFocal / 5.0;
  near += streaks(way * 5.0 + 5.3, 0.28, 2.1, 0.42 * uFallK, 11.0) * 0.24 * step(5.0, far);
  pxPerUnit = uFocal / 9.0;
  near += streaks(way * 9.0 + 9.7, 0.26, 2.3, 0.42 * uFallK, 23.0) * 0.17 * step(9.0, far);
  vec3 lit = uSkyLit * 1.5 + uSunLit * 0.5 + textureLod(tLamps, (uCamO + r * 3.0 - uFieldMin).xzy * uFieldInv, 0.0).rgb * 0.7 + 0.05;
  return mix(c, lit, near);
}
#else
vec3 raining(vec3 c, vec3 P) {
  // The pixel's place in the camera's plane.
  vec2 p = vec2(dot(P, uCamX) / length(uCamX), dot(P, uCamY) / length(uCamY));
  float near = streaks(p, 0.62, 3.6, 0.42 * uFallK, 3.0) * 0.34;
  near += streaks(p + 5.3, 0.34, 2.5, 0.42 * uFallK, 11.0) * 0.24;
  near += streaks(p + 9.7, 0.19, 1.7, 0.42 * uFallK, 23.0) * 0.15;
  // It shows by the light it falls through.
  vec3 lit = uSkyLit * 1.5 + uSunLit * 0.5 + textureLod(tLamps, (P + vec3(0.0, 0.8, 0.0) - uFieldMin).xzy * uFieldInv, 0.0).rgb * 0.7 + 0.05;
  // From far out the streaks are as thin as can be drawn, and would be a curtain.
  return mix(c, lit, near * clamp(pxPerUnit / 75.0, 0.3, 1.0));
}
#endif`;

const COMPOSITE = /* glsl */ `
${DEPTH}
uniform sampler2D tColor;
uniform sampler2D tAo;
uniform sampler2D tBloom;
uniform vec2 aoSize;
uniform float aoOn;
uniform float bloom;
uniform float haze;
uniform vec3 hazeColor;
uniform float hazeFrom;
uniform float hazeTo;
uniform vec3 skyTop;
uniform vec3 skyHor;
uniform float gradient;
uniform float exposure;
uniform float grade;
uniform float night;
uniform vec4 uSee;
${WATER}
${MIST}
${RAIN}

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

// A film curve with a long shoulder: highlights roll off to cream instead of clipping, darks keep their colour.
vec3 film(vec3 x) {
  x = max(x, 0.0);
  return (x * (x * 2.43 + 0.085)) / (x * (x * 2.22 + 0.78) + 0.17);
}

float aoAt(float d, vec2 surfaceSlope) {
  // Ambient occlusion comes from its own (smaller) pass: a depth-aware blend of the four nearest samples.
  vec2 p = vUv * aoSize - 0.5;
  vec2 i0 = floor(p);
  vec2 f = p - i0;
  vec2 centerUv = snap(vUv);
  float acc = 0.0;
  float wsum = 0.0;
  for (int j = 0; j < 4; j++) {
    vec2 o = vec2(float(j & 1), float(j >> 1));
    vec2 uvc = (i0 + o + 0.5) / aoSize;
    float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y);
    vec2 sampleUv = snap(uvc);
    float dz = depthAt(sampleUv) - d - dot(surfaceSlope, (sampleUv - centerUv) / texel);
    w *= 1.0 / (0.03 + dz * dz * 40.0) + 1e-4;
    acc += texture2D(tAo, uvc).r * w;
    wsum += w;
  }
  return acc / wsum;
}

// Looks up the screen from the water at 'uv' for what stands behind it. 'rise' is one unit up a mirrored ray, in uv.
// Gives where on the picture that is, how much of it is seen, and how far up it stands.
// 'reach' is how far up things are still seen in it: far on still water, a hand's breadth on a waxed floor.
#ifdef PERSPECTIVE
vec4 mirror(vec2 uv, float d, float bend, float level, float reach) {
  vec3 ray = rayAt(uv);
  vec3 S = uCamO + ray * d;
  vec3 R = normalize(vec3(ray.x + bend * 9.0, -ray.y, ray.z));
  float far = reach * 5.0;
  float s = 0.06 + d * 0.01;
  float grow = s;
  float last = 0.0;
  bool front = true;
  for (int i = 0; i < 18; i++) {
    vec4 q = uToClip * vec4(S + R * s, 1.0);
    vec2 at = q.xy / q.w * 0.5 + 0.5;
    if (q.w < 0.1 || s > far || at.x < 0.0 || at.x > 1.0 || at.y > 0.998 || at.y < 0.0) break;
    bool behind = depthAt(at) < q.w - 0.02;
    if (behind && front) {
      float a = last;
      float b = s;
      for (int k = 0; k < 5; k++) {
        float m = (a + b) * 0.5;
        vec4 g = uToClip * vec4(S + R * m, 1.0);
        if (depthAt(g.xy / g.w * 0.5 + 0.5) < g.w - 0.01) b = m; else a = m;
      }
      vec4 g = uToClip * vec4(S + R * b, 1.0);
      vec2 hit = g.xy / g.w * 0.5 + 0.5;
      float there = depthAt(hit);
      float near = 0.05 + (b - a) * 3.0 + 0.02 * g.w;
      float met = 1.0 - smoothstep(near, near * 3.0, g.w - there);
      if (met > 0.0 && placeAt(hit, there / span).y > level + 0.01) {
        float rim = smoothstep(1.0, 0.93, hit.y) * smoothstep(0.0, 0.05, hit.x) * smoothstep(1.0, 0.95, hit.x);
        return vec4(hit, met * rim * smoothstep(far, far * 0.4, b), min(b * R.y, 3.0));
      }
    }
    front = !behind;
    last = s;
    s += grow;
    grow *= 1.3;
  }
  return vec4(0.0);
}
#else
vec4 mirror(vec2 uv, float d, float bend, float level, float reach) {
  float rise = 2.0 * -uCamZ.y / span * uCamY.y / dot(uCamY, uCamY);
  float deeper = 1.0 - 2.0 * (uCamZ.y / span) * (uCamZ.y / span);
  float s = 0.05;
  float grow = reach * 0.022;
  float last = 0.0;
  // A mirrored thing is met where the ray goes from in front of it to behind it. Once behind something it says nothing
  // until it comes out again: counting that as met smeared every shelf edge down the floor.
  bool front = true;
  for (int i = 0; i < 15; i++) {
    vec2 at = uv + vec2(bend * s, rise * s);
    if (at.y > 0.998 || s > reach) break;
    bool behind = depthAt(at) < d + deeper * s - 0.02;
    if (behind && front) {
      float a = last;
      float b = s;
      for (int k = 0; k < 5; k++) {
        float m = (a + b) * 0.5;
        if (depthAt(uv + vec2(bend * m, rise * m)) < d + deeper * m - 0.01) b = m; else a = m;
      }
      vec2 hit = uv + vec2(bend * b, rise * b);
      float there = depthAt(hit);
      // A jump rather than a crossing: the ray slipped behind an edge. It fades out over a little more than that, or
      // the last row of pixels to be met would come and go. And only what stands above the water counts.
      float near = 0.03 + (b - a) * 3.0;
      float met = 1.0 - smoothstep(near, near * 3.0, d + deeper * b - there);
      if (met > 0.0 && placeAt(hit, there / span).y > level + 0.01)
        return vec4(hit, met * smoothstep(1.0, 0.93, hit.y) * smoothstep(reach, reach * 0.4, b), b);
    }
    front = !behind;
    last = s;
    s += grow;
    grow *= 1.2;
  }
  return vec4(0.0);
}
#endif

// What a mirror() found, smeared up and down the screen the way a wet or waxed floor smears it: more the higher it is.
// The looks lie close enough that a thin bright edge becomes one streak, not a row of copies.
vec3 smeared(vec4 found, float blur) {
  // Never wider apart than a stroke of lettering, or a sign comes back as a comb.
  vec2 r = vec2(0.2, 1.0) * texel.y * min(blur * (0.6 + found.w * 2.0), 0.04 * pxPerUnit);
  vec3 c = texture2D(tColor, found.xy).rgb * 0.204;
  c += (texture2D(tColor, found.xy + r * 0.46).rgb + texture2D(tColor, found.xy - r * 0.46).rgb) * 0.188;
  c += (texture2D(tColor, found.xy + r * 1.08).rgb + texture2D(tColor, found.xy - r * 1.08).rgb) * 0.126;
  c += (texture2D(tColor, found.xy + r * 1.70).rgb + texture2D(tColor, found.xy - r * 1.70).rgb) * 0.062;
  c += (texture2D(tColor, found.xy + r * 2.32).rgb + texture2D(tColor, found.xy - r * 2.32).rgb) * 0.022;
  return c;
}

vec3 water(vec3 P, float d, bool open, out float surfaceDepth) {
  vec3 V = toEye(vUv);
  // From what is seen up to the surface, along the line of sight.
  float through = max((uWaterY - P.y) / V.y, 0.0);
  vec3 S = P + V * through;
#ifdef PERSPECTIVE
  surfaceDepth = d - through / length(rayAt(vUv));
  pxPerUnit = pxAt(surfaceDepth);
  // A pixel lies long on water seen from low down.
  uFoot = 1.0 / (pxPerUnit * sqrt(max(V.y, 0.02)));
#else
  surfaceDepth = d - through;
#endif
  bool pond = false;
  for (int i = 0; i < ${PONDS}; i++) {
    vec4 box = uPonds[i];
    pond = pond || (S.x > box.x && S.x < box.z && S.z > box.y && S.z < box.w);
  }
  vec3 wave = waveAt(S.xz, pond);
  float ring = uRain > 0.0 ? drops(S.xz) : 0.0;
  wave.xy += ring * 0.25;
  // How far what is seen through it, or in it, is pushed aside: right and up on the screen.
  vec2 aside = vec2(wave.x - wave.y, wave.x + wave.y) * 0.2;
  vec3 light = uSunLit * max(uSunDir.y, 0.0) + uSkyLit;
  float lum = dot(light, vec3(0.3, 0.6, 0.1));

  // What lies under it, bent by the ripples and lost with depth.
  float under = through * V.y;
  float wobble = smoothstep(0.0, 0.5, through) * 0.05;
  vec2 bentUv = vUv + aside * wobble;
  float bentDepth = depthAt(bentUv);
  vec3 bentAt = placeAt(bentUv, bentDepth / span);
  bool good = bentAt.y < uWaterY && bentDepth < span * 0.999;
  vec3 bed = texture2D(tColor, good ? bentUv : vUv).rgb;
  float path = good ? max((uWaterY - bentAt.y) / V.y, 0.0) : through;
  if (open) path = 40.0;
  // Light nets on a shallow bed.
  vec2 net = P.xz * 0.23;
  float na = noiseAt(net + uWaterWind * uTime * 0.014, 0.23, 1.5).b;
  float nb = noiseAt(net * 1.37 - uWaterWind.yx * uTime * 0.011 + 0.4, 0.315, 1.5).b;
  float caustic = smoothstep(0.62, 1.0, 1.0 - abs(na - nb) * 2.3);
  bed *= 1.0 + caustic * (pond ? 0.3 : 0.42) * exp(-path * 0.55) * smoothstep(0.02, 0.2, path) * clamp(lum * 0.8, 0.0, 1.0);
  vec3 shallow = pond ? vec3(0.045, 0.155, 0.115) : vec3(0.05, 0.30, 0.31);
  vec3 deep = pond ? vec3(0.010, 0.062, 0.062) : vec3(0.006, 0.070, 0.135);
  // Light gets through a wave where it stands tall and thin: its crest is greener than its trough.
  float crest = pond ? 0.0 : smoothstep(0.34, 0.72, wave.z);
  vec3 body = mix(shallow, deep, smoothstep(0.4, pond ? 2.4 : 4.6, path) * (1.0 - 0.30 * crest)) * light * 0.62;
  vec3 lost = exp(-path * (pond ? vec3(2.3, 1.35, 1.6) : vec3(1.05, 0.40, 0.34)));
  vec3 c = bed * lost + body * (1.0 - lost);

  // What it mirrors: what stands behind it, else the sky. The sky a facet mirrors is where its slope throws the eye:
  // the back of a wave catches the horizon (gold, at sunset) and all of its light, the front the sky overhead and little.
  vec3 N = normalize(vec3(-wave.x, 1.0, -wave.y));
  float facing = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pond
    ? 0.09 + 0.36 * clamp((wave.x + wave.y) * 0.9 + 0.18, 0.0, 1.0)
    : 0.03 + 0.80 * pow(1.0 - facing, 4.0);
  vec2 domeUv = vUv + aside * 0.05;
  float up = smoothstep(0.0, 1.0, domeUv.y);
  float high = reflect(-V, N).y;
  vec3 sky = mix(uSkyLow, uSkyHigh, pond ? clamp(0.56 + 0.34 * up - (wave.x + wave.y) * 0.9, 0.0, 1.0) : smoothstep(-0.12, 0.72, high));
  // The dome's clouds and stars are taken over, its own plain blue is not: the light script has this hour's.
#ifndef PERSPECTIVE
  if (open && depthAt(domeUv) > span * 0.999) sky = max(sky + texture2D(tColor, domeUv).rgb - mix(uDomeLow, uDomeHigh, up), 0.0);
#endif
  vec2 surfaceUv = vUv;
  vec4 seen = mirror(surfaceUv, surfaceDepth, aside.x * 0.01, uWaterY, 7.5);
  vec3 mirrored = mix(sky, texture2D(tColor, seen.xy).rgb, seen.z);
  // At its edge the water is a film: hardly a mirror, or the shallows go the grey of the sky.
  c = mix(c, mirrored, clamp(fresnel + seen.z * 0.16, 0.0, 0.8) * smoothstep(0.0, pond ? 0.12 : 0.34, under));

  // Foam where it laps on something: a thin torn line, brighter than any sand, that runs up the beach and slides back,
  // a fainter one following it in, and lace between the two.
  if (!open) {
    float swell = noiseAt(S.xz * 0.027, 0.027).r * 14.0;
    float lap = 0.5 + 0.5 * sin(uTime * 0.8 + swell);
    float fine = noiseAt(S.xz * 0.62 + uTime * 0.005, 0.62).g;
    float coarse = noiseAt(S.xz * 0.19 - uTime * 0.004, 0.19).g;
    float edge = under + (coarse - 0.5) * (pond ? 0.03 : 0.10) + (fine - 0.5) * (pond ? 0.015 : 0.035);
    // As thin as looks like foam, but never finer than a pixel: 'under' grows by a beach's slope from one to the next.
    float thin = pond ? 0.005 : max(0.0085, 0.16 / pxPerUnit);
    float front1 = pond ? 0.012 : 0.022 + 0.075 * lap;
    float first = 1.0 - smoothstep(thin * 0.6, thin * 1.7, abs(edge - front1));
    float next = pond ? 0.0 : 1.0 - smoothstep(thin * 0.6, thin * 2.2, abs(edge - front1 - 0.085 - 0.03 * coarse));
    float torn = smoothstep(0.40, 0.50, fine * 0.5 + coarse * 0.5);
    float lace = pond ? 0.0 : smoothstep(front1 + 0.10, front1 + 0.01, edge) * step(front1, edge)
      * smoothstep(0.60, 0.74, fine * 0.5 + noiseAt(S.xz * 0.45 + 0.2, 0.45).b * 0.5);
    float foam = max(max(first * torn * (pond ? 0.07 : 0.95), next * (1.0 - torn) * 0.5), lace * 0.45);
    c = mix(c, vec3(0.95, 0.98, 0.99) * light * 0.92, clamp(foam, 0.0, 0.95));
  }
  // White horses, once it blows.
  if (!pond) {
    float torn = noiseAt(S.xz * 0.47 + uTime * 0.006, 0.47).g;
    float cap = smoothstep(0.60, 0.76, wave.z + (torn - 0.5) * 0.22) * smoothstep(0.7, 2.0, length(uWaterWind));
    c = mix(c, vec3(0.95, 0.98, 0.99) * light * 0.6, cap * 0.7);
  }
  c += ring * light * 0.05;

  // The pond under ice: pale, scratched, still.
  if (pond && uIce > 0.0) {
    // Long white cracks wandering through dark, clear ice, and windblown frost lying on it.
    float w1 = noiseAt(S.xz * 0.052, 0.052).r;
    float w2 = noiseAt(S.xz * 0.083 + 0.43, 0.083).a;
    float bent = (noiseAt(S.xz * 0.6, 0.6).g - 0.5) * 0.02;
    float crack = max(1.0 - smoothstep(0.0, 0.011, abs(w1 - 0.47 + bent)), 0.8 - 0.8 * smoothstep(0.0, 0.009, abs(w2 - 0.53 - bent)));
    float frost = smoothstep(0.42, 0.80, noiseAt(S.xz * 0.13 + 0.2, 0.13).r) * 0.75;
    vec3 ice = mix(vec3(0.07, 0.17, 0.22), vec3(0.72, 0.82, 0.90), frost) * light * 0.42;
    ice = mix(ice, vec3(0.86, 0.93, 0.97) * light * 0.42, crack * 0.8);
    c = mix(c, mix(ice, mirrored, 0.26 * (1.0 - frost)), uIce);
  }
  return c;
}

// Rain on flat ground: it darkens, and stands in the low spots, where lamps and houses lie mirrored.
vec3 puddles(vec3 c, vec3 P, float d) {
  vec4 low = noiseAt(P.xz * 0.083 + 0.21, 0.083);
  float lie = low.r * 0.72 + noiseAt(P.xz * 0.37, 0.37).g * 0.28;
  float pool = smoothstep(0.64 - 0.16 * uWet, 0.82 - 0.14 * uWet, lie) * smoothstep(0.25, 0.7, uWet);
  // A lawn drinks it up.
  float turf = smoothstep(0.0, 0.03, (c.g - max(c.r, c.b)) / max(c.g, 0.02));
  pool *= 1.0 - turf;
  c *= mix(1.0, 0.58, uWet * (0.65 + 0.35 * pool));
  float ring = uRain > 0.0 ? drops(P.xz) : 0.0;
  // Rain on it smears what it mirrors up and down, and hardly pushes it aside: pushed further, a lit sign came back torn
  // to shreds.
  float broken = (noiseAt(P.xz * 0.21 + uTime * 0.012, 0.21, 3.0).a - 0.5) * 0.0012;
  vec4 seen = mirror(vUv, d, ring * 0.0008 + broken, 0.02, 7.5);
  vec3 sky = mix(uSkyLow, uSkyHigh, 0.6) * 0.8;
  vec3 light = uSunLit * max(uSunDir.y, 0.0) + uSkyLit;
  // A wet stone shines a little; a pool mirrors.
  vec3 held = mix(sky, min(smeared(seen, 3.2), 1.6), seen.z);
  return mix(c, held, uWet * (0.08 + 0.16 * seen.z) * (1.0 - turf) + 0.34 * pool) + ring * pool * light * 0.12;
}

// How sharply a surface turns between three pixels in a row: over 0 a ridge, under 0 a crease, flat ground 0 at any tilt.
// It falls off linearly either side of an edge, so the two pixels an edge runs between share it: a threshold here
// would turn every slanted edge into dashes.
float turn(float a, float d, float b) {
#ifdef PERSPECTIVE
  // One over the depth is what falls away evenly over flat ground here.
  float c = -(1.0 / a + 1.0 / b - 2.0 / d) * d * d * pxPerUnit;
#else
  float c = (a + b - 2.0 * d) * pxPerUnit;
#endif
  // Past a few pixels it is one thing in front of another, not one surface turning.
  return clamp(c, -2.0, 2.0) * (1.0 - smoothstep(3.0, 6.0, abs(c)));
}

void main() {
  float d = depthAt(vUv);
  bool bg = d > span * 0.999;
  vec4 drawn = texture2D(tColor, vUv);
  vec3 color = drawn.rgb;
#ifdef PERSPECTIVE
  vec3 ray = rayAt(vUv);
  // Nothing there and looking down: the open sea, out to the horizon. A bed is made up under it for the water to lie on.
  bool sea = bg && uWaterY > -90.0 && ray.y < -1e-4;
  if (sea) d = min((uWaterY - 3.0 - uCamO.y) / ray.y, 3000.0);
  pxPerUnit = pxAt(d);
  uFoot = 1.0 / (pxPerUnit * sqrt(max(-normalize(ray).y, 0.02)));
  vec3 P = uCamO + ray * d;
  bool wet = sea || (!bg && uWaterY > -90.0 && P.y < uWaterY);
#else
  vec3 P = placeAt(vUv, d / span);
  bool wet = uWaterY > -90.0 && (bg || P.y < uWaterY);
#endif
  float far = d;
  if (!bg || wet) {
    float dl = depthAt(vUv - vec2(texel.x, 0.0));
    float dr = depthAt(vUv + vec2(texel.x, 0.0));
    float du = depthAt(vUv + vec2(0.0, texel.y));
    float dd = depthAt(vUv - vec2(0.0, texel.y));
    // Edges catch the light and creases hold shade, a pixel wide: what makes a small box read as a solid thing.
    // Leaves and grass (drawn with no alpha) are all edges, and left alone.
    if (!bg) {
      float bend = turn(dl, d, dr) + turn(du, d, dd);
      float edge = clamp(bend, -2.2, 2.2) * (bend > 0.0 ? 0.115 : 0.085);
      color *= 1.0 + edge * drawn.a * smoothstep(20.0, 60.0, pxPerUnit);
    }
    if (aoOn > 0.5 && !bg) {
      vec2 lean = clamp(vec2(abs(dr - d) < abs(d - dl) ? dr - d : d - dl, abs(du - d) < abs(d - dd) ? du - d : d - dd), -2.0, 2.0);
      float ao = aoAt(d, lean);
      float lum = dot(color, vec3(0.299, 0.587, 0.114));
      ao = mix(ao, 1.0, smoothstep(0.9, 1.7, lum) * 0.5);
      // Shade keeps some of the surface's own colour: darker, not greyer.
      vec3 tinted = color / max(max(color.r, max(color.g, color.b)), 1e-3);
      color *= mix(vec3(ao), vec3(1.0), (1.0 - ao) * 0.32 * tinted);
    }
    if (wet) color = water(P, d, bg, far);
    else if (uWet > 0.01 && abs(P.y) < 0.03) color = puddles(color, P, d);
    else if (uGloss > 0.0 && abs(P.y) < 0.012) {
      // A waxed floor holds what stands on it, faintly, for its first bit of height.
      vec4 seen = mirror(vUv, d, 0.0, 0.02, 1.7);
      if (seen.z > 0.0) color = mix(color, smeared(seen, 1.1), seen.z * uGloss);
    }
    if (uMist.w > 0.0) color = misty(color, placeAt(vUv, far / span));
    // Atmospheric depth haze toward the sky colour.
    color = mix(color, hazeColor, haze * smoothstep(hazeFrom, hazeTo, far));
  } else if (gradient > 0.5) {
    vec2 q = vUv - vec2(0.5, 0.42);
    color = mix(skyHor, skyTop, smoothstep(0.05, 0.75, length(q)));
  }
  if (uFallK > 0.0) color = raining(color, placeAt(vUv, far / span));
#ifdef PERSPECTIVE
  pxPerUnit = pxAt(far);
#endif
  // Whoever is seen through a crown or a roof stands in its shade: lift the light where the hole is.
  if (uSee.w > 0.0) color *= 1.0 + 0.85 * smoothstep(1.05, 0.35, distance(gl_FragCoord.xy, uSee.xy) / uSee.w);
  color += texture2D(tBloom, vUv).rgb * bloom;

  // Grade: exposure, the film curve, warm lights over cool shadows, a little more colour, a soft vignette.
  color *= exposure;
  if (grade > 0.5) {
    vec2 q = vUv - 0.5;
    color *= 1.0 - dot(q, q) * 0.5;
    color = film(color);
    float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(l), color, 1.02);
    color *= mix(vec3(0.94, 0.985, 1.065), vec3(1.035, 1.005, 0.945), smoothstep(0.06, 0.66, l));
  }
  // For the screen, also on its way there by SETTLE: three would leave a render target linear.
  gl_FragColor = sRGBTransferOETF(vec4(clamp(color, 0.0, 1.0), 1.0));
  // Half a display step of dither against banding, after the sRGB curve: before it, the curve's steep dark end
  // stretched the same noise into a visible grain in every shadow.
  if (grade > 0.5) gl_FragColor.rgb += (ign(gl_FragCoord.xy + 17.0) - 0.5) / 255.0;
}`;

/**
 * The finished picture on its way to the screen. It puts back the fraction of a pixel the picture was slid by
 * (`steady.ts`): Catmull-Rom in five looks, as a plain blend between pixels would go soft with every step. And Ultra's
 * lens blurs its top and bottom: here, with the water already in it, or a blurred tree would stop dead at the sea.
 */
const SETTLE = /* glsl */ `
uniform sampler2D tFrom;
uniform vec2 texel;
uniform vec2 slip;
uniform float tilt;
varying vec2 vUv;
void main() {
  float off = max(0.0, abs(vUv.y - 0.5) - 0.24) * 2.0;
  float blur = tilt * off * off * 14.0;
  if (blur > 0.6) {
    vec3 sum = vec3(0.0);
    float n = 0.0;
    for (int i = 0; i < 26; i++) {
      float r = sqrt((float(i) + 0.5) / 26.0);
      float a = float(i) * 2.399963;
      vec3 c = textureLod(tFrom, vUv + (slip + vec2(cos(a), sin(a)) * blur * r) * texel, 0.0).rgb;
      // In something like light, not in the screen's curve; and a bright spot opens into a disc.
      c *= c;
      float w = 1.0 + 5.0 * pow(max(c.r, max(c.g, c.b)), 3.0);
      sum += c * w;
      n += w;
    }
    gl_FragColor = vec4(sqrt(sum / n), 1.0);
    return;
  }
  vec2 p = vUv / texel + slip;
  vec2 c = floor(p - 0.5) + 0.5;
  vec2 f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (1.5 * f - 2.5);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (0.5 * f - 0.5);
  vec2 w12 = w1 + w2;
  vec2 lo = (c - 1.0) * texel;
  vec2 mid = (c + w2 / w12) * texel;
  vec2 hi = (c + 2.0) * texel;
  vec4 sum = vec4(texture2D(tFrom, mid).rgb, 1.0) * (w12.x * w12.y);
  sum += vec4(texture2D(tFrom, vec2(mid.x, lo.y)).rgb, 1.0) * (w12.x * w0.y);
  sum += vec4(texture2D(tFrom, vec2(lo.x, mid.y)).rgb, 1.0) * (w0.x * w12.y);
  sum += vec4(texture2D(tFrom, vec2(hi.x, mid.y)).rgb, 1.0) * (w3.x * w12.y);
  sum += vec4(texture2D(tFrom, vec2(mid.x, hi.y)).rgb, 1.0) * (w12.x * w3.y);
  gl_FragColor = vec4(clamp(sum.rgb / sum.a, 0.0, 1.0), 1.0);
}`;

/** What the composite is told about the water: its level (none below -90), the ponds' boxes, and the weather on it. */
export interface WaterView {
  level: number;
  /** min x, min z, max x, max z of each pond, which is calmer than the sea and freezes. At most `PONDS` of them. */
  ponds: readonly THREE.Vector4[];
  ice: number;
  /** How hard it rains, and how wet the ground has got. */
  rain: number;
  wet: number;
  /** How the rain falls through the air, in world units a second, and how much of it to draw, 0 to 1. */
  fall: THREE.Vector3;
  streaks: number;
}

/** What one frame's composite is made with. */
export interface PostFrame {
  color: THREE.Texture;
  depth: THREE.Texture;
  width: number;
  height: number;
  /** Orthographic for `Post`, perspective for `Post(true)`. */
  camera: THREE.OrthographicCamera | THREE.PerspectiveCamera;
  aoSamples: number;
  aoScale: number;
  bloom: boolean;
  tilt: boolean;
  haze: number;
  hazeColor: THREE.Color;
  /** Where the haze starts and ends, in depth from the camera. */
  hazeFrom: number;
  hazeTo: number;
  mist: { color: THREE.Color; k: number } | null;
  /** The room's light, for the lamps shining into the mist. */
  field: LightField | null;
  gradient: boolean;
  skyTop: THREE.Color;
  skyHor: THREE.Color;
  exposure: number;
  grade: boolean;
  night: number;
  time: number;
  wind: THREE.Vector2;
  water: WaterView | null;
  /** How much a room's floor shines, 0 to 1. */
  gloss: number;
  /** The sun's direction and colour, and the sky's, as the scene is lit. */
  sunDir: THREE.Vector3;
  sunLit: THREE.Color;
  skyLit: THREE.Color;
  /** What to put back of the picture's slide (`Steady.back`), in its pixels. */
  slip: THREE.Vector2;
  /** The sky as the light script has it, and as the dome behind the picture was painted. */
  skyHigh: THREE.Color;
  skyLow: THREE.Color;
  domeHigh: THREE.Color;
  domeLow: THREE.Color;
}

const BLOOM_STEPS = 5;

type Quad = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

export class Post {
  private readonly plane = new THREE.PlaneGeometry(2, 2);
  private readonly camera = new THREE.Camera();
  /** First person: how near and far the camera sees, and its pixels to a unit at one unit's distance. */
  private readonly nearFar = new THREE.Vector2(0.1, 100);
  private readonly focal = { value: 700 };
  private readonly composite: Quad;
  private readonly aoQuad: Quad;
  private readonly blurQuad: Quad;
  private readonly down: Quad;
  private readonly up: Quad;
  private readonly settle: Quad;
  private waves?: Waves;
  /** The finished picture on its way to the screen, while the camera glides or a lens is on it. */
  private picture?: THREE.WebGLRenderTarget;
  private met = false;
  private ao?: THREE.WebGLRenderTarget;
  private aoRaw?: THREE.WebGLRenderTarget;
  private aoKey = "";
  private downs: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private bloomKey = "";
  passes = 0;

  /** `firstPerson`: for a perspective camera. */
  constructor(private readonly firstPerson = false) {
    const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): Quad =>
      new THREE.Mesh(
        this.plane,
        new THREE.ShaderMaterial({
          defines: firstPerson ? { PERSPECTIVE: "" } : {},
          vertexShader: VERTEX,
          fragmentShader,
          uniforms,
          depthTest: false,
          depthWrite: false,
        }),
      );
    const v = <T>(value: T) => ({ value });
    const depth = () => ({
      tDepth: v(null),
      texel: v(new THREE.Vector2()),
      span: v(1),
      uNearFar: { value: this.nearFar },
      uFocal: this.focal,
    });
    this.aoQuad = quad(AO_FRAGMENT, {
      ...depth(),
      pxPerUnit: v(40),
      uSee: SEE,
      aoSamples: v(12),
      aoRadius: v(0.42),
      aoStrength: v(1.3),
    });
    this.blurQuad = quad(AO_BLUR, { ...depth(), tAo: v(null), blurStep: v(new THREE.Vector2()) });
    this.down = quad(BLOOM_DOWN, {
      tFrom: v(null),
      texel: v(new THREE.Vector2()),
      first: v(0),
      night: v(0),
    });
    this.up = quad(BLOOM_UP, {
      tFrom: v(null),
      tSame: v(null),
      texel: v(new THREE.Vector2()),
      spread: v(0.6),
    });
    this.settle = quad(SETTLE, {
      tFrom: v(null),
      texel: v(new THREE.Vector2()),
      slip: v(new THREE.Vector2()),
      tilt: v(0),
    });
    this.composite = quad(COMPOSITE, {
      ...depth(),
      tColor: v(null),
      tAo: v(null),
      tBloom: v(null),
      tNoise: v(null),
      tWaves: v(null),
      aoSize: v(new THREE.Vector2(1, 1)),
      aoOn: v(0),
      bloom: v(0),
      haze: v(0),
      hazeColor: v(new THREE.Color()),
      hazeFrom: v(50),
      hazeTo: v(80),
      skyTop: v(new THREE.Color()),
      skyHor: v(new THREE.Color()),
      gradient: v(0),
      exposure: v(1),
      grade: v(1),
      night: v(0),
      pxPerUnit: v(40),
      uSee: SEE,
      uFoot: v(0.02),
      uCamO: v(new THREE.Vector3()),
      uCamX: v(new THREE.Vector3()),
      uCamY: v(new THREE.Vector3()),
      uCamZ: v(new THREE.Vector3()),
      uRayX: v(new THREE.Vector3()),
      uRayY: v(new THREE.Vector3()),
      uToClip: v(new THREE.Matrix4()),
      uTime: v(0),
      uWaterY: v(-99),
      uPonds: v(Array.from({ length: PONDS }, () => new THREE.Vector4())),
      uIce: v(0),
      uRain: v(0),
      uWet: v(0),
      uFall: v(new THREE.Vector2(0, -12)),
      uFallK: v(0),
      uGloss: v(0),
      uWaterWind: v(new THREE.Vector2(1, 0.4)),
      uSunDir: v(new THREE.Vector3(0, 1, 0)),
      uSunLit: v(new THREE.Color()),
      uSkyLit: v(new THREE.Color()),
      uSkyHigh: v(new THREE.Color()),
      uSkyLow: v(new THREE.Color()),
      uDomeHigh: v(new THREE.Color()),
      uDomeLow: v(new THREE.Color()),
      uMist: v(new THREE.Vector4()),
      tLamps: v(NO_LAMPS),
      uFieldMin: v(new THREE.Vector3()),
      uFieldInv: v(new THREE.Vector3(1, 1, 1)),
    });
  }

  private draw(r: THREE.WebGLRenderer, quad: Quad, to: THREE.WebGLRenderTarget | null): void {
    r.setRenderTarget(to);
    r.render(quad, this.camera);
    this.passes++;
  }

  private drawAo(r: THREE.WebGLRenderer, f: PostFrame, span: number): THREE.Texture | null {
    const w = Math.max(1, Math.round(f.width * f.aoScale));
    const h = Math.max(1, Math.round(f.height * f.aoScale));
    const key = f.aoSamples > 0 ? `${w}x${h}` : "";
    if (key !== this.aoKey) {
      this.aoKey = key;
      this.ao?.dispose();
      this.aoRaw?.dispose();
      this.ao = this.aoRaw = undefined;
      if (key) {
        const target = () =>
          new THREE.WebGLRenderTarget(w, h, {
            type: THREE.UnsignedByteType,
            format: THREE.RedFormat,
            depthBuffer: false,
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
          });
        this.ao = target();
        this.aoRaw = target();
      }
    }
    if (!this.ao || !this.aoRaw) return null;
    const c = f.camera;
    const a = this.aoQuad.material.uniforms;
    a.tDepth!.value = f.depth;
    a.texel!.value.set(1 / f.width, 1 / f.height);
    a.span!.value = span;
    if (c instanceof THREE.OrthographicCamera) a.pxPerUnit!.value = f.width / ((c.right - c.left) / c.zoom);
    a.aoSamples!.value = f.aoSamples;
    a.aoStrength!.value = 2.5;
    this.draw(r, this.aoQuad, this.aoRaw);
    const b = this.blurQuad.material.uniforms;
    b.tDepth!.value = f.depth;
    b.texel!.value.set(1 / f.width, 1 / f.height);
    b.span!.value = span;
    b.tAo!.value = this.aoRaw.texture;
    b.blurStep!.value.set(1 / w, 0);
    this.draw(r, this.blurQuad, this.ao);
    b.tAo!.value = this.ao.texture;
    b.blurStep!.value.set(0, 1 / h);
    this.draw(r, this.blurQuad, this.aoRaw);
    this.composite.material.uniforms.aoSize!.value.set(w, h);
    return this.aoRaw.texture;
  }

  /** Halves the picture a few times and adds the halves back up: a wide, soft glow for a handful of small passes. */
  private drawBloom(r: THREE.WebGLRenderer, f: PostFrame): THREE.Texture | null {
    const key = f.bloom ? `${f.width}x${f.height}` : "";
    if (key !== this.bloomKey) {
      this.bloomKey = key;
      for (const t of [...this.downs, ...this.ups]) t.dispose();
      this.downs = [];
      this.ups = [];
      if (key) {
        let [w, h] = [f.width, f.height];
        for (let i = 0; i < BLOOM_STEPS; i++) {
          w = Math.max(2, Math.round(w / 2));
          h = Math.max(2, Math.round(h / 2));
          const target = () =>
            new THREE.WebGLRenderTarget(w, h, {
              type: THREE.HalfFloatType,
              depthBuffer: false,
              minFilter: THREE.LinearFilter,
              magFilter: THREE.LinearFilter,
            });
          this.downs.push(target());
          if (i < BLOOM_STEPS - 1) this.ups.push(target());
        }
      }
    }
    if (!this.downs.length) return null;
    const d = this.down.material.uniforms;
    let from = f.color;
    let [w, h] = [f.width, f.height];
    d.night!.value = f.night;
    this.downs.forEach((t, i) => {
      d.first!.value = i === 0 ? 1 : 0;
      d.tFrom!.value = from;
      d.texel!.value.set(1 / w, 1 / h);
      this.draw(r, this.down, t);
      from = t.texture;
      [w, h] = [t.width, t.height];
    });
    const u = this.up.material.uniforms;
    let small: THREE.WebGLRenderTarget = this.downs.at(-1)!;
    for (let i = this.ups.length - 1; i >= 0; i--) {
      u.tFrom!.value = small.texture;
      u.tSame!.value = this.downs[i]!.texture;
      u.texel!.value.set(1 / small.width, 1 / small.height);
      this.draw(r, this.up, this.ups[i]!);
      small = this.ups[i]!;
    }
    return small.texture;
  }

  /** Runs the passes and draws the frame to `to` (the screen, by default). */
  render(r: THREE.WebGLRenderer, f: PostFrame, to: THREE.WebGLRenderTarget | null = null): void {
    this.passes = 0;
    const c = f.camera;
    // In first person depth is the distance itself, and `span` the furthest there is.
    const span = this.firstPerson ? c.far : c.far - c.near;
    this.nearFar.set(c.near, c.far);
    if (c instanceof THREE.PerspectiveCamera)
      this.focal.value = f.height / (2 * Math.tan(THREE.MathUtils.degToRad(c.fov) / 2));
    const ao = this.drawAo(r, f, span);
    const bloom = this.drawBloom(r, f);
    const u = this.composite.material.uniforms;
    u.tColor!.value = f.color;
    u.tDepth!.value = f.depth;
    u.tAo!.value = ao;
    u.aoOn!.value = ao ? 1 : 0;
    u.tBloom!.value = bloom;
    u.bloom!.value = bloom ? 0.1 + 0.55 * f.night : 0;
    u.tNoise!.value = noiseTexture();
    u.texel!.value.set(1 / f.width, 1 / f.height);
    u.span!.value = span;
    u.haze!.value = f.haze;
    u.hazeColor!.value.copy(f.hazeColor);
    u.hazeFrom!.value = f.hazeFrom;
    u.hazeTo!.value = f.hazeTo;
    u.gradient!.value = f.gradient ? 1 : 0;
    u.skyTop!.value.copy(f.skyTop);
    u.skyHor!.value.copy(f.skyHor);
    u.exposure!.value = f.exposure;
    u.grade!.value = f.grade ? 1 : 0;
    u.night!.value = f.night;
    // The picture's box in the world: any pixel's place is a corner plus so much right, up and away.
    const m = c.matrixWorld.elements;
    const [x, y, z] = [
      new THREE.Vector3(m[0], m[1], m[2]),
      new THREE.Vector3(m[4], m[5], m[6]),
      new THREE.Vector3(m[8], m[9], m[10]),
    ];
    if (c instanceof THREE.OrthographicCamera) {
      u.pxPerUnit!.value = f.width / ((c.right - c.left) / c.zoom);
      // Across it is a pixel's own width, up the picture that over the camera's slope: the middle of the two.
      u.uFoot!.value = 1 / (u.pxPerUnit!.value * Math.sqrt(Math.max(z.y, 0.05)));
      u.uCamO!.value.set(m[12]!, m[13]!, m[14]!)
        .addScaledVector(x, c.left / c.zoom)
        .addScaledVector(y, c.bottom / c.zoom)
        .addScaledVector(z, -c.near);
      u.uCamX!.value.copy(x).multiplyScalar((c.right - c.left) / c.zoom);
      u.uCamY!.value.copy(y).multiplyScalar((c.top - c.bottom) / c.zoom);
      u.uCamZ!.value.copy(z).multiplyScalar(-span);
    } else {
      // An eye, and the way through each corner of the picture.
      const ty = Math.tan(THREE.MathUtils.degToRad(c.fov) / 2);
      const tx = ty * c.aspect;
      u.uCamO!.value.set(m[12]!, m[13]!, m[14]!);
      u.uCamZ!.value.copy(z).negate().addScaledVector(x, -tx).addScaledVector(y, -ty);
      u.uRayX!.value.copy(x).multiplyScalar(2 * tx);
      u.uRayY!.value.copy(y).multiplyScalar(2 * ty);
      u.uToClip!.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    }
    u.uTime!.value = f.time;
    u.uWaterWind!.value.copy(f.wind);
    u.uSunDir!.value.copy(f.sunDir);
    u.uSunLit!.value.copy(f.sunLit);
    u.uSkyLit!.value.copy(f.skyLit);
    u.uSkyHigh!.value.copy(f.skyHigh);
    u.uSkyLow!.value.copy(f.skyLow);
    u.uDomeHigh!.value.copy(f.domeHigh);
    u.uDomeLow!.value.copy(f.domeLow);
    u.uMist!.value.w = f.mist?.k ?? 0;
    u.tLamps!.value = f.field?.lampMap ?? NO_LAMPS;
    if (f.mist) {
      const { r: red, g, b } = f.mist.color;
      u.uMist!.value.set(red, g, b, f.mist.k);
    }
    if (f.field) {
      const { min, size } = f.field;
      u.uFieldMin!.value.copy(min);
      u.uFieldInv!.value.set(1 / size.x, 1 / size.z, 1 / size.y);
    }
    u.uWaterY!.value = f.water ? f.water.level : -99;
    if (!f.water) u.uWet!.value = 0;
    u.uFallK!.value = f.water?.streaks ?? 0;
    if (f.water)
      u.uFall!.value.set(f.water.fall.dot(x), this.firstPerson ? f.water.fall.y : f.water.fall.dot(y));
    u.uGloss!.value = f.gloss;
    if (f.water) {
      this.waves ??= new Waves();
      u.tWaves!.value = this.waves.draw(r, f.time, f.wind);
      const boxes = u.uPonds!.value as THREE.Vector4[];
      for (const [i, box] of boxes.entries()) box.copy(f.water.ponds[i] ?? NO_POND);
      u.uIce!.value = f.water.ice;
      u.uRain!.value = f.water.rain;
      u.uWet!.value = f.water.wet;
    }
    const settles = f.tilt || f.slip.x !== 0 || f.slip.y !== 0;
    // Both ways once at the start, so that the first step anyone takes compiles nothing.
    if (!settles || !this.met) this.draw(r, this.composite, to);
    if (settles || !this.met) this.drawSettled(r, f, to);
    this.met = true;
  }

  private drawSettled(r: THREE.WebGLRenderer, f: PostFrame, to: THREE.WebGLRenderTarget | null): void {
    if (this.picture?.width !== f.width || this.picture.height !== f.height) {
      this.picture?.dispose();
      this.picture = new THREE.WebGLRenderTarget(f.width, f.height, { depthBuffer: false });
    }
    this.draw(r, this.composite, this.picture);
    const u = this.settle.material.uniforms;
    u.tFrom!.value = this.picture.texture;
    u.texel!.value.set(1 / f.width, 1 / f.height);
    u.slip!.value.copy(f.slip);
    u.tilt!.value = f.tilt ? f.height / 1000 : 0;
    this.draw(r, this.settle, to);
  }

  dispose(): void {
    this.ao?.dispose();
    this.aoRaw?.dispose();
    this.picture?.dispose();
    this.waves?.dispose();
    for (const t of [...this.downs, ...this.ups]) t.dispose();
    this.plane.dispose();
    for (const q of [this.composite, this.aoQuad, this.blurQuad, this.down, this.up, this.settle])
      q.material.dispose();
  }
}
