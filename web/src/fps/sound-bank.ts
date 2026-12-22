/**
 * Every sound of the shooter, made of noise and sine waves by arithmetic: no recordings. Each is worked out once, as a
 * list of samples, and played from then on. Pure, so a test can look at them (nothing silent, nothing clipped).
 */
import type { GunId } from "@tokenmaxxing/core/fps/guns.ts";

/** The same noise every time: a sound is the same on every machine. */
function noiseOf(seed: number): () => number {
  let s = seed * 7919 + 13;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return s / 2147483648;
  };
}

/** One sample a time, `i` seconds in, into a list as long as asked. */
function made(rate: number, secs: number, sample: (t: number) => number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * secs));
  for (let i = 0; i < out.length; i++) out[i] = sample(i / rate);
  return out;
}

/** A filter that lets through what is around `hz`, or below it. */
class Filter {
  private low = 0;
  private band = 0;
  constructor(
    private readonly rate: number,
    private readonly q = 0.9,
  ) {}
  run(x: number, hz: number): { low: number; band: number; high: number } {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, this.rate / 6.5)) / this.rate);
    // Twice a sample: steadier up high.
    let high = 0;
    for (let i = 0; i < 2; i++) {
      high = x - this.low - this.q * this.band;
      this.band += f * high * 0.5;
      this.low += f * this.band * 0.5;
    }
    return { low: this.low, band: this.band, high };
  }
}

const decay = (t: number, tau: number): number => (t < 0 ? 0 : Math.exp(-t / tau));
const sweep = (t: number, from: number, to: number, tau: number): number =>
  to + (from - to) * Math.exp(-t / tau);

/** To the same peak, with the last few milliseconds faded so nothing clicks as it ends. */
function finish(samples: Float32Array, peak: number, rate: number): Float32Array {
  let most = 0;
  for (const v of samples) most = Math.max(most, Math.abs(v));
  const k = most > 0 ? peak / most : 0;
  const fade = Math.floor(rate * 0.012);
  for (let i = 0; i < samples.length; i++) samples[i]! *= k * Math.min(1, (samples.length - i) / fade);
  return samples;
}

interface Bang {
  secs: number;
  /** The snap: how loud, and how long it takes to go (s). */
  crack: [number, number];
  /** The body: how loud, around which pitch it starts and ends, how long. */
  body: [number, number, number, number];
  /** The blow you feel: how loud, its pitch from and to, how long. */
  boom: [number, number, number, number];
  /** What the town throws back: how loud and how long. */
  tail: [number, number];
  /** The gun's own clockwork after it: when, and how loud. */
  clicks: [number, number][];
}

const BANGS: Record<Exclude<GunId, "knife">, Bang> = {
  pistol: {
    secs: 0.5,
    crack: [0.9, 0.0045],
    body: [1.1, 2100, 900, 0.032],
    boom: [0.9, 210, 75, 0.05],
    tail: [0.13, 0.1],
    clicks: [[0.045, 0.16]],
  },
  revolver: {
    secs: 1,
    crack: [1, 0.007],
    body: [1.2, 1500, 500, 0.06],
    boom: [1.5, 165, 48, 0.12],
    tail: [0.26, 0.22],
    clicks: [],
  },
  smg: {
    secs: 0.32,
    crack: [0.7, 0.0035],
    body: [1.1, 2500, 1200, 0.022],
    boom: [0.6, 230, 95, 0.032],
    tail: [0.09, 0.07],
    clicks: [[0.03, 0.14]],
  },
  shotgun: {
    secs: 1.25,
    crack: [0.9, 0.009],
    body: [1.5, 1000, 300, 0.085],
    boom: [1.7, 135, 40, 0.15],
    tail: [0.34, 0.24],
    // The pump: back, and forward.
    clicks: [
      [0.36, 0.3],
      [0.5, 0.36],
    ],
  },
  m4: {
    secs: 0.6,
    crack: [0.95, 0.005],
    body: [1.3, 1900, 650, 0.042],
    boom: [1.05, 185, 58, 0.07],
    tail: [0.19, 0.13],
    clicks: [[0.04, 0.18]],
  },
  sniper: {
    secs: 1.9,
    crack: [1.2, 0.011],
    body: [1.4, 1300, 280, 0.085],
    boom: [1.7, 130, 34, 0.2],
    tail: [0.42, 0.42],
    // The bolt: up and back, forward and down.
    clicks: [
      [0.52, 0.18],
      [0.66, 0.24],
      [0.9, 0.24],
      [1, 0.18],
    ],
  },
};

