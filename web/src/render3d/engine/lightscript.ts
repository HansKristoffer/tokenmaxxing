/**
 * The town's light through the day, as a script: a few moods, each a key light, a fill from the sky, what comes back
 * off the ground, and how the picture is exposed. Every hour and weather is a blend of them. High and Ultra light the
 * town by this; Medium keeps the plain colours `fx3d.ts` sets.
 *
 * The rules it is written to: the key is always warmer than the fill; shade is a colour, never black or grey; the lower
 * the sun the further the two are apart; at night the moon only draws the shapes, and the lamps are the light.
 */
import * as THREE from "three";

export interface Mood {
  /** The sun or the moon: its colour and strength. */
  key: THREE.Color;
  keyK: number;
  /** The open sky's, and the ground's where no bounce is baked. */
  fill: THREE.Color;
  fillK: number;
  ground: THREE.Color;
  exposure: number;
  /** The sky at the horizon and overhead, as the water mirrors it and the distance takes it on. */
  low: THREE.Color;
  high: THREE.Color;
}

const mood = (
  key: string,
  keyK: number,
  fill: string,
  fillK: number,
  ground: string,
  exposure: number,
  low: string,
  high: string,
): Mood => ({
  key: new THREE.Color(key),
  keyK,
  fill: new THREE.Color(fill),
  fillK,
  ground: new THREE.Color(ground),
  exposure,
  low: new THREE.Color(low),
  high: new THREE.Color(high),
});

const NOON = mood("#ffe3ba", 4.1, "#a2c3f5", 1.42, "#b58f7a", 1.07, "#c6e4f5", "#4f98dd");
const GOLDEN = mood("#ffa04a", 4.7, "#8088d6", 1.02, "#b67f5c", 1.06, "#ffbd82", "#7488cc");
const DUSK = mood("#ff8a66", 1.15, "#6a72c8", 0.92, "#7d6880", 1.14, "#d98577", "#3f4c8c");
const NIGHT = mood("#93b4f2", 0.4, "#4577bd", 0.36, "#33456c", 1.16, "#1a2145", "#070b1c");
/** A lid of cloud, over whatever the hour is: shares of the key and fill that are left, and where the colours go. */
const LID = {
  key: new THREE.Color("#eef1f6"),
  keyK: 0.3,
  fill: new THREE.Color("#c2cfe2"),
  fillK: 1.5,
  low: new THREE.Color("#c3c9d0"),
  high: new THREE.Color("#8c97a6"),
};

export interface SkyState {
  /** The sun's height over the horizon in degrees, and how dark it is, 0 to 1 (`core/src/sky.ts`). */
  elevation: number;
  dark: number;
  /** 0 to 1. */
  cloud: number;
  /** A festive theme's tint, and how strong; and a lightning flash, 0 to 1. */
  tint: THREE.Color;
  tintK: number;
  flash: number;
}

const { smoothstep } = THREE.MathUtils;

function towards(out: Mood, to: Mood, k: number): void {
  out.key.lerp(to.key, k);
  out.fill.lerp(to.fill, k);
  out.ground.lerp(to.ground, k);
  out.low.lerp(to.low, k);
  out.high.lerp(to.high, k);
  out.keyK += (to.keyK - out.keyK) * k;
  out.fillK += (to.fillK - out.fillK) * k;
  out.exposure += (to.exposure - out.exposure) * k;
}

const now: Mood = mood("#ffffff", 1, "#ffffff", 1, "#ffffff", 1, "#ffffff", "#ffffff");

/** The light for a sky, in a shared object (read it before the next call). */
export function moodOf(s: SkyState): Mood {
  now.key.copy(NOON.key);
  now.fill.copy(NOON.fill);
  now.ground.copy(NOON.ground);
  now.low.copy(NOON.low);
  now.high.copy(NOON.high);
  now.keyK = NOON.keyK;
  now.fillK = NOON.fillK;
  now.exposure = NOON.exposure;
  towards(now, GOLDEN, 1 - smoothstep(s.elevation, 3, 17));
  towards(now, DUSK, 1 - smoothstep(s.elevation, -2.5, 2));
  const night = smoothstep(s.dark, 0.25, 0.76);
  towards(now, NIGHT, night);
  const lid = smoothstep(s.cloud, 0.45, 0.92) * (1 - 0.6 * night);
  now.key.lerp(LID.key, lid * 0.75);
  now.fill.lerp(LID.fill, lid * 0.7);
  now.low.lerp(LID.low, lid * (1 - s.dark));
  now.high.lerp(LID.high, lid * (1 - s.dark));
  now.keyK *= 1 + (LID.keyK - 1) * lid;
  now.fillK *= 1 + (LID.fillK - 1) * lid;
  // A feast's tint goes where its colour belongs: candle gold into the key, violet into the shade. Laid over both it
  // drowned the town in one colour.
  const warm = smoothstep(s.tint.r / Math.max(s.tint.b, 1e-3), 0.8, 1.8);
  now.key.lerp(s.tint, s.tintK * (0.25 + 0.4 * warm));
  now.fill.lerp(s.tint, s.tintK * (0.8 - 0.62 * warm));
  now.low.lerp(s.tint, s.tintK * 0.5 * (1 - s.dark * 0.8));
  now.fillK += s.flash * 2.4;
  return now;
}
