/**
 * What happens in the old town (`core/src/districts/old-town.ts`) when somebody uses something there, for whichever
 * renderer is on: which way it went and how long ago (`usedNow`), what is heard, and the bells of the town hall, which
 * also strike the hour by themselves (`bellsNow`). The organ's tunes are old enough to be everybody's.
 */
import { OLD_TOWN_THINGS } from "@tokenmaxxing/core/district.ts";
import { HALL } from "@tokenmaxxing/core/old-town.ts";
import { worldWall } from "@tokenmaxxing/core/range.ts";
import { flagTimes } from "@tokenmaxxing/core/sky.ts";
import { perMinute, skyNow } from "./sky.ts";
import { BAR, BRONZE, type Note, type Playing, playThing, WOOD } from "./thing-sounds.ts";
import { onThing } from "./things.ts";

const uses = new Map<string, { way: number; at: number }>();
/** How thing `name` ("organ") was last used and how many seconds ago, or null when nobody has since one came. */
export function usedNow(name: string): { way: number; secs: number } | null {
  const u = uses.get(name);
  return u ? { way: u.way, secs: (performance.now() - u.at) / 1000 } : null;
}

const flagDay = perMinute(flagTimes);
/** Whether Dannebrog may fly now: from the morning to sunset. */
export function flagsFly(): boolean {
  const now = skyNow();
  const { up, down } = flagDay();
  return now >= up && now < down;
}

// MARK: The bells

/** Seconds between the strokes of the hour, and between those of whoever pulls the rope. */
const HOUR_BEAT = 2.2;
const PULL_BEAT = 1.5;
const PULLS = 5;
const HOUR_MS = 3_600_000;
const strokesAt = perMinute((ms) => worldWall(ms).hour % 12 || 12);

export interface Bells {
  /** Seconds since the first stroke, seconds from one to the next, and how many there are. */
  secs: number;
  beat: number;
  strokes: number;
  /** It is the clock that rings, not somebody at the rope: the duck comes out for that. */
  isHour: boolean;
}
/** What the bells in the tower are ringing, or rang last. */
export function bellsNow(): Bells {
  const hour = { secs: (skyNow() % HOUR_MS) / 1000, beat: HOUR_BEAT, strokes: strokesAt(), isHour: true };
  const pull = usedNow("bell-rope");
  // The hour goes before the rope while it strikes.
  if (!pull || pull.secs >= hour.secs || hour.secs < hour.strokes * HOUR_BEAT) return hour;
  return { secs: pull.secs, beat: PULL_BEAT, strokes: PULLS, isHour: false };
}

/** The lantern the bells hang in. */
const TOWER = { x: HALL.x + HALL.w / 2, y: HALL.y + HALL.h - 1 };
/** The big bell of the hour: it carries over the whole old town. */
const stroke = (after: number): Note[] => [
  { after, secs: 6, gain: 2.4, hz: 147, over: BRONZE },
  { after, secs: 7, gain: 1, hz: 73.5, swell: 0.06 },
];
const peal = (): Note[] =>
  times(PULLS, (i) => i * PULL_BEAT).flatMap((after) => [
    ...stroke(after),
    { after: after + PULL_BEAT * 0.4, secs: 3, gain: 0.8, hz: 330, over: BRONZE },
    { after: after + PULL_BEAT * 0.72, secs: 3, gain: 0.7, hz: 392, over: BRONZE },
  ]);

let struck = Math.floor(skyNow() / HOUR_MS);
/** Once a frame: strikes the hour when it comes round. */
export function hearTheHour(): void {
  const hour = Math.floor(skyNow() / HOUR_MS);
  if (hour === struck) return;
  struck = hour;
  playThing(TOWER, times(strokesAt(), (i) => i * HOUR_BEAT).flatMap(stroke));
}

// MARK: The barrel organ

/**
 * The four songs it knows: a note, `'` an octave up or `,` one down, and how many beats it is held. `chords` has a bass
 * note for every `bar` of beats.
 */