/** A bit of metal on metal, `t` seconds after it met. */
function clack(t: number, noise: number, hz = 2600): number {
  if (t < 0 || t > 0.09) return 0;
  return (
    noise * decay(t, 0.0035) * 0.9 +
    (Math.sin(t * hz * 6.283) * 0.4 + Math.sin(t * hz * 1.71 * 6.283) * 0.25) * decay(t, 0.012) +
    Math.sin(t * 420 * 6.283) * 0.5 * decay(t, 0.014)
  );
}

function bang(id: Exclude<GunId, "knife">, rate: number): Float32Array {
  const b = BANGS[id];
  const noise = noiseOf(id.length * 31 + b.secs * 100);
  const other = noiseOf(77);
  const [body, tail, echo] = [new Filter(rate, 0.7), new Filter(rate, 1.1), new Filter(rate, 1.2)];
  let phase = 0;
  const samples = made(rate, b.secs, (t) => {
    const n = noise();
    const m = other();
    const [bodyLoud, from, to, bodyLong] = b.body;
    const [boomLoud, hi, lo, boomLong] = b.boom;
    phase += (sweep(t, hi, lo, boomLong * 0.45) * Math.PI * 2) / rate;
    const near =
      n * b.crack[0] * decay(t, b.crack[1]) +
      body.run(n, sweep(t, from, to, bodyLong)).band * bodyLoud * 1.6 * decay(t, bodyLong) +
      Math.sin(phase) * boomLoud * decay(t, boomLong) * Math.min(1, t / 0.0015);
    // Off the houses: a wash that comes a moment later and darkens, with two walls you can tell apart.
    const [tailLoud, tailLong] = b.tail;
    const wash =
      tail.run(m, sweep(t, 2400, 380, tailLong)).low * tailLoud * decay(t, tailLong) * Math.min(1, t / 0.03) +
      echo.run(m, 900).low * tailLoud * 0.8 * (decay(t - 0.085, 0.03) + 0.6 * decay(t - 0.19, 0.045));
    let metal = 0;
    for (const [at, loud] of b.clicks) metal += clack(t - at, m) * loud;
    // Pushed into the rounding of a tanh: a gun is louder than any speaker.
    return Math.tanh(near * 1.7) * 0.86 + wash * 2 + metal;
  });
  return finish(samples, 0.95, rate);
}

/** Cloth and air: a blade going by. */
function whoosh(rate: number): Float32Array {
  const noise = noiseOf(5);
  const f = new Filter(rate, 0.5);
  return finish(
    made(
      rate,
      0.24,
      (t) =>
        f.run(noise(), 500 + 2600 * Math.sin(Math.min(1, t / 0.2) * Math.PI)).band *
        Math.sin(Math.min(1, t / 0.22) * Math.PI) ** 2,
    ),
    0.5,
    rate,
  );
}

function clicks(rate: number, secs: number, at: [number, number, number][]): Float32Array {
  const noise = noiseOf(at.length + 9);
  return finish(
    made(rate, secs, (t) => {
      const n = noise();
      return at.reduce((sum, [when, loud, hz]) => sum + clack(t - when, n, hz) * loud, 0);
    }),
    0.6,
    rate,
  );
}

/** A foot on `soft` ground (grass) or hard (paving). */
function step(rate: number, seed: number, soft: boolean): Float32Array {
  const noise = noiseOf(seed);
  const f = new Filter(rate, 1);
  return finish(
    made(rate, soft ? 0.16 : 0.12, (t) => {
      const n = noise();
      const scuff = f.run(n, soft ? 1300 + seed * 60 : 2100 + seed * 90).band;
      return soft
        ? scuff * (decay(t, 0.022) + 0.5 * decay(t - 0.035, 0.03)) +
            Math.sin(t * 90 * 6.283) * 0.35 * decay(t, 0.03)
        : scuff * decay(t, 0.012) * 1.4 + Math.sin(t * (150 + seed * 6) * 6.283) * 0.8 * decay(t, 0.018);
    }),
    0.5,
    rate,
  );
}

/** A bullet meeting something: a knock of its pitch, and its bits. */
function knock(rate: number, hz: number, ring: number, gritty: number): Float32Array {
  const noise = noiseOf(Math.round(hz));
  const f = new Filter(rate, 0.8);
  return finish(
    made(rate, 0.05 + ring * 4, (t) => {
      const n = noise();
      return (
        f.run(n, hz * 2.2).band * decay(t, 0.012) * gritty +
        Math.sin(t * hz * 6.283) * decay(t, ring) * 0.8 +
        Math.sin(t * hz * 2.76 * 6.283) * decay(t, ring * 0.6) * 0.3
      );
    }),
    0.45,
    rate,
  );
}

