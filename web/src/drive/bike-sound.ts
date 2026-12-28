/**
 * What goes on two wheels, as it sounds (`sound.ts` has the cars): an engine is the beat its cylinders fire in, drawn as
 * one wave, through a pipe that rings at notes of its own. A bycykel has a chain, two tyres and a freewheel. People hear
 * these all day, so nothing in them is sharper than it has to be: the moped's engine fires no faster than a low hum.
 */
import type { CarModel } from "@tokenmaxxing/core/cars.ts";
import { clamp } from "hanzio";
import { approach } from "../render3d/people/motion.ts";
import { chain, filter, type Heard, noise, type Voice, valve } from "./voice.ts";

/** When in its round each of some knocks comes (0 to 1), and how hard: no two are quite alike. */
type Beat = readonly (readonly [at: number, hard: number])[];

const waves = new Map<string, PeriodicWave>();

/** Something that knocks to `beat`, round and round. `soft`: the harmonic from which each knock is rounded off. */
function knocking(
  c: BaseAudioContext,
  name: string,
  beat: Beat,
  harmonics: number,
  soft: number,
): OscillatorNode {
  let wave = waves.get(name);
  if (!wave) {
    const real = new Float32Array(harmonics + 1);
    const imag = new Float32Array(harmonics + 1);
    for (let k = 1; k <= harmonics; k++)
      for (const [at, hard] of beat) {
        const turn = 2 * Math.PI * k * at;
        real[k]! += (hard * Math.cos(turn)) / (1 + k / soft);
        imag[k]! += (hard * Math.sin(turn)) / (1 + k / soft);
      }
    wave = c.createPeriodicWave(real, imag);
    waves.set(name, wave);
  }
  const osc = c.createOscillator();
  osc.setPeriodicWave(wave);
  return osc;
}

/** How fast it is gaining speed, smoothed: whether somebody else has the gas open is only seen by this. */
class Gain {
  at = 0;
  private speed: number | null = null;
  private t = 0;

  /** The audio clock may stand still from one frame to the next. */
  read(speed: number, t: number): number {
    const dt = t - this.t;
    if (this.speed !== null && dt <= 0) return this.at;
    if (this.speed !== null) this.at = approach(this.at, (speed - this.speed) / dt, dt * 1000, GAIN_MS);
    this.speed = speed;
    this.t = t;
    return this.at;
  }
}
const GAIN_MS = 120;
/** Losing speed faster than this (tiles a second, every second), the gas is shut, or the pedals still. */
const LETS_GO = -0.7;
/** Whether it is being driven on, by gas or by feet. Backwards one walks it. */
const isDriven = (now: Heard, gain: number): boolean =>
  !now.braking && now.speed > -0.2 && (now.gas === null ? now.speed > 0.3 && gain > LETS_GO : now.gas > 0.05);

// MARK: Engines

interface Engine {
  beat: Beat;
  /** Rounds a second of the beat, idling and flat out. */
  idles: number;
  most: number;
  /** The top of each gear, as a share of its top speed. */
  gears: readonly number[];
  /** The pipe: below this nothing comes out, and where it rings, how sharply and how much (dB). */
  low: number;
  rings: readonly (readonly [hz: number, q: number, db: number])[];
  /** Above this nothing comes out: idling, what revs add, and what the gas adds. */
  high: readonly [idle: number, revs: number, gas: number];
  /** How loud: idling, what revs add, and what pulling adds. */
  level: readonly [idle: number, revs: number, gas: number];
  /** How unevenly it idles, a share of its beat. */
  uneven: number;
}