const TUNES: readonly { beat: number; bar: number; notes: string; chords: string }[] = [
  // Ach, du lieber Augustin.
  {
    beat: 0.17,
    bar: 6,
    notes: "G3 A1 G1 F1 E2 C2 C2 D2 G,2 G,2 E2 C2 C2 G3 A1 G1 F1 E2 C2 C2 D2 G,2 G,2 C5",
    chords: "CCGCCCGC",
  },
  // Så går vi rundt om en enebærbusk.
  {
    beat: 0.17,
    bar: 6,
    notes: "C2 C1 C1 C1 E1 G2 E1 C3 D2 D1 D3 B,2 A,1 G,3 C2 C1 C1 C1 E1 G2 E1 C3 D2 D1 G,1 A,1 B,1 C2 C1 C3",
    chords: "CCGGCCGC",
  },
  // The can-can, out of Orpheus in the Underworld.
  {
    beat: 0.15,
    bar: 4,
    notes:
      "C4 D1 F1 E1 D1 G2 G2 G1 A1 E1 F1 D2 D2 D1 F1 E1 D1 C1 C'1 B1 A1 G1 F1 E1 D1 C4 D1 F1 E1 D1 G2 G2 G1 A1 E1 F1 D2 D2 D1 F1 E1 D1 C1 G1 D1 E1 C4",
    chords: "CGCCGGCGCGCCGGCC",
  },
  // Daisy Bell, the first song a computer sang.
  {
    beat: 0.24,
    bar: 3,
    notes: "G3 E3 C3 G,3 A,1 B,1 C1 A,2 C1 G,5 R1 D3 G3 E3 C3 A,1 B,1 C1 D2 E1 D5",
    chords: "CCCCFFCCGGCCGGGG",
  },
];
const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const KEY_HZ = 523.25;
const pitch = (letter: string, octave: string): number =>
  KEY_HZ * 2 ** (STEPS[letter]! / 12 + (octave === "'" ? 1 : octave === "," ? -1 : 0));