/** Notes, one after the other or on top of each other: [pitch, when, how long, how loud]. */
function chime(
  rate: number,
  secs: number,
  list: [number, number, number, number][],
  bright = 0.3,
): Float32Array {
  return finish(
    made(rate, secs, (t) =>
      list.reduce((sum, [hz, at, long, loud]) => {
        const s = t - at;
        if (s < 0) return sum;
        const wave =
          Math.sin(s * hz * 6.283) +
          bright * Math.sin(s * hz * 2.01 * 6.283) +
          bright * 0.5 * Math.sin(s * hz * 3.02 * 6.283);
        return sum + wave * decay(s, long) * loud * Math.min(1, s / 0.002);
      }, 0),
    ),
    0.6,
    rate,
  );
}

/** Something huge, from its chest: a growl that slides down, rough as gravel. */
function roar(rate: number): Float32Array {
  const noise = noiseOf(77);
  const [throat, air] = [new Filter(rate, 0.35), new Filter(rate, 0.7)];
  let at = 0;
  return finish(
    made(rate, 1.7, (t) => {
      const hz = sweep(t, 96, 44, 0.5) * (1 + 0.05 * Math.sin(t * 31));
      at += hz / rate;
      // A saw, torn at some twenty times a second.
      const saw = ((at % 1) * 2 - 1) * (0.6 + 0.4 * Math.sin(t * 23 * 6.283));
      const n = noise();
      const swell = Math.min(1, t / 0.12) * decay(t - 0.7, 0.32);
      return (
        (throat.run(saw + n * 0.35, 340 + 260 * Math.sin(Math.min(1, t / 0.5) * Math.PI)).low * 1.3 +
          air.run(n, 1100).band * 0.22) *
        (t < 0.7 ? Math.min(1, t / 0.12) : swell)
      );
    }),
    0.85,
    rate,
  );
}

/** A blow the ground gives way to: deep, with its rubble. */
function crash(rate: number, secs: number, hz: number, rubble: number): Float32Array {
  const noise = noiseOf(Math.round(hz * 3));
  const [low, bits] = [new Filter(rate, 0.8), new Filter(rate, 0.9)];
  let at = 0;
  return finish(
    made(rate, secs, (t) => {
      const n = noise();
      at += sweep(t, hz * 2.4, hz, 0.05) / rate;
      const boom = Math.sin(at * 6.283) * decay(t, secs * 0.22) * 1.5;
      const dirt = low.run(n, sweep(t, 900, 160, secs * 0.18)).low * decay(t, secs * 0.16) * 1.6;
      const stones =
        bits.run(n, 1700).band *
        rubble *
        decay(t - 0.05, secs * 0.24) *
        (0.5 + 0.5 * Math.sin(t * 71) * Math.sin(t * 173));
      return Math.tanh((boom + dirt) * 1.3) + (t > 0.05 ? stones : 0);
    }),
    0.9,
    rate,
  );
}

/** A charge let go: a tone that falls, or climbs, with a shimmer on it. */
function zap(rate: number, secs: number, from: number, to: number, rough: number): Float32Array {
  const noise = noiseOf(Math.round(from));
  let at = 0;
  return finish(
    made(rate, secs, (t) => {
      at += sweep(t, from, to, secs * 0.3) / rate;
      const tone =
        Math.sin(at * 6.283) + 0.4 * Math.sin(at * 2.01 * 6.283) + 0.25 * Math.sin(at * 3.5 * 6.283);
      return (tone + noise() * rough) * decay(t, secs * 0.28) * Math.min(1, t / 0.004);
    }),
    0.6,
    rate,
  );
}