export const ENGINES: Record<string, Engine> = {
  // One small cylinder that fires every other time as hard, and a clutch that thinks for itself.
  maxxi: {
    beat: [
      [0, 1],
      [0.5, 0.66],
    ],
    idles: 11,
    most: 52,
    gears: [1.05],
    low: 130,
    rings: [
      [390, 1.6, 8],
      [900, 1.2, 3],
    ],
    high: [700, 500, 450],
    level: [0.11, 0.07, 0.13],
    uneven: 0.05,
  },
  // Two big ones that go up and down together, and never quite agree.
  commando: {
    beat: [
      [0, 1],
      [0.512, 0.74],
    ],
    idles: 7.6,
    most: 50,
    gears: [0.36, 0.62, 0.85, 1.14],
    low: 45,
    rings: [
      [92, 1.1, 7],
      [235, 1.4, 6],
    ],
    high: [330, 420, 520],
    level: [0.2, 0.09, 0.26],
    uneven: 0.045,
  },
  // Four in a row: a growl that turns into a scream.
  r1: {
    beat: [
      [0, 1],
      [0.25, 0.9],
      [0.5, 0.96],
      [0.75, 0.84],
    ],
    idles: 11.5,
    most: 126,
    gears: [0.34, 0.6, 0.84, 1.3],
    low: 70,
    rings: [
      [210, 1.1, 5],
      [980, 1.3, 5],
    ],
    high: [480, 1300, 900],
    level: [0.13, 0.05, 0.13],
    uneven: 0.02,
  },
};

const HARMONICS = 256;
const SOFT = 26;
/** It holds a gear on the way down until its top would be this share of its revs. */
const DOWN_AT = 0.68;
/** The gas is shut this long as it changes gear, seconds. */
const SHIFT_S = 0.07;
/** Pulling away, the clutch slips: so many of its revs before it has any speed. */
const SLIPS = 0.42;
/** What it still pulls with at a steady speed, of all it has. */
const STEADY = 0.35;

function engine(c: BaseAudioContext, to: AudioNode, model: CarModel): Voice {
  const e = ENGINES[model.id]!;
  const beat = knocking(c, model.id, e.beat, HARMONICS, SOFT);
  beat.frequency.value = e.idles;
  const pipe = filter(c, "lowpass", e.high[0]);
  const out = valve(c);
  chain(
    out,
    beat,
    filter(c, "highpass", e.low),
    ...e.rings.map(([hz, q, db]) => filter(c, "peaking", hz, q, db)),
    pipe,
  );
  // Each knock blows a little air with it.
  const air = noise(c);
  const puffs = valve(c);
  const puff = c.createGain();
  puff.gain.value = 0.5;
  beat.connect(puff).connect(puffs.gain);
  chain(pipe, air, filter(c, "bandpass", e.rings.at(-1)![0], 0.6), puffs);
  out.connect(to);
  const tyre = rubber(c, to, 1350, 0.15);
  for (const s of [beat, air]) s.start();

  const gain = new Gain();
  let gear = 0;
  let shiftedAt = Number.NEGATIVE_INFINITY;
  return {
    set(now) {
      const t = c.currentTime;
      const speed = Math.abs(now.speed);
      const topOf = (g: number) => model.top * e.gears[g]!;
      const was = gear;
      while (gear < e.gears.length - 1 && speed > topOf(gear)) gear++;
      while (gear > 0 && speed < topOf(gear - 1) * DOWN_AT) gear--;
      if (gear > was) shiftedAt = t;
      const pulls = gain.read(speed, t);
      const isOpen = isDriven(now, pulls) && t - shiftedAt > SHIFT_S;
      const slips = isOpen ? SLIPS * (now.gas ?? 1) : 0;
      const revs = Math.min(1, Math.max(slips, speed / topOf(gear)));
      const gas = isOpen ? STEADY + (1 - STEADY) * clamp(pulls / (model.pull * 0.6), 0, 1) : 0;
      const hunts = 1 + e.uneven * (1.12 - revs) * Math.sin(t * 5.1) * Math.sin(t * 1.9);
      beat.frequency.setTargetAtTime((e.idles + (e.most - e.idles) * revs) * hunts, t, 0.045);
      const sum = ([idle, byRevs, byGas]: Engine["high"]) => idle + byRevs * revs + byGas * gas;
      pipe.frequency.setTargetAtTime(sum(e.high), t, 0.06);
      out.gain.setTargetAtTime(sum(e.level) * now.loud, t, 0.07);
      tyre.set(now);
    },
    stop() {
      const t = c.currentTime;
      out.gain.setTargetAtTime(0, t, 0.08);
      tyre.stop();
      for (const s of [beat, air]) s.stop(t + 0.6);
    },
  };
}

