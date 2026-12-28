/**
 * The sounds of what stands about in town (`things.ts`), made in code as they are played: a sound is a list of notes, so a
 * bell, a grill and a whole tune are written the same way. They come from where the thing is, quieter with distance,
 * and follow the game's sound setting: muted is silent.
 */
import { hud } from "../store.ts";
import { audio, wakeOnInput } from "./jukebox.ts";
import { self, world } from "./world.ts";

export interface Note {
  /** Seconds from now that it starts; at once when left out. */
  after?: number;
  /** Seconds until it has rung out. */
  secs: number;
  /** 1 is a bell beside you. */
  gain?: number;
  /** Its pitch. Without one the note is a breath of noise. */
  hz?: number;
  /** The pitch it slides to, as a share of its own. */
  slide?: number;
  wave?: OscillatorType;
  /** What else rings when it is struck (`BRONZE`, `BAR`, `WOOD`). */
  over?: Overtones;
  /** Seconds it takes to swell; a knock when left out. */
  swell?: number;
  /** It holds its loudness until it ends, as a pipe does, and does not die away. */
  held?: boolean;
  /** Noise only: the pitch it is heard round, and how narrowly (1 is wide, 10 a whistle). */
  round?: number;
  narrow?: number;
}
/** Of each: how many times the note's pitch, how loud beside it, and how much of its time it rings. */
export type Overtones = readonly (readonly [times: number, loud: number, long: number])[];
/** A bell or a gong. The pair a hair apart beats, slowly. */
export const BRONZE: Overtones = [
  [1.003, 0.7, 1],
  [2, 0.45, 0.6],
  [2.4, 0.35, 0.45],
  [3, 0.22, 0.3],
  [4.5, 0.12, 0.18],
];
/** A bar of metal, struck in the middle. */
export const BAR: Overtones = [
  [2.76, 0.4, 0.35],
  [5.4, 0.18, 0.15],
];
/** Something of wood, knocked on. */
export const WOOD: Overtones = [
  [2.6, 0.5, 0.5],
  [4.1, 0.25, 0.3],
];

export interface Playing {
  /** Damps it, over this many seconds. */
  stop(fade?: number): void;
}

const LEVEL = 0.5;
/** Tiles at which a thing is half as loud, and past which it is not started, nor heard any more. */
const HALF = 7;
const REACH = 45;
/** Sounds at once at the most: one more, and the one with the least left to say goes. */
const VOICES = 48;
/** The softest a note is before it is over. */
const HUSH = 0.0001;

/** Makes a sound of one's own on the audio's clock, into `to`, from `start`: returns what to stop to end it early. */
export type Synth = (c: AudioContext, to: AudioNode, start: number) => readonly AudioScheduledSourceNode[];

interface Source {
  x: number;
  y: number;
  gain: GainNode;
  /** When the last of it has rung out, on the audio's clock. */
  ends: number;
  notes: readonly AudioScheduledSourceNode[];
}
const playing = new Set<Source>();
let bus: GainNode | null = null;
let hiss: AudioBuffer | null = null;
let isWaking = false;

/** How far over full the edge still rounds off, and does not cut. */
const HEADROOM = 6;
/** Where it begins to. */
const SOFT = 0.7;
/** A sample as it leaves for the speakers: itself, until it nears full, which it never reaches. */
export function softly(x: number): number {
  const loud = Math.abs(x);
  if (loud <= SOFT) return x;
  const left = 0.98 - SOFT;
  return Math.sign(x) * (SOFT + left * Math.tanh((loud - SOFT) / left));
}

const loudness = (far: number): number => 1 / (1 + (far / HALF) ** 1.8);
function farFrom({ x, y }: { x: number; y: number }): number {
  const me = self();
  return me && world.room === "town" ? Math.hypot(me.x + 0.5 - x, me.y + 0.5 - y) : Number.POSITIVE_INFINITY;
}

function out(c: AudioContext): GainNode {
  if (!bus) {
    bus = c.createGain();
    // Ten people at the instruments are pressed together, and what still stands out is rounded off, never clipped.
    const press = c.createDynamicsCompressor();
    press.threshold.value = -16;
    press.ratio.value = 4;
    const room = c.createGain();
    room.gain.value = 1 / HEADROOM;
    const edge = c.createWaveShaper();
    edge.curve = Float32Array.from({ length: 2049 }, (_, i) => softly((i / 1024 - 1) * HEADROOM));
    bus.connect(press).connect(room).connect(edge).connect(c.destination);
  }
  const { muted, volume } = hud.get().jukeSettings;
  bus.gain.value = muted ? 0 : volume * LEVEL;
  return bus;
}