/** What each sound is, by name: made the first time it is asked for. */
export const BANK = {
  knife: whoosh,
  pistol: (r) => bang("pistol", r),
  revolver: (r) => bang("revolver", r),
  smg: (r) => bang("smg", r),
  shotgun: (r) => bang("shotgun", r),
  m4: (r) => bang("m4", r),
  sniper: (r) => bang("sniper", r),
  dry: (r) => clicks(r, 0.1, [[0, 1, 3400]]),
  draw: (r) =>
    clicks(r, 0.3, [
      [0.03, 0.5, 2000],
      [0.17, 1, 2500],
    ]),
  magOut: (r) =>
    clicks(r, 0.2, [
      [0, 0.8, 2100],
      [0.06, 0.45, 1500],
    ]),
  magIn: (r) =>
    clicks(r, 0.2, [
      [0, 0.5, 1700],
      [0.05, 1.1, 1300],
    ]),
  bolt: (r) =>
    clicks(r, 0.25, [
      [0, 0.8, 2700],
      [0.09, 1.1, 2200],
    ]),
  shell: (r) =>
    clicks(r, 0.14, [
      [0, 0.6, 1900],
      [0.035, 0.7, 1500],
    ]),
  grass1: (r) => step(r, 1, true),
  grass2: (r) => step(r, 2, true),
  grass3: (r) => step(r, 3, true),
  stone1: (r) => step(r, 1, false),
  stone2: (r) => step(r, 2, false),
  stone3: (r) => step(r, 3, false),
  thud: (r) => knock(r, 95, 0.05, 0.8),
  onDirt: (r) => knock(r, 180, 0.018, 1.2),
  onStone: (r) => knock(r, 1150, 0.02, 1.1),
  onWood: (r) => knock(r, 430, 0.03, 0.8),
  onMetal: (r) => knock(r, 2300, 0.09, 0.6),
  /** You hit somebody: a tick you hear through your own gun. */
  hit: (r) =>
    chime(
      r,
      0.08,
      [
        [1650, 0, 0.012, 1],
        [2480, 0, 0.009, 0.6],
      ],
      0.5,
    ),
  /** In the head: it rings. */
  head: (r) =>
    chime(
      r,
      0.45,
      [
        [2093, 0, 0.09, 1],
        [3136, 0.002, 0.07, 0.6],
        [5274, 0.002, 0.04, 0.3],
      ],
      0.2,
    ),
  /** Down: a coin's two notes. */
  kill: (r) =>
    chime(
      r,
      0.7,
      [
        [988, 0, 0.05, 0.9],
        [1319, 0.075, 0.18, 1],
      ],
      0.35,
    ),
  hurt: (r) => knock(r, 120, 0.05, 2.2),
  died: (r) =>
    chime(
      r,
      0.9,
      [
        [294, 0, 0.14, 1],
        [220, 0.13, 0.16, 1],
        [147, 0.28, 0.3, 1],
      ],
      0.6,
    ),
  back: (r) =>
    chime(
      r,
      0.7,
      [
        [392, 0, 0.1, 0.7],
        [587, 0.08, 0.22, 0.9],
      ],
      0.2,
    ),
  tick: (r) => chime(r, 0.12, [[880, 0, 0.03, 1]], 0.4),
  horn: (r) =>
    chime(
      r,
      1.6,
      [
        [196, 0, 0.5, 1],
        [294, 0, 0.5, 0.8],
        [392, 0.18, 0.55, 0.8],
      ],
      0.7,
    ),
  roar,
  slam: (r) => crash(r, 1.3, 38, 0.5),
  stomp: (r) => crash(r, 0.5, 46, 0.2),
  /** A throw of orbs, one robot's, and the end of one. */
  volley: (r) => zap(r, 0.55, 220, 640, 0.25),
  blaster: (r) => zap(r, 0.2, 1500, 420, 0.1),
  pop: (r) => zap(r, 0.22, 700, 110, 0.7),
  blink: (r) => zap(r, 0.7, 1900, 140, 0.2),
  scrap: (r) =>
    clicks(r, 0.5, [
      [0, 1, 900],
      [0.04, 0.8, 1700],
      [0.11, 0.6, 1300],
      [0.2, 0.5, 2300],
      [0.31, 0.3, 1900],
    ]),
  /** The town has done it. */
  fanfare: (r) =>
    chime(
      r,
      2.2,
      [
        [392, 0, 0.16, 0.8],
        [523, 0.13, 0.16, 0.8],
        [659, 0.26, 0.16, 0.9],
        [784, 0.4, 0.7, 1],
        [523, 0.4, 0.7, 0.6],
        [1047, 0.55, 0.8, 0.5],
      ],
      0.45,
    ),
  /** Your agent is done: two soft notes from outside the game, nothing like a gun. */
  done: (r) =>
    chime(
      r,
      1.3,
      [
        [659, 0, 0.2, 0.8],
        [988, 0.14, 0.42, 1],
      ],
      0.12,
    ),
  /** A knife round a finger, and one thrown open and shut. */
  spin: (r) =>
    clicks(r, 0.8, [
      [0.02, 0.35, 3600],
      [0.17, 0.4, 3900],
      [0.33, 0.45, 3700],
      [0.62, 1.1, 2500],
      [0.65, 0.5, 1700],
    ]),
  flip: (r) =>
    clicks(r, 1, [
      [0.03, 0.6, 3300],
      [0.14, 0.5, 4100],
      [0.28, 1, 2700],
      [0.44, 0.45, 3900],
      [0.55, 0.45, 3500],
      [0.72, 1.2, 2400],
      [0.75, 0.5, 3100],
    ]),
} satisfies Record<string, (rate: number) => Float32Array>;

export type SoundName = keyof typeof BANK;
