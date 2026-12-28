/**
 * The cars' sounds, made in code as they are played: an engine by its revs and the gas (the electric one hums), tyres
 * sliding, a knock by how hard, a horn pitched for each model and a door. Other people's cars are quieter the farther
 * off. They follow the game's sound setting: muted is silent.
 */
import { CAR_MODELS, type CarModel } from "@tokenmaxxing/core/cars.ts";
import { audio } from "../game/jukebox.ts";
import { hud } from "../store.ts";
import type { ShownCar } from "./live.ts";

const LEVEL = 0.5;
/** Tiles at which a car is half as loud, and how many of the others are heard at once. */
const HALF = 5;
const OTHERS = 3;
const ELECTRIC: readonly string[] = ["tensla"];

let bus: GainNode | null = null;
let hiss: AudioBuffer | null = null;

/** The way out, at the setting's volume; null when there is no sound to make. */
function out(): { c: AudioContext; to: GainNode } | null {
  const { muted, volume } = hud.get().jukeSettings;
  if (muted || volume === 0) {
    if (bus) bus.gain.value = 0;
    return null;
  }
  const c = audio();
  if (c?.state !== "running") return null;
  if (!bus) {
    bus = c.createGain();
    bus.connect(c.destination);
  }
  bus.gain.value = volume * LEVEL;
  return { c, to: bus };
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

/** Gears an engine seems to have: its note climbs through each and drops at the next. */
const GEARS = 4;
export function revsOf(speed: number, top: number): number {
  const at = Math.min(0.999, Math.abs(speed) / top) * GEARS;
  const within = at - Math.floor(at);
  return Math.floor(at) === 0 ? within : 0.35 + within * 0.65;
}

interface Voice {
  set(revs: number, gas: number, loud: number, slide: number): void;
  stop(): void;
}

function engine(c: AudioContext, to: AudioNode, model: CarModel): Voice {
  const electric = ELECTRIC.includes(model.id);
  // A small one sounds higher than a big one.
  const base = electric ? 110 : 34 + 46 / model.length;
  const main = c.createOscillator();
  const over = c.createOscillator();
  main.type = electric ? "sine" : "sawtooth";
  over.type = electric ? "triangle" : "square";
  const tone = c.createBiquadFilter();
  tone.type = "lowpass";
  const gain = c.createGain();
  gain.gain.value = 0;
  main.connect(tone);
  over.connect(tone);
  tone.connect(gain).connect(to);
  const tyres = noise(c);
  const squeal = c.createBiquadFilter();
  squeal.type = "bandpass";
  squeal.frequency.value = 1400;
  squeal.Q.value = 3;
  const skid = c.createGain();
  skid.gain.value = 0;
  tyres.connect(squeal).connect(skid).connect(to);
  for (const s of [main, over, tyres]) s.start();
  return {
    set(revs, gas, loud, slide) {
      const t = c.currentTime;
      const note = base * (1 + revs * (electric ? 3 : 2.2));
      main.frequency.setTargetAtTime(note, t, 0.04);
      over.frequency.setTargetAtTime(note * (electric ? 4.02 : 0.502), t, 0.04);
      tone.frequency.setTargetAtTime(electric ? 2400 : 220 + revs * 500 + gas * 700, t, 0.06);
      const idle = electric ? 0.015 + revs * 0.06 : 0.07 + revs * 0.05 + gas * 0.08;
      gain.gain.setTargetAtTime(idle * loud * (electric ? 1 : 0.7), t, 0.08);
      skid.gain.setTargetAtTime(slide * loud * 0.22, t, 0.05);
    },
    stop() {
      gain.gain.setTargetAtTime(0, c.currentTime, 0.08);
      skid.gain.setTargetAtTime(0, c.currentTime, 0.05);
      for (const s of [main, over, tyres]) s.stop(c.currentTime + 0.4);
    },
  };
}

const voices = new Map<number, Voice>();

const loudness = (far: number): number => 1 / (1 + (far / HALF) ** 2);

/** A short sound: a tone that falls, or a burst of noise, through a filter. */
function blip(at: {
  freq: number;
  type?: OscillatorType;
  ms: number;
  gain: number;
  fall?: number;
  after?: number;
}): void {
  const o = out();
  if (!o) return;
  const { c, to } = o;
  const t = c.currentTime + (at.after ?? 0);
  const src = c.createOscillator();
  src.type = at.type ?? "sine";
  src.frequency.setValueAtTime(at.freq, t);
  if (at.fall) src.frequency.exponentialRampToValueAtTime(at.freq * at.fall, t + at.ms / 1000);
  const g = c.createGain();
  g.gain.setValueAtTime(at.gain, t);
  g.gain.setTargetAtTime(0, t + (at.ms / 1000) * 0.6, at.ms / 5000);
  src.connect(g).connect(to);
  src.start(t);
  src.stop(t + at.ms / 1000 + 0.2);
}

export const carSounds = {
  /**
   * Once a frame: an engine for every car somebody drives that is near enough to hear, mine first. `gas` is my own
   * foot; `ear` where I am.
   */
  run(cars: Iterable<ShownCar>, gas: number, ear: { x: number; y: number } | null): void {
    const o = out();
    const heard = new Map<number, [ShownCar, number]>();
    if (o && ear) {
      const driven = [...cars]
        .filter((s) => s.car.seats[0] !== null)
        .map((s) => [s, s.mine ? 1 : loudness(Math.hypot(s.x - ear.x, s.y - ear.y))] as const)
        .filter(([, loud]) => loud > 0.04)
        .sort((a, b) => b[1] - a[1])
        .slice(0, OTHERS + 1);
      for (const [s, loud] of driven) heard.set(s.car.id, [s, s.mine ? 1 : loud * 0.6]);
    }
    for (const [id, voice] of voices)
      if (!heard.has(id)) {
        voice.stop();
        voices.delete(id);
      }
    if (!o) return;
    for (const [id, [s, loud]] of heard) {
      let voice = voices.get(id);
      if (!voice) {
        voice = engine(o.c, o.to, s.model);
        voices.set(id, voice);
      }
      const revs = revsOf(s.speed, s.model.top);
      voice.set(revs, s.mine ? Math.abs(gas) : s.brake ? 0 : 0.5, loud, s.sliding ? 1 : 0);
    }
  },

  /** A knock, `hard` tiles a second of speed lost. */
  bump(hard: number): void {
    const gain = Math.min(0.8, hard * 0.09);
    blip({ freq: 110, fall: 0.4, ms: 140, gain, type: "triangle" });
    blip({ freq: 320, fall: 0.3, ms: 60, gain: gain * 0.4, type: "square" });
  },

  horn(model: CarModel, far = 0): void {
    const gain = 0.16 * loudness(far);
    const note = 300 + ((CAR_MODELS.indexOf(model) * 53) % 190);
    for (const freq of [note, note * 1.26]) blip({ freq, ms: 320, gain, type: "square" });
  },

  /** One more of the start's lamps; and `isGo`, all of them out. */
  lamp(isGo: boolean): void {
    blip({ freq: isGo ? 880 : 440, ms: isGo ? 480 : 160, gain: 0.32, type: "square" });
  },

  /** Through a gate. */
  gate(): void {
    blip({ freq: 1180, ms: 70, gain: 0.16, type: "triangle" });
    blip({ freq: 1570, ms: 90, gain: 0.16, type: "triangle", after: 0.06 });
  },

  /** Home. */
  flag(): void {
    for (const [i, freq] of [523, 659, 784, 1047].entries())
      blip({ freq, ms: i === 3 ? 420 : 110, gain: 0.26, type: "square", after: i * 0.11 });
  },

  door(): void {
    blip({ freq: 180, fall: 0.5, ms: 70, gain: 0.3, type: "triangle" });
    blip({ freq: 95, fall: 0.6, ms: 110, gain: 0.4, after: 0.08 });
  },
};