/** A tune as the organ plays it, and how many seconds of it there are. */
function roll({ beat, bar, notes, chords }: (typeof TUNES)[number]): { notes: Note[]; secs: number } {
  const out: Note[] = [];
  let beats = 0;
  for (const [, letter, octave, long] of notes.matchAll(/([A-GR])([',]?)(\d)/g)) {
    const held = Number(long);
    if (letter !== "R") {
      const pipe = { after: beats * beat, secs: held * beat * 0.92, held: true, swell: 0.012 };
      const hz = pitch(letter!, octave!);
      out.push({ ...pipe, hz, gain: 0.16, wave: "square" }, { ...pipe, hz: hz * 2.004, gain: 0.12 });
    }
    beats += held;
  }
  [...chords].forEach((root, i) => {
    const hz = pitch(root, ",") / 2;
    const half = (bar * beat) / 2;
    const pipe = { secs: half * 0.7, held: true, swell: 0.02, wave: "triangle" } as const;
    out.push(
      { ...pipe, after: i * bar * beat, hz, gain: 0.34 },
      { ...pipe, after: i * bar * beat + half, hz: hz * 1.5, gain: 0.22 },
    );
  });
  return { notes: out, secs: beats * beat };
}
const ROLLS = TUNES.map(roll);
export const organTune = (way: number): (typeof ROLLS)[number] => ROLLS[way] ?? ROLLS[0]!;

// MARK: The rest

const chance = (from: number, to: number): number => from + Math.random() * (to - from);
function times<T>(n: number, of: (i: number) => T): T[] {
  return Array.from({ length: n }, (_, i) => of(i));
}
const breath = (after: number, secs: number, round: number, gain: number, narrow = 1): Note => ({
  after,
  secs,
  round,
  gain,
  narrow,
});
const knock = (after: number, hz: number, gain: number): Note => ({
  after,
  secs: 0.14,
  hz,
  gain,
  over: WOOD,
});
const creak = (after: number, hz: number): Note => ({
  after,
  secs: 0.35,
  gain: 0.05,
  hz,
  slide: 1.5,
  wave: "sawtooth",
});
const grunt = (after: number, hz: number, secs = 0.22): Note[] => [
  { after, secs, gain: 0.35, hz, slide: 0.7, wave: "sawtooth", swell: 0.03 },
  { ...breath(after, secs, 420, 0.5, 2), slide: 0.7 },
];
const purr = (after: number): Note[] =>
  times(26, (i) => ({ ...breath(after + i * 0.075, 0.07, i % 12 < 6 ? 150 : 190, 0.7, 2), swell: 0.02 }));
const meow = (hz: number): Note[] => [
  { secs: 0.16, gain: 0.12, hz, slide: 1.5, wave: "sawtooth", swell: 0.05 },
  { after: 0.14, secs: 0.4, gain: 0.13, hz: hz * 1.5, slide: 0.62, wave: "sawtooth", swell: 0.02 },
];
const gullCry = (after: number): Note[] => {
  const hz = chance(1050, 1350);
  return times(3, (i): Note => ({
    after: after + i * 0.24,
    secs: 0.2,
    gain: 0.09 - i * 0.02,
    hz,
    slide: 0.68,
    wave: "sawtooth",
    swell: 0.03,
  }));
};
/** A shout with cupped hands, `k` as loud. */
const shout = (after: number, k: number): Note[] => [
  { after, secs: 0.42, gain: 0.3 * k, hz: 330, slide: 0.8, wave: "sawtooth", swell: 0.04 },
  { ...breath(after, 0.4, 900, 0.4 * k, 3), slide: 0.8 },
];
const plop = (after: number, hz: number): Note => ({ after, secs: 0.12, gain: 0.35, hz, slide: 2.6 });

/** Seconds the barrier takes to go up, how long it thinks it over, and how long it takes to come down again. */
export const BARRIER = { up: 0.5, waits: 2.9, down: 1.2 } as const;
/** Seconds the gulls stay up after the fog bell. */
export const GULLS_FLY = 7;

const NOTES: Record<string, (way: number) => readonly Note[]> = {
  pillory: () => [
    creak(0, 190),
    knock(0.4, 240, 0.7),
    ...times(3, (i): Note => ({
      ...breath(0.9 + i * 0.4 + chance(0, 0.15), 0.12, 380, 0.7, 1.5),
      slide: 0.5,
    })),
  ],
  pigs: (way) =>
    [
      [...grunt(0, 105), ...grunt(0.3, 95, 0.35)],
      [...grunt(0, 120, 0.12), ...grunt(0.16, 125, 0.12), ...grunt(0.32, 130, 0.16)],
      [...grunt(0, 88, 0.6), ...grunt(0.75, 80, 0.7)],
    ][way] ?? [],
  "ginger-cat": () => [...meow(480), ...purr(0.8)],
  "grey-cat": () => purr(0),
  barrier: () => [
    ...times(6, (i) => ({ ...knock(i * 0.08, 900, 0.14), over: BAR })),
    knock(BARRIER.up, 300, 0.4),
    knock(BARRIER.up + BARRIER.waits + BARRIER.down, 220, 0.8),
  ],
  "fog-bell": () => [
    ...times(3, (i): Note => ({ after: i * 0.7, secs: 2.8, gain: 1.1, hz: 494, over: BRONZE })),
    ...times(9, (i) => 0.6 + i * 0.55 + chance(0, 0.3)).flatMap(gullCry),
  ],
  well: () => shout(0, 1),
};

/** Seconds from a shout down the friars' well until something comes up elsewhere, and until it is gone again. */
export const FROM_THE_WELL = { after: 1.5, stays: 9 } as const;
/** What comes up in Grisebrønden, by the well's ways. */
const COMES_UP: readonly (() => Note[])[] = [
  () => [...shout(0, 0.4), ...shout(0.6, 0.2), ...shout(1.2, 0.1)],
  () => times(16, (i) => plop(i * 0.22 + chance(0, 0.15), chance(260, 620))),
  () => [
    plop(0, 240),
    { after: 0.5, secs: 0.3, gain: 0.2, hz: 523 },
    { after: 0.68, secs: 0.6, gain: 0.2, hz: 784 },
  ],
  () => [
    plop(0, 200),
    { after: 0.45, secs: 0.16, gain: 0.2, hz: 620, slide: 1.5, wave: "square" },
    { after: 0.66, secs: 0.2, gain: 0.2, hz: 640, slide: 0.7, wave: "square" },
  ],
];

let tune: Playing | null = null;
const middle = (name: string): { x: number; y: number } => {
  const { x, y, w, h } = OLD_TOWN_THINGS.find((t) => t.id === `old-town.${name}`)!;
  return { x: x + w / 2, y: y + h / 2 };
};
for (const thing of OLD_TOWN_THINGS) {
  if (!thing.use) continue;
  const name = thing.id.slice("old-town.".length);
  const at = middle(name);
  onThing(thing.id, (way, _who, isReplay) => {
    if (isReplay) return;
    uses.set(name, { way, at: performance.now() });
    if (name === "bell-rope") playThing(TOWER, peal());
    else if (name === "organ") {
      // One tune at a time: whoever turns it again has changed the roll.
      tune?.stop(0.1);
      tune = playThing(at, organTune(way).notes);
    } else playThing(at, NOTES[name]?.(way) ?? []);
    if (name === "well")
      playThing(
        middle("pigs"),
        COMES_UP[way]!().map((n) => ({ ...n, after: (n.after ?? 0) + FROM_THE_WELL.after })),
      );
  });
}