/** One tyre sliding. */
function rubber(c: BaseAudioContext, to: AudioNode, hz: number, level: number): Voice {
  const src = noise(c);
  const out = valve(c);
  chain(to, src, filter(c, "bandpass", hz, 3), out);
  src.start();
  return {
    set: ({ sliding, loud }) => out.gain.setTargetAtTime(sliding ? level * loud : 0, c.currentTime, 0.05),
    stop() {
      out.gain.setTargetAtTime(0, c.currentTime, 0.05);
      src.stop(c.currentTime + 0.4);
    },
  };
}

// MARK: A bycykel

/** Clicks of the freewheel, and pushes on the pedals, to a tile rolled: two of those as they go round (`bike3d-models.ts`). */
const CLICKS = 3.4;
const PUSHES = 2 / 4.2;
/** Two clicks to a round of the wave, which is as sharp as one can be made. */
const FREEWHEEL: Beat = [
  [0, 1],
  [0.5, 0.7],
];
const SHARP = 2047;

function pedals(c: BaseAudioContext, to: AudioNode, model: CarModel): Voice {
  const road = noise(c);
  const rolls = valve(c);
  chain(to, road, filter(c, "highpass", 90), filter(c, "lowpass", 480), rolls);
  // The chain runs louder with each push.
  const links = noise(c);
  const runs = valve(c);
  const pushed = c.createGain();
  pushed.gain.value = 0.65;
  const push = c.createOscillator();
  const by = c.createGain();
  by.gain.value = 0.35;
  push.connect(by).connect(pushed.gain);
  chain(to, links, filter(c, "bandpass", 1700, 1.1), pushed, runs);
  const wheel = knocking(c, model.id, FREEWHEEL, SHARP, SHARP);
  const ticks = valve(c);
  chain(to, wheel, filter(c, "bandpass", 2300, 2.2), ticks);
  const tyre = rubber(c, to, 900, 0.1);
  const all = [road, links, push, wheel];
  push.frequency.value = wheel.frequency.value = 1;
  for (const s of all) s.start();

  const gain = new Gain();
  return {
    set(now) {
      const t = c.currentTime;
      const speed = Math.max(0, now.speed);
      const fast = Math.min(1, speed / model.top);
      const isPedalled = isDriven(now, gain.read(speed, t));
      push.frequency.setTargetAtTime(speed * PUSHES, t, 0.1);
      wheel.frequency.setTargetAtTime((speed * CLICKS) / 2, t, 0.05);
      rolls.gain.setTargetAtTime(0.08 * fast * now.loud, t, 0.1);
      runs.gain.setTargetAtTime(isPedalled ? 0.042 * Math.sqrt(fast) * now.loud : 0, t, 0.08);
      ticks.gain.setTargetAtTime(!isPedalled && speed > 0.4 ? 0.9 * now.loud : 0, t, 0.03);
      tyre.set(now);
    },
    stop() {
      const t = c.currentTime;
      for (const g of [rolls, runs, ticks]) g.gain.setTargetAtTime(0, t, 0.06);
      tyre.stop();
      for (const s of all) s.stop(t + 0.5);
    },
  };
}

export const bikeVoice = (c: BaseAudioContext, to: AudioNode, model: CarModel): Voice =>
  model.build === "bicycle" ? pedals(c, to, model) : engine(c, to, model);

// MARK: The bell

/** What a struck bell is made of: how high over its note, how loud, and how long it rings (seconds). */
const PARTIALS = [
  [1, 1, 0.24],
  [1.007, 0.6, 0.28],
  [2.74, 0.32, 0.09],
  [5.2, 0.12, 0.035],
] as const;
/** The two strokes of a thumb, seconds apart. */
const STROKES = [
  [0, 1],
  [0.15, 0.75],
] as const;

/** Each bycykel's own note: two in one rack are told apart. */
export const bellOf = (id: number): number => 1750 + ((id * 3) % 7) * 65;

export function ding(c: BaseAudioContext, to: AudioNode, id: number, level: number): void {
  for (const [after, hard] of STROKES)
    for (const [over, share, rings] of PARTIALS) {
      const t = c.currentTime + after;
      const osc = c.createOscillator();
      osc.frequency.value = bellOf(id) * over;
      const g = valve(c);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * hard * share, t + 0.002);
      g.gain.setTargetAtTime(0, t + 0.002, rings);
      osc.connect(g).connect(to);
      osc.start(t);
      osc.stop(t + rings * 7);
    }
}
