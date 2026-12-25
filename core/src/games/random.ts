/** Seeded randomness, so a match can be replayed and tested (mulberry32). */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small stable hash of a key (FNV-1a), to seed `random` with: the same day gives the same draw. */
export function seedOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A shuffled copy of `list` (Fisher-Yates), drawn with `rand`. */
export function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** An index into `weights`, drawn with one `rand()` in proportion to them; they need not add up to 1. */
export function weightedIndex(weights: readonly number[], rand: () => number): number {
  let roll = rand() * weights.reduce((a, b) => a + b, 0);
  const at = weights.findIndex((w) => {
    roll -= w;
    return roll < 0;
  });
  // Rounding can leave the roll past them all; the last one with any weight takes it.
  return at < 0 ? weights.findLastIndex((w) => w > 0) : at;
}

/** Deterministic noise in [0, 1) from three integers. */
export function noise(x: number, y: number, seed = 0): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + seed * 2147483647, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
