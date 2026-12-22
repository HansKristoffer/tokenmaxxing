/**
 * The materials the ground, walls and floors are made of: turf, gravel, field stones, sand, soil, rock, boards,
 * plaster, brick, roof tile, wood grain, dressed stone, weatherboard and cloth. Each is a layer of one tileable texture array, worked out by a shader the first time a
 * renderer needs them, so the game still ships no pictures. Colour is stored as a tint round middle grey (a surface
 * brings its own paint), and height in alpha, which gives the light something to catch on.
 */
import * as THREE from "three";

/** The layers, in order. */
export const LAYER = {
  turf: 0,
  gravel: 1,
  cobble: 2,
  sand: 3,
  soil: 4,
  rock: 5,
  boards: 6,
  plaster: 7,
  brick: 8,
  tile: 9,
  grain: 10,
  stone: 11,
  clap: 12,
  weave: 13,
} as const;
const LAYERS = Object.keys(LAYER).length;
/** Edge of a layer in pixels, and how many world units it covers before it repeats. */
const SIZE = 512;
export const SURFACE_SPAN = 4;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
varying vec2 vUv;
uniform int uLayer;
float h1(vec2 p, float k) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + k * 0.137);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 wrap(vec2 c, vec2 n) { return mod(c, n); }
// Noise that repeats every n cells.
float vn(vec2 p, vec2 n, float k) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = h1(wrap(i, n), k);
  float b = h1(wrap(i + vec2(1.0, 0.0), n), k);
  float c = h1(wrap(i + vec2(0.0, 1.0), n), k);
  float d = h1(wrap(i + vec2(1.0), n), k);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 uv, vec2 n, float k) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vn(uv * n, n, k + float(i)); n *= 2.0; a *= 0.5; }
  return s / 0.97;
}
// The two nearest of a grid's jittered points: how deep inside its cell a point is, and which cell.
vec4 stones(vec2 uv, vec2 n, float jitter, float k) {
  vec2 p = uv * n;
  vec2 i = floor(p);
  float d1 = 9.0;
  float d2 = 9.0;
  vec2 id = vec2(0.0);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 c = i + vec2(float(x), float(y));
    vec2 w = wrap(c, n);
    vec2 at = c + 0.5 + (vec2(h1(w, k), h1(w, k + 5.0)) - 0.5) * jitter;
    vec2 to = p - at;
    // Each stone is its own oval.
    float turn = h1(w, k + 9.0) * 3.1416;
    float cs = cos(turn);
    float sn = sin(turn);
    to = vec2(to.x * cs + to.y * sn, (-to.x * sn + to.y * cs) * (1.0 + 0.55 * h1(w, k + 2.0)));
    float d = length(to) * (0.86 + 0.34 * h1(w, k + 7.0));
    if (d < d1) { d2 = d1; d1 = d; id = w; } else if (d < d2) d2 = d;
  }
  return vec4(d1, d2 - d1, id);
}
// A blade of grass seen from above, lying anyhow.
float blades(vec2 uv, vec2 n, float k) {
  vec2 p = uv * n;
  vec2 i = floor(p);
  float best = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(float(x), float(y));
    vec2 w = wrap(c, n);
    vec2 to = p - (c + vec2(h1(w, k), h1(w, k + 3.0)));
    float a = h1(w, k + 6.0) * 6.283;
    vec2 dir = vec2(cos(a), sin(a));
    float along = dot(to, dir);
    float side = abs(dot(to, vec2(-dir.y, dir.x)));
    float len = 0.75;
    float inside = step(0.0, along) * step(along, len) * smoothstep(0.11 * (1.0 - along / len), 0.0, side - 0.02);
    best = max(best, inside * (0.35 + 0.65 * along / len) * (0.5 + 0.5 * h1(w, k + 8.0)));
  }
  return best;
}
const float GREY = 0.5;

