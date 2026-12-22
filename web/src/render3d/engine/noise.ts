/** One small tileable picture of noise that clouds, wind, water and the ground's materials all read. */
import * as THREE from "three";

export const NOISE_SIZE = 256;

/** Value noise that repeats every `period` cells across the picture. */
function layer(period: number, seed: number): (x: number, y: number) => number {
  const g = new Float32Array(period * period);
  let s = seed >>> 0;
  for (let i = 0; i < g.length; i++) {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    g[i] = ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  }
  return (x, y) => {
    const u = (x / NOISE_SIZE) * period;
    const v = (y / NOISE_SIZE) * period;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const f = u - i;
    const h = v - j;
    const a = f * f * (3 - 2 * f);
    const b = h * h * (3 - 2 * h);
    const at = (p: number, q: number) => g[(q % period) * period + (p % period)]!;
    return (
      (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
    );
  };
}

/** Distance to the nearest of a grid's jittered points, 0 to 1: cells, for caustics and foam. */
function cells(period: number, seed: number): (x: number, y: number) => number {
  const px = layer(period, seed);
  const pts: [number, number][] = [];
  for (let j = 0; j < period; j++)
    for (let i = 0; i < period; i++) {
      const c = NOISE_SIZE / period;
      pts.push([i + px(i * c, j * c), j + px(j * c, (i * c + NOISE_SIZE / 2) % NOISE_SIZE)]);
    }
  return (x, y) => {
    const u = (x / NOISE_SIZE) * period;
    const v = (y / NOISE_SIZE) * period;
    const i = Math.floor(u);
    const j = Math.floor(v);
    let best = 9;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const p = pts[((j + dj + period) % period) * period + ((i + di + period) % period)]!;
        const dx = p[0] + (i + di < 0 ? -period : i + di >= period ? period : 0) - u;
        const dy = p[1] + (j + dj < 0 ? -period : j + dj >= period ? period : 0) - v;
        best = Math.min(best, dx * dx + dy * dy);
      }
    return Math.min(1, Math.sqrt(best));
  };
}

let shared: THREE.DataTexture | null = null;

/**
 * Red: broad drifts (clouds, meadows). Green: finer grain. Blue: cells. Alpha: a stretched, choppy layer for ripples.
 * Tiles in both directions, mipmapped.
 */
export function noiseTexture(): THREE.DataTexture {
  if (shared) return shared;
  const sum = (periods: number[], seed: number) => {
    const ls = periods.map((p, i) => layer(p, seed + i * 101));
    const total = periods.reduce((a, _p, i) => a + 0.5 ** i, 0);
    return (x: number, y: number) => ls.reduce((a, l, i) => a + l(x, y) * 0.5 ** i, 0) / total;
  };
  const broad = sum([4, 8, 16, 32], 11);
  const fine = sum([16, 32, 64], 23);
  const cell = cells(12, 37);
  const chop = sum([8, 16, 32, 64], 53);
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  // Stretch each channel to the full range: summed noise bunches up round its middle.
  const spread = (v: number, lo: number, hi: number) =>
    Math.max(0, Math.min(255, Math.round(((v - lo) / (hi - lo)) * 255)));
  for (let y = 0; y < NOISE_SIZE; y++)
    for (let x = 0; x < NOISE_SIZE; x++) {
      const o = (y * NOISE_SIZE + x) * 4;
      data[o] = spread(broad(x, y), 0.18, 0.82);
      data[o + 1] = spread(fine(x, y), 0.16, 0.84);
      data[o + 2] = spread(cell(x, y), 0, 0.95);
      data[o + 3] = spread(chop(x, y), 0.18, 0.82);
    }
  const t = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.userData.shared = true;
  shared = t;
  return t;
}
