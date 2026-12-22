/**
 * Plays the shooter's sounds (`sound-bank.ts`): yours in the middle, everybody else's from where they are, quieter and
 * duller with distance. Footsteps are half of what a shooter tells you, so who runs is heard and who creeps is not.
 */
import { GUNS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import type { Stuff } from "@tokenmaxxing/core/fps/solids.ts";
import type { HitNews } from "@tokenmaxxing/core/fps/wire.ts";
import type { KnifeShape } from "@tokenmaxxing/core/skins.ts";
import { audio } from "../game/jukebox.ts";
import { world } from "../game/world.ts";
import type { Ghost } from "./others.ts";
import { BANK, type SoundName } from "./sound-bank.ts";
import { fps } from "./store.ts";

interface Place {
  x: number;
  y: number;
  z: number;
}
/** Something that stands on the ground. */
type Ground = { x: number; z: number };
const up = ({ x, z }: Ground): Place => ({ x, y: 1, z });
/** Tiles at which a sound is half as loud: a shot carries, a step does not. */
const SHOT_HALF = 16;
const STEP_HALF = 3.2;
/** Past this many tiles a step is nothing at all. */
const STEP_REACH = 13;
/** Tiles between two steps, and the pace under which nobody hears them. */
const STEP_LONG = 1.18;
const CREEP = 2.7;
/** At once at the most: a fight of twenty must not drown the machine. */
const VOICES = 40;

const buffers = new Map<SoundName, AudioBuffer>();
let bus: GainNode | null = null;
let voices = 0;
const ear = { x: 0, z: 0, yaw: 0 };
const strides = new Map<number, number>();
let myStride = 0;
let foot = 0;

function out(c: AudioContext): GainNode {
  if (!bus) {
    bus = c.createGain();
    // Many guns at once are pressed together, not clipped.
    const press = c.createDynamicsCompressor();
    press.threshold.value = -14;
    press.ratio.value = 5;
    press.attack.value = 0.002;
    press.release.value = 0.12;
    bus.connect(press).connect(c.destination);
  }
  bus.gain.value = fps.get().settings.volume;
  return bus;
}

function bufferOf(c: AudioContext, name: SoundName): AudioBuffer {
  let b = buffers.get(name);
  if (!b) {
    const samples = BANK[name](c.sampleRate);
    b = c.createBuffer(1, samples.length, c.sampleRate);
    b.getChannelData(0).set(samples);
    buffers.set(name, b);
  }
  return b;
}

interface How {
  gain?: number;
  /** Faster is higher; a little chance on top keeps two shots from being one twice. */
  rate?: number;
  vary?: number;
  /** Where it is, or in your own hands. */
  at?: Place | null;
  half?: number;
  /** Seconds from now. */
  after?: number;
}

function playSound(name: SoundName, how: How = {}): void {
  const c = audio();
  if (!c || c.state !== "running" || fps.get().settings.volume === 0) return;
  const { gain = 1, rate = 1, vary = 0.04, at = null, half = SHOT_HALF, after = 0 } = how;
  let loud = gain;
  let pan = 0;
  let dull = 20_000;
  if (at) {
    const [dx, dz] = [at.x - ear.x, at.z - ear.z];
    const far = Math.hypot(dx, dz);
    loud *= 1 / (1 + (far / half) ** 1.6);
    dull = 1100 + 17_000 * Math.exp(-far / 20);
    // To your right is a quarter turn clockwise from ahead.
    if (far > 0.3)
      pan = ((-dx * Math.cos(ear.yaw) + dz * Math.sin(ear.yaw)) / far) * Math.min(1, far / 2) * 0.85;
  }
  if (loud < 0.008 || voices >= VOICES) return;
  const src = c.createBufferSource();
  src.buffer = bufferOf(c, name);
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
  const g = c.createGain();
  g.gain.value = loud;
  let end: AudioNode = src;
  if (dull < 16_000) {
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = dull;
    end = end.connect(f);
  }
  end = end.connect(g);
  if (pan) {
    const p = c.createStereoPanner();
    p.pan.value = pan;
    end = end.connect(p);
  }
  end.connect(out(c));
  voices++;
  src.onended = () => {
    voices--;
    end.disconnect();
  };
  src.start(c.currentTime + after);
}

const ON: Partial<Record<Stuff, SoundName>> = {
  dirt: "onDirt",
  leaf: "onDirt",
  water: "onDirt",
  stone: "onStone",
  plaster: "onStone",
  wood: "onWood",
  metal: "onMetal",
};

/** Paving under (x, z), or grass. */
const isHard = (x: number, z: number): boolean =>
  world.room === "town" && ",:".includes(world.map.at(Math.floor(x), Math.floor(z)));
function stepOn(x: number, z: number, how: How): void {
  foot = (foot + 1) % 3;
  playSound(`${isHard(x, z) ? "stone" : "grass"}${(foot + 1) as 1 | 2 | 3}`, { vary: 0.1, ...how });
}

export const sounds = {
  /** From a click: browsers keep audio asleep until one. The guns are made ready meanwhile. */
  wake(): void {
    const c = audio();
    if (!c) return;
    void c.resume();
    const names = Object.keys(BANK) as SoundName[];
    const next = () => {
      const name = names.shift();
      if (!name) return;
      bufferOf(c, name);
      setTimeout(next, 0);
    };
    next();
  },

  /** Where the ears are this frame, and whose feet they hear. */
  listen(
    eye: Place,
    yaw: number,
    ghosts: ReadonlyMap<number, Ghost>,
    through: number | null,
    _now: number,
  ): void {
    Object.assign(ear, { x: eye.x, z: eye.z, yaw });
    for (const id of strides.keys()) if (!ghosts.has(id)) strides.delete(id);
    for (const g of ghosts.values()) {
      if (g.id === world.selfId && fps.get().mode === "play") continue;
      if (!g.onGround || g.speed < CREEP) continue;
      // A frame is a sixtieth of a second, near enough for feet.
      const gone = (strides.get(g.id) ?? 0) + g.speed / 60;
      strides.set(g.id, gone % STEP_LONG);
      if (gone < STEP_LONG) continue;
      const isMe = g.id === through;
      if (!isMe && Math.hypot(g.x - eye.x, g.z - eye.z) > STEP_REACH) continue;
      stepOn(g.x, g.z, isMe ? { gain: 0.22 } : { gain: g.sprinting ? 1 : 0.8, at: g, half: STEP_HALF });
    }
  },

  /** Your own feet: quieter than theirs, or you would hear nothing else. */
  steps(speed: number, onGround: boolean, duck: number, sprinting: boolean, dtMs: number): void {
    if (!onGround || duck > 0.5 || speed < 1.5) return;
    myStride += (speed * dtMs) / 1000;
    if (myStride < STEP_LONG) return;
    myStride %= STEP_LONG;
    stepOn(ear.x, ear.z, { gain: speed < CREEP ? 0.07 : sprinting ? 0.27 : 0.2 });
  },

  landed(hard: number): void {
    if (hard > 1.5) playSound("thud", { gain: Math.min(0.6, hard * 0.09) });
  },

  shot(gun: GunId, at: Place | null, mine: boolean): void {
    const { loud } = GUNS[gun];
    playSound(gun, { gain: mine ? 0.35 + 0.3 * loud : 0.5 + 0.5 * loud, at: mine ? null : at });
  },

  /** A bullet met something, over there. */
  met(stuff: Stuff, at: Place): void {
    const name = ON[stuff];
    if (name) playSound(name, { gain: 0.35, at, half: 5, vary: 0.12 });
  },

  /** Taken out; `shape` for a knife that comes out with a trick. */
  draw(gun: GunId, shape?: KnifeShape): void {
    if (shape) playSound(shape === "karambit" ? "spin" : "flip", { gain: 0.4, vary: 0.02 });
    else playSound("draw", { gain: 0.35, rate: gun === "knife" ? 1.4 : gun === "sniper" ? 0.8 : 1 });
  },
  dry: (): void => playSound("dry", { gain: 0.4 }),

  /** Its sounds fall where the hands are at it (`render3d/fps/hands3d.ts`). */
  reload(gun: GunId): void {
    const s = GUNS[gun].reloadMs / 1000;
    if (gun === "shotgun") {
      for (let i = 0; i < 6; i++) playSound("shell", { gain: 0.4, after: s * (0.12 + i * 0.125) });
    } else {
      playSound("magOut", { gain: 0.4, after: s * 0.14 });
      playSound("magIn", { gain: 0.45, after: s * 0.66 });
    }
    playSound("bolt", { gain: 0.45, after: s * 0.86 });
  },

  hit(h: HitNews): void {
    if (h.killed) playSound("kill", { gain: 0.5, vary: 0, after: 0.03 });
    if (h.head) playSound("head", { gain: 0.5, vary: 0 });
    else playSound("hit", { gain: 0.45, rate: 0.85 + Math.min(0.5, h.damage / 120), vary: 0 });
  },
  hurt: (damage: number): void => playSound("hurt", { gain: Math.min(0.9, 0.35 + damage / 90) }),
  died: (): void => playSound("died", { gain: 0.5, vary: 0 }),
  respawn: (): void => playSound("back", { gain: 0.35, vary: 0 }),
  /** Held up to the light: cloth, and for some knives a show. */
  inspect(gun: GunId, shape?: KnifeShape): void {
    playSound("draw", { gain: 0.2, rate: 1.2 });
    if (shape === "karambit") playSound("spin", { gain: 0.4, rate: 0.62, after: 1.3, vary: 0 });
    else if (shape === "butterfly") {
      playSound("flip", { gain: 0.35, after: 0.36, vary: 0 });
      playSound("flip", { gain: 0.4, rate: 0.86, after: 2.02, vary: 0 });
    } else if (gun !== "knife") playSound("bolt", { gain: 0.25, after: 1.5 });
  },

  // A breakout: what its boss and its robots do, from where they are.
  roar: (at: Ground, rate = 1): void => playSound("roar", { gain: 1, rate, at: up(at), half: 26 }),
  slam: (at: Ground): void => playSound("slam", { gain: 1, at: up(at), half: 20 }),
  stomp: (at: Ground, gain: number): void => playSound("stomp", { gain, at: up(at), half: 11 }),
  volley: (at: Ground): void => playSound("volley", { gain: 0.8, at: up(at), half: 14 }),
  blaster: (at: Ground): void => playSound("blaster", { gain: 0.35, at: up(at), half: 7, vary: 0.1 }),
  blink: (at: Ground): void => playSound("blink", { gain: 0.8, at: up(at), half: 18 }),
  scrap: (at: Ground): void => playSound("scrap", { gain: 0.6, at: up(at), half: 8 }),
  pop: (at: Place, isBig: boolean): void =>
    playSound("pop", { gain: isBig ? 0.55 : 0.25, rate: isBig ? 0.8 : 1.4, at, half: 6, vary: 0.1 }),
  fanfare: (): void => playSound("fanfare", { gain: 0.55, vary: 0 }),
  /** Your agent is done with its turn. */
  done: (): void => playSound("done", { gain: 0.6, vary: 0 }),

  tick: (): void => playSound("tick", { gain: 0.35, vary: 0 }),
  horn: (): void => playSound("horn", { gain: 0.5, vary: 0 }),
};