void main() {
  vec2 uv = vUv;
  vec3 c = vec3(GREY);
  float h = 0.5;
  if (uLayer == 0) { // turf
    float b = max(blades(uv, vec2(46.0), 1.0), max(blades(uv + 0.37, vec2(58.0), 2.0), blades(uv + 0.71, vec2(38.0), 3.0)));
    float f = fbm(uv, vec2(6.0), 4.0);
    h = 0.25 + 0.6 * b;
    c = vec3(GREY) * (0.62 + 0.52 * b + (f - 0.5) * 0.35);
    c = mix(c, c * vec3(1.18, 1.05, 0.72), smoothstep(0.55, 0.8, fbm(uv + 0.3, vec2(9.0), 5.0)) * 0.5);
  } else if (uLayer == 1) { // gravel: trodden sandy dirt with small stones in it
    float f = fbm(uv, vec2(7.0), 11.0);
    float g = fbm(uv, vec2(48.0), 12.0);
    c = vec3(0.53, 0.50, 0.45) * (0.86 + f * 0.18 + (g - 0.5) * 0.22);
    h = 0.42 + (f - 0.5) * 0.14 + (g - 0.5) * 0.12;
    for (int k = 0; k < 2; k++) {
      vec2 n = k == 0 ? vec2(17.0) : vec2(41.0);
      vec4 s = stones(uv + float(k) * 0.31, n, 0.95, 20.0 + float(k) * 7.0);
      float r = h1(s.zw, 31.0 + float(k));
      // Knocked about, not turned on a lathe.
      s.x += (fbm(uv + 0.17, vec2(52.0), 37.0) - 0.5) * 0.16;
      float size = k == 0 ? 0.24 + 0.16 * r : 0.27 + 0.16 * r;
      float keep = step(k == 0 ? 0.66 : 0.52, h1(s.zw, 33.0 + float(k)));
      float in1 = smoothstep(size, size * 0.72, s.x) * keep;
      float round1 = 1.0 - s.x * s.x / (size * size);
      vec3 tone = mix(vec3(0.60, 0.56, 0.50), mix(vec3(0.46, 0.48, 0.52), vec3(0.62, 0.47, 0.41), step(0.6, r)), step(0.35, r));
      tone *= 0.84 + 0.34 * h1(s.zw, 35.0);
      c = mix(c * mix(1.0, 0.80, keep * smoothstep(size * 1.16, size, s.x)), tone, in1);
      h = mix(h, 0.56 + 0.3 * round1, in1);
    }
  } else if (uLayer == 2) { // rounded field stones set in sand
    vec4 s = stones(uv, vec2(15.0), 0.62, 41.0);
    float r = h1(s.zw, 42.0);
    float q = h1(s.zw, 43.0);
    float edge = smoothstep(0.05, 0.22, s.y);
    float dome = smoothstep(0.02, 0.5, s.y);
    float f = fbm(uv, vec2(24.0), 44.0);
    vec3 tone = vec3(0.50, 0.49, 0.48);
    tone = mix(tone, vec3(0.42, 0.45, 0.50), step(0.45, r));
    tone = mix(tone, vec3(0.60, 0.48, 0.44), step(0.70, r));
    tone = mix(tone, vec3(0.62, 0.57, 0.49), step(0.84, r));
    tone *= 0.82 + 0.36 * q + (f - 0.5) * 0.25;
    vec3 joint = vec3(0.45, 0.40, 0.33) * (0.72 + 0.4 * f);
    c = mix(joint, tone, edge);
    h = mix(0.22 + 0.1 * f, 0.52 + 0.42 * dome, edge);
  } else if (uLayer == 3) { // sand, combed by the water
    float f = fbm(uv, vec2(5.0), 51.0);
    float g = vn(uv * 180.0, vec2(180.0), 52.0);
    float wave = sin((uv.y * 22.0 + fbm(uv, vec2(4.0), 53.0) * 1.9) * 6.28318) * 0.5 + 0.5;
    c = vec3(0.535, 0.50, 0.44) * (0.88 + 0.16 * f + 0.10 * (g - 0.5) + 0.05 * wave);
    h = 0.35 + 0.22 * wave + 0.16 * f;
    vec4 s = stones(uv, vec2(13.0), 0.95, 54.0);
    float r = h1(s.zw, 55.0);
    float in1 = smoothstep(0.17, 0.12, s.x) * step(0.82, r);
    c = mix(c, mix(vec3(0.68, 0.62, 0.58), vec3(0.40, 0.42, 0.46), h1(s.zw, 56.0)), in1);
    h = mix(h, 0.75, in1);
  } else if (uLayer == 4) { // turned soil
    float f = fbm(uv, vec2(12.0), 61.0);
    vec4 s = stones(uv, vec2(30.0), 0.9, 62.0);
    float clod = smoothstep(0.42, 0.1, s.x) * h1(s.zw, 63.0);
    c = vec3(0.5, 0.46, 0.42) * (0.62 + 0.45 * f + 0.4 * clod);
    h = 0.25 + 0.3 * f + 0.4 * clod;
  } else if (uLayer == 5) { // weathered rock
    float f = fbm(uv, vec2(5.0), 71.0);
    float g = fbm(uv + f * 0.16, vec2(14.0), 72.0);
    vec4 s = stones(uv + (f - 0.5) * 0.10, vec2(6.0), 0.9, 73.0);
    float crack = smoothstep(0.0, 0.07, s.y);
    c = vec3(0.50, 0.49, 0.47) * (0.70 + 0.5 * g) * (0.88 + 0.24 * h1(s.zw, 74.0)) * mix(0.62, 1.0, crack);
    h = (0.35 + 0.4 * g + 0.2 * h1(s.zw, 75.0)) * mix(0.4, 1.0, crack);
  } else if (uLayer == 6) { // boards, along u
    float rows = 16.0;
    float row = floor(uv.y * rows);
    float v = fract(uv.y * rows);
    float shift = h1(vec2(row, 3.0), 81.0);
    float x = uv.x * 2.0 + shift;
    float board = mod(floor(x), 2.0) + row * 7.0;
    float u = fract(x);
    float r = h1(vec2(board, row), 82.0);
    float grain = fbm(vec2(uv.x, uv.y + r * 0.21), vec2(5.0, 120.0), 83.0);
    float knots = smoothstep(0.62, 0.9, vn(vec2(uv.x * 9.0 + r * 5.0, uv.y * 42.0), vec2(9.0, 42.0), 84.0));
    float gap = min(min(v, 1.0 - v) / 0.055, min(u, 1.0 - u) / 0.006);
    float in1 = smoothstep(0.35, 1.0, gap);
    c = vec3(0.505, 0.49, 0.47) * (0.80 + 0.30 * r + (grain - 0.5) * 0.5 - knots * 0.16);
    c = mix(c * 0.38, c, in1);
    h = mix(0.12, 0.62 + (grain - 0.5) * 0.22, in1);
  } else if (uLayer == 7) { // limewashed plaster
    float f = fbm(uv, vec2(4.0), 91.0);
    float g = fbm(uv, vec2(26.0), 92.0);
    c = vec3(GREY) * (0.93 + 0.12 * (f - 0.5) + 0.10 * (g - 0.5));
    h = 0.5 + (g - 0.5) * 0.5 + (f - 0.5) * 0.3;
  } else if (uLayer == 8) { // brick, in courses
    vec2 n = vec2(16.0, 48.0);
    vec2 p = uv * n;
    p.x += mod(floor(p.y), 2.0) * 0.5;
    vec2 id = wrap(floor(p), n);
    vec2 q = fract(p);
    float g = fbm(uv, vec2(60.0), 101.0);
    float r = h1(id, 102.0);
    float gap = min(min(q.x, 1.0 - q.x) * 3.0, min(q.y, 1.0 - q.y)) + (g - 0.5) * 0.05;
    float in1 = smoothstep(0.06, 0.13, gap);
    c = vec3(GREY) * (0.78 + 0.42 * r + (g - 0.5) * 0.3);
    c = mix(vec3(0.60, 0.585, 0.56), c, in1);
    h = mix(0.25, 0.62 + (g - 0.5) * 0.25 + (r - 0.5) * 0.1, in1);
  } else if (uLayer == 10) { // plain sawn wood, the grain along u
    float w = fbm(uv, vec2(3.0, 9.0), 121.0);
    float ring = sin((uv.y * 26.0 + w * 2.6 + fbm(uv, vec2(2.0, 4.0), 122.0) * 3.0) * 6.28318) * 0.5 + 0.5;
    float fibre = fbm(uv, vec2(9.0, 170.0), 123.0);
    vec4 s = stones(vec2(uv.x, uv.y), vec2(5.0, 11.0), 0.9, 124.0);
    float knot = smoothstep(0.20, 0.05, s.x) * step(0.80, h1(s.zw, 125.0));
    c = vec3(GREY) * (0.86 + 0.13 * ring + (fibre - 0.5) * 0.42) * (1.0 - knot * 0.42);
    h = 0.5 + 0.18 * ring + (fibre - 0.5) * 0.45 - knot * 0.2;
  } else if (uLayer == 11) { // dressed stone: pitted, a little chipped, mossy in its hollows
    float f = fbm(uv, vec2(6.0), 131.0);
    float g = fbm(uv, vec2(40.0), 132.0);
    float pit = smoothstep(0.62, 0.78, vn(uv * 64.0, vec2(64.0), 133.0));
    c = vec3(GREY) * (0.96 + 0.22 * (f - 0.5) + 0.16 * (g - 0.5) - pit * 0.08);
    h = 0.6 + (g - 0.5) * 0.20 - pit * 0.16 + (f - 0.5) * 0.12;
  } else if (uLayer == 12) { // weatherboard: painted planks lapped one over the next, v up the wall
    float rows = 22.0;
    float row = floor(uv.y * rows);
    float v = fract(uv.y * rows);
    float r = h1(vec2(row, 5.0), 141.0);
    float g = fbm(vec2(uv.x, uv.y), vec2(7.0, 130.0), 142.0);
    c = vec3(GREY) * (0.965 + 0.05 * (r - 0.5) + 0.10 * (g - 0.5));
    // Each board's foot stands proud and shades the top of the one below.
    c *= mix(0.72, 1.0, smoothstep(1.0, 0.80, v)) * (1.0 + 0.05 * smoothstep(0.12, 0.0, v));
    h = (1.0 - v) * 0.9 + (g - 0.5) * 0.08;
  } else if (uLayer == 13) { // woven cloth
    vec2 p = uv * 96.0;
    vec2 q = fract(p) - 0.5;
    bool over = mod(floor(p.x) + floor(p.y), 2.0) > 0.5;
    float t = over ? 1.0 - q.y * q.y * 3.4 : 1.0 - q.x * q.x * 3.4;
    float f = fbm(uv, vec2(7.0), 151.0);
    c = vec3(GREY) * (0.80 + 0.22 * t + (f - 0.5) * 0.16);
    h = 0.3 + 0.5 * t;
  } else { // clay roof tiles: overlapping rows, v runs up the slope
    vec2 n = vec2(16.0, 12.0);
    vec2 p = uv * n;
    p.x += mod(floor(p.y), 2.0) * 0.5;
    vec2 id = wrap(floor(p), n);
    vec2 q = fract(p);
    float r = h1(id, 111.0);
    float g = fbm(uv, vec2(40.0), 112.0);
    float bow = 1.0 - pow(abs(q.x - 0.5) * 2.0, 3.0);
    float lip = q.y + (0.5 - abs(q.x - 0.5)) * 0.10 - 0.05 + (r - 0.5) * 0.05;
    float side = smoothstep(0.0, 0.07, min(q.x, 1.0 - q.x));
    c = vec3(GREY) * (0.80 + 0.34 * r + (g - 0.5) * 0.28);
    // The course above throws its shade on the top of this one.
    c *= mix(0.55, 1.0, smoothstep(1.0, 0.78, lip)) * mix(0.62, 1.0, side);
    c *= 1.0 + 0.18 * smoothstep(0.10, 0.02, q.y);
    h = (1.0 - q.y) * 0.75 * mix(0.6, 1.0, side) + bow * 0.2;
  }
  gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), clamp(h, 0.0, 1.0));
}`;

/** What lit materials read: the array, once the frame's renderer has made it. */
export const SURFACES = { value: null as THREE.Texture | null };

const made = new WeakMap<THREE.WebGLRenderer, THREE.WebGLArrayRenderTarget>();

/** Makes the materials for `r` (once) and points `SURFACES` at them. */
export function bindSurfaces(r: THREE.WebGLRenderer): void {
  let t = made.get(r);
  if (!t) {
    t = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, LAYERS, {
      depthBuffer: false,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
    });
    t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping;
    t.texture.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uLayer: { value: 0 } },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    const cam = new THREE.Camera();
    const before = r.getRenderTarget();
    for (let i = 0; i < LAYERS; i++) {
      mat.uniforms.uLayer!.value = i;
      r.setRenderTarget(t, i);
      r.render(quad, cam);
    }
    r.setRenderTarget(before);
    quad.geometry.dispose();
    mat.dispose();
    made.set(r, t);
  }
  SURFACES.value = t.texture;
}

export function dropSurfaces(r: THREE.WebGLRenderer): void {
  made.get(r)?.dispose();
  made.delete(r);
}

/** For lit materials (`shade.ts` declares `uSurfaces`) that read the layers themselves: `surfaceOf(world xz, layer)` gives the tint (1 is as painted) and the height. */
export const SURFACE_GLSL = /* glsl */ `
// 'dx' and 'dy' are how far p moves from one pixel to the next: worked out outside every branch this is read in, where a
// GPU could get it wrong at the edges.
vec4 surfaceOf(vec2 p, float layer, vec2 dx, vec2 dy) {
  const float per = ${(1 / SURFACE_SPAN).toFixed(6)};
  vec4 t = textureGrad(uSurfaces, vec3(p * per, layer), dx * per, dy * per);
  return vec4(t.rgb * t.rgb * 2.0, t.a);
}
// The height's slope at p: how far a surface leans, in units of height per unit across.
vec2 surfaceLean(vec2 p, float layer, float h, vec2 dx, vec2 dy) {
  const float per = ${(1 / SURFACE_SPAN).toFixed(6)};
  const float e = ${(SURFACE_SPAN / SIZE).toFixed(6)} * 1.5;
  return vec2(textureGrad(uSurfaces, vec3((p + vec2(e, 0.0)) * per, layer), dx * per, dy * per).a - h,
    textureGrad(uSurfaces, vec3((p + vec2(0.0, e)) * per, layer), dx * per, dy * per).a - h);
}`;
