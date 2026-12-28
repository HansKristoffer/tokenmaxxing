/** Hears a list of notes without a browser: the same oscillators and envelopes as `game/thing-sounds.ts`, sample by sample. */
import type { Note } from "../src/game/thing-sounds.ts";

const HUSH = 0.0001;
const WAVES: Record<string, (phase: number) => number> = {
  sine: (p) => Math.sin(p * Math.PI * 2),
  triangle: (p) => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5),
  sawtooth: (p) => 2 * (p % 1) - 1,
  square: (p) => (p % 1 < 0.5 ? 1 : -1),
};

/** Mixes `notes` into `out`, `rate` samples a second, `from` seconds in and `gain` times as loud. */
export function hear(out: Float32Array, rate: number, notes: readonly Note[], from = 0, gain = 1): void {
  let seed = 7;
  const hiss = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed / 0x7fffffff) * 2 - 1;
  };
  for (const n of notes) {
    const parts = n.hz === undefined ? [[1, 1, 1] as const] : [[1, 1, 1] as const, ...(n.over ?? [])];
    for (const [times, share, long] of parts) {
      const secs = n.secs * long;
      const peak = (n.gain ?? 0.5) * share * gain;
      const up = Math.min(n.swell ?? 0.004, secs / 2);
      const first = Math.round((from + (n.after ?? 0)) * rate);
      const wave = WAVES[n.wave ?? "sine"]!;
      let phase = 0;
      let [low, band] = [0, 0];
      for (let i = 0; i < secs * rate && first + i < out.length; i++) {
        const t = i / rate;
        const hold = n.held ? Math.max(up, secs - 0.06) : up;
        const env = t < up ? t / up : t < hold ? 1 : (HUSH / peak) ** ((t - hold) / (secs - hold));
        const bent = (n.slide ?? 1) ** (t / secs);
        let x: number;
        if (n.hz === undefined) {
          // A band-pass, near enough: a state-variable filter round the note's pitch.
          const f = 2 * Math.sin((Math.PI * Math.min((n.round ?? 1200) * bent, rate / 7)) / rate);
          const high = hiss() - low - band / (n.narrow ?? 1);
          band += f * high;
          low += f * band;
          x = band / (n.narrow ?? 1);
        } else {
          phase += (n.hz * times * bent) / rate;
          x = wave(phase);
        }
        out[first + i]! += x * env * peak;
      }
    }
  }
}