function noise(c: AudioContext): AudioBufferSourceNode {
  if (!hiss) {
    hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = hiss;
  src.loop = true;
  return src;
}

/** One part of a note, on its way to `to`: a voice that swells or is struck, and is gone after `secs`. */
function part(
  c: AudioContext,
  to: AudioNode,
  src: AudioScheduledSourceNode,
  at: number,
  secs: number,
  n: Note,
  peak: number,
): void {
  const env = c.createGain();
  const up = Math.min(n.swell ?? 0.004, secs / 2);
  env.gain.setValueAtTime(HUSH, at);
  env.gain.linearRampToValueAtTime(peak, at + up);
  if (n.held) env.gain.setValueAtTime(peak, Math.max(at + up, at + secs - 0.06));
  env.gain.exponentialRampToValueAtTime(HUSH, at + secs);
  if (n.hz === undefined) {
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(n.round ?? 1200, at);
    if (n.slide) f.frequency.exponentialRampToValueAtTime((n.round ?? 1200) * n.slide, at + secs);
    f.Q.value = n.narrow ?? 1;
    src.connect(f).connect(env).connect(to);
  } else src.connect(env).connect(to);
  src.start(at);
  src.stop(at + secs + 0.05);
}

/**
 * Plays a synth of one's own, `secs` long, from (x, y), a point in town in tiles. Null when nobody would hear it. Keep
 * what it returns to damp or end it; it also ends when you leave town.
 */
export function soundAt(at: { x: number; y: number }, secs: number, synth: Synth): Playing | null {
  const { muted, volume } = hud.get().jukeSettings;
  const far = farFrom(at);
  if (muted || volume === 0 || far > REACH) return null;
  const c = audio();
  if (!c) return null;
  // Browsers keep audio asleep until a click or a key: this one is lost, and the next is heard.
  if (c.state !== "running") {
    if (!isWaking) wakeOnInput(c);
    isWaking = true;
    return null;
  }
  if (playing.size >= VOICES) {
    const left = (s: Source) => (s.ends - c.currentTime) * s.gain.gain.value;
    hush(
      [...playing].reduce((a, b) => (left(b) < left(a) ? b : a)),
      0.08,
    );
  }
  const gain = c.createGain();
  gain.gain.value = loudness(far);
  gain.connect(out(c));
  const source: Source = {
    x: at.x,
    y: at.y,
    gain,
    ends: c.currentTime + secs,
    notes: synth(c, gain, c.currentTime),
  };
  playing.add(source);
  return { stop: (fade = 0.15) => hush(source, fade) };
}

/** Plays these notes from (x, y), as `soundAt` does. */
export function playThing(at: { x: number; y: number }, notes: readonly Note[]): Playing | null {
  const secs = Math.max(0, ...notes.map((n) => (n.after ?? 0) + n.secs));
  return soundAt(at, secs, (c, to, now) =>
    notes.flatMap((n): AudioScheduledSourceNode[] => {
      const start = now + (n.after ?? 0);
      const loud = n.gain ?? 0.5;
      const { hz } = n;
      if (hz === undefined) {
        const src = noise(c);
        part(c, to, src, start, n.secs, n, loud);
        return [src];
      }
      return [[1, 1, 1] as const, ...(n.over ?? [])].map(([times, share, long]) => {
        const src = c.createOscillator();
        src.type = n.wave ?? "sine";
        src.frequency.setValueAtTime(hz * times, start);
        if (n.slide) src.frequency.exponentialRampToValueAtTime(hz * times * n.slide, start + n.secs * long);
        part(c, to, src, start, n.secs * long, n, loud * share);
        return src;
      });
    }),
  );
}

function hush(s: Source, fade: number): void {
  if (!playing.delete(s)) return;
  const now = s.gain.context.currentTime;
  s.gain.gain.setTargetAtTime(0, now, fade / 3);
  for (const n of s.notes) n.stop(now + fade * 2);
}

/** Once a frame: what is still ringing gets louder or quieter as you walk. */
export function hearThings(): void {
  if (!playing.size || !bus) return;
  const c = bus.context as AudioContext;
  out(c);
  for (const s of playing) {
    const far = farFrom(s);
    if (c.currentTime > s.ends + 0.1) playing.delete(s);
    else if (far > REACH) hush(s, 0.3);
    else s.gain.gain.setTargetAtTime(loudness(far), c.currentTime, 0.1);
  }
}
