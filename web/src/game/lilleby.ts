/**
 * What happens in Lille By (`core/src/districts/lille-by.ts`) when somebody uses something there, for whichever renderer
 * is on: which way it went and how long ago (`usedNow`), and what everybody near hears. All of it is made in code as it is
 * played, the radio's tune included, which is our own.
 */

import { LILLE_BY } from "@tokenmaxxing/core/districts/lille-by.ts";
import { flagTimes, sunTimes } from "@tokenmaxxing/core/sky.ts";
import { perMinute, skyNow } from "./sky.ts";
import { BAR, BRONZE, type Note, type Playing, playThing, soundAt, WOOD } from "./thing-sounds.ts";
import { onThing, pickWay, speakFor } from "./things.ts";
import { world } from "./world.ts";

/** The last use of a thing: `secs` ago, endlessly long when it was before one came. */
interface Used {
  way: number;
  secs: number;
}
const uses = new Map<string, { way: number; at: number }>();
/** How thing `name` ("flag") was last used, or null when it has not been: then it stands at its first way. */
export function usedNow(name: string): Used | null {
  const u = uses.get(name);
  return u ? { way: u.way, secs: (performance.now() - u.at) / 1000 } : null;
}

// MARK: Dannebrog

const flagDay = perMinute(flagTimes);
const sun = perMinute(sunTimes);
/** In the last hour before sunset people are told that it is. */
const LAST_MS = 3_600_000;
/** Whether Dannebrog may fly at this hour, or why not: it is too early in the morning, or the sun is down. */
function flagHour(): "day" | "last" | "early" | "dark" {
  const now = skyNow();
  const { up, down } = flagDay();
  if (now >= up && now < down) return now < down - LAST_MS ? "day" : "last";
  return now < up && now >= sun().sunrise ? "early" : "dark";
}
const mayFly = (): boolean => ["day", "last"].includes(flagHour());
/** Way 0 of the pole is up: how people left it, which is how it shows by day. */
const leftWay = (): number => usedNow("flag")?.way ?? 0;

/**
 * What flies from the pole on the green now: Dannebrog, or vimplen (`isUp` false), and for how many seconds. By day as
 * somebody left it; from sunset until the morning (`flagTimes`) vimplen, whatever anybody left. `tugSecs` is since
 * somebody tried the halyard at an hour when it does nothing.
 */
export function dannebrogNow(): { isUp: boolean; secs: number; tugSecs: number } {
  const used = usedNow("flag")?.secs ?? Number.POSITIVE_INFINITY;
  const isLeftUp = leftWay() === 0;
  const now = skyNow();
  const { up, down } = flagDay();
  if (mayFly()) {
    // Up since the morning, or since somebody put it there.
    const secs = isLeftUp ? Math.min(used, (now - up) / 1000) : used;
    return { isUp: isLeftUp, secs, tugSecs: Number.POSITIVE_INFINITY };
  }
  const isEvening = now >= down;
  return {
    isUp: false,
    secs: isLeftUp && isEvening ? (now - down) / 1000 : Number.POSITIVE_INFINITY,
    tugSecs: used,
  };
}

// A tug in the dark leaves the pole as it was left for the morning.
pickWay("lille-by.flag", () => (mayFly() ? 1 - leftWay() : leftWay()));
speakFor("lille-by.flag", () => {
  const hour = flagHour();
  if (hour === "last")
    return {
      says: (way) =>
        way === 0
          ? "Dannebrog is up, with less than an hour to sunset. That is what one calls an optimistic deploy."
          : "Dannebrog is down, in good time before sunset. All along the street, curtains fall back into place.",
    };
  if (hour === "early")
    return {
      verb: "Pull the halyard",
      says: () => "Not before eight. The sun may be up, but Dannebrog keeps office hours. Vimplen stays.",
    };
  if (hour === "dark")
    return {
      verb: "Pull the halyard",
      says: () =>
        "After sunset one flies the flag for Fanden, and he has enough support as it is. Vimplen stays.",
    };
  return null;
});

/** Uses of `name` in quick succession, this one included: a trampoline takes one higher each time. */
const rows = new Map<string, { n: number; at: number }>();
const ROW_MS = 1400;
function inARow(name: string): number {
  const now = performance.now();
  const before = rows.get(name);
  const n = before && now - before.at < ROW_MS ? before.n + 1 : 1;
  rows.set(name, { n, at: now });
  return n;
}

/** Where the gnome turns up, by way: on the duck house, the kro's roof, the hen house and the ice-cream van. */
export const GNOME_SPOTS: readonly { x: number; y: number }[] = [
  { x: 61.5, y: -6.9 },
  { x: 63.7, y: -15.4 },
  { x: 56.5, y: -1.6 },
  { x: 59.3, y: 0.1 },
];
/** Seconds he stays away. */
export const GNOME_AWAY = 120;
/** Seconds the ball is in the air, and until it lies ready again. */
export const BALL_FLIGHT = 0.55;
export const BALL_BACK = 7;

const chance = (from: number, to: number): number => from + Math.random() * (to - from);
const times = <T>(n: number, of: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => of(i));

const quack = (after: number): Note[] => {
  const hz = chance(300, 430);
  return [
    { after, secs: 0.15, gain: 0.13, hz, slide: 0.7, wave: "sawtooth" },
    { after, secs: 0.13, gain: 0.3, round: 1300, narrow: 5, slide: 0.7 },
  ];
};
/** A hen: a few clucks, and what she thinks of it. */
const cackle = (after: number): Note[] => {
  const hz = chance(560, 700);
  return [
    ...times(3, (i): Note => ({
      after: after + i * 0.16,
      secs: 0.08,
      gain: 0.14,
      hz,
      slide: 0.75,
      wave: "triangle",
    })),
    { after: after + 0.5, secs: 0.3, gain: 0.18, hz: hz * 0.9, slide: 1.5, wave: "triangle" },
  ];
};
const breath = (after: number, secs: number, round: number, gain: number, narrow = 1): Note => ({
  after,
  secs,
  round,
  gain,
  narrow,
});
const knock = (after: number, hz: number, gain: number): Note => ({
  after,
  secs: 0.12,
  hz,
  gain,
  over: WOOD,
});
const chink = (after: number, hz: number, gain: number, secs = 0.35): Note => ({
  after,
  secs,
  hz,
  gain,
  over: BAR,
});

/** Hand over hand, the snap hooks against the pole, and then the cloth. */
const hoisting = (): Note[] => [
  ...times(9, (i) => chink(i * 0.27, chance(1500, 1900), 0.1, 0.09)),
  ...times(4, (i) => breath(2.5 + i * 0.22, 0.18, 480, 0.3, 0.7)),
];
/** Only the line against the pole, and vimplen shaking itself. */
const halyard = (): Note[] => [
  ...times(3, (i) => chink(i * 0.16, chance(1500, 1900), 0.12, 0.09)),
  breath(0.35, 0.2, 700, 0.12, 0.7),
];

/** What each use sounds like, by the thing's name. */
const NOTES: Record<string, (way: number) => readonly Note[]> = {
  // Three slow strokes, with the hum a bell has an octave under its note.
  tower: () =>
    times(3, (i) => i * 2.1).flatMap((after): Note[] => [
      { after, secs: 5, gain: 1.3, hz: 392, over: BRONZE },
      { after, secs: 6, gain: 0.5, hz: 196, swell: 0.05 },
    ]),
  flag: () => (mayFly() ? hoisting() : halyard()),
  feeder: () => [
    ...times(3, (i) => knock(i * 0.12, 420, 0.2)),
    ...times(9, () => breath(chance(0.45, 1), 0.04, 3200, 0.2, 2)),
    ...times(11, (i) => i * 0.31 + chance(1, 1.2)).flatMap(quack),
  ],
  stall: () => [
    knock(0, 300, 0.3),
    breath(0.06, 0.1, 1800, 0.15),
    chink(0.6, 2150, 0.3),
    chink(0.68, 1700, 0.2),
  ],
  van: () => times(6, (i): Note => ({ after: i * 0.21, secs: 0.8, gain: 0.55, hz: 1318, over: BRONZE })),
  goal: (way) => {
    const shot: Note[] = [{ secs: 0.13, gain: 0.8, hz: 95, slide: 0.5 }, breath(0, 0.06, 500, 0.5)];
    if (way === 0) return [...shot, breath(BALL_FLIGHT, 0.4, 2600, 0.35, 0.7)];
    if (way === 1) return [...shot, chink(BALL_FLIGHT, 610, 0.6, 1.4)];
    const crash = BALL_FLIGHT + 0.15;
    return [
      ...shot,
      breath(crash, 0.3, 6000, 0.7, 0.6),
      ...times(12, () => chink(chance(crash, crash + 0.7), chance(2400, 6200), 0.12, chance(0.15, 0.5))),
    ];
  },
  trampoline: () => {
    const up = 2 ** ((Math.min(8, inARow("trampoline")) * 2) / 12);
    return [
      { secs: 0.34, gain: 0.5, hz: 95 * up, slide: 2.4, wave: "triangle" },
      { after: 0.06, secs: 0.4, gain: 0.2, hz: 260 * up, slide: 0.45 },
    ];
  },
  radio: () => [knock(0, 700, 0.25)],
  coop: (way) => [
    { secs: 0.4, gain: 0.05, hz: 230, slide: 1.7, wave: "sawtooth" },
    knock(0.42, 260, 0.3),
    ...times(way === 1 ? 5 : 2, (i) => 0.6 + i * 0.45).flatMap(cackle),
  ],
  // It coughs twice, catches, and settles; and there is always one bang.
  tractor: () => [
    ...[0, 0.5].map((after) => breath(after, 0.2, 220, 0.6)),
    ...times(48, (i) => 1 + i * 0.145 + 0.5 * Math.exp(-i / 4)).flatMap((after): Note[] => [
      { after, secs: 0.1, gain: 0.3, hz: 64, slide: 0.6, wave: "square" },
      breath(after, 0.06, 340, 0.2),
    ]),
    breath(8.3, 0.22, 700, 1.1, 0.6),
  ],
  dung: () => [
    { ...breath(0, 0.28, 620, 0.6, 3), slide: 0.35 },
    { ...breath(0.35, 0.2, 420, 0.5, 3), slide: 0.4 },
    ...[196, 211, 233].map((hz, i): Note => ({
      after: 0.8 + i * 1.3,
      secs: 15 + i * 2,
      gain: 0.02,
      hz,
      wave: "sawtooth",
      swell: 2,
      held: true,
    })),
  ],
  post: () => [
    chink(0, 520, 0.25, 0.15),
    knock(0.03, 800, 0.3),
    chink(0.35, 480, 0.3, 0.15),
    breath(0.95, 0.09, 320, 0.4),
  ],
  bike: () => [chink(0, 2350, 0.3, 0.6), chink(0.17, 2350, 0.3, 0.8)],
  gnome: () => [{ secs: 0.09, gain: 0.4, hz: 280, slide: 3 }],
};

/** A crowd at a table: "skååål", from the chest, on whatever note each of them finds. */
function skaal(at: { x: number; y: number }): void {
  const secs = 1.25;
  playThing(at, [
    ...times(10, () => chink(chance(0, 0.45), chance(2500, 3700), 0.13)),
    breath(0.55, 0.12, 5200, 0.25),
  ]);
  soundAt(at, secs + 0.7, (ac, to, now) => {
    const start = now + 0.64;
    // The å, by the two pitches a mouth makes of it; it closes on the l.
    const mouths = [460, 820].map((hz) => {
      const mouth = ac.createBiquadFilter();
      mouth.type = "bandpass";
      mouth.frequency.setValueAtTime(hz, start);
      mouth.frequency.linearRampToValueAtTime(hz * 0.72, start + secs);
      mouth.Q.value = 5;
      const loud = ac.createGain();
      loud.gain.setValueAtTime(0.0001, start);
      loud.gain.linearRampToValueAtTime(0.9, start + 0.12);
      loud.gain.setValueAtTime(0.9, start + secs * 0.55);
      loud.gain.exponentialRampToValueAtTime(0.0001, start + secs);
      mouth.connect(loud).connect(to);
      return mouth;
    });
    return [98, 117, 131, 147, 196, 223].map((hz) => {
      const voice = ac.createOscillator();
      voice.type = "sawtooth";
      voice.frequency.setValueAtTime(hz * chance(0.96, 1.04), start);
      voice.frequency.linearRampToValueAtTime(hz * 0.93, start + secs);
      for (const mouth of mouths) voice.connect(mouth);
      voice.start(start + chance(0, 0.07));
      voice.stop(start + secs + 0.05);
      return voice;
    });
  });
}

/** The bus on Fælledvej: nearer, a gear down, and on. */
function busPasses(): void {
  const road = { x: 66, y: 5 };
  const engine = (after: number, secs: number, hz: number, slide: number, gain: number): Note[] => [
    { after, secs, hz, slide, gain, wave: "sawtooth", swell: secs * 0.6 },
    { after, secs, hz: hz * 1.5, slide, gain: gain * 0.4, wave: "square", swell: secs * 0.6 },
  ];
  playThing(road, [
    ...engine(0, 4.2, 62, 0.75, 0.35),
    breath(3.7, 0.5, 3800, 0.18, 0.8),
    ...engine(4, 1.2, 44, 1.5, 0.45),
    ...engine(5, 4.5, 50, 1.45, 0.3),
  ]);
}

// MARK: The radio

const REST = 99;
/** The tune: semitones over its key, and how many eighths each is held. */
const TUNE = [
  4,
  1,
  7,
  1,
  9,
  1,
  7,
  1,
  12,
  3,
  REST,
  1,
  11,
  1,
  9,
  1,
  7,
  1,
  4,
  1,
  2,
  3,
  REST,
  1,
  2,
  1,
  5,
  1,
  9,
  1,
  5,
  1,
  11,
  2,
  9,
  2,
  7,
  1,
  9,
  1,
  7,
  1,
  2,
  1,
  4,
  3,
  REST,
  1,
];
/** The bass's two notes for each bar of four eighths. */
const BASS = [0, 7, 0, 7, 7, 2, 7, 2, 5, 0, 7, 2, 0, 7, 0, 7].map((n) => n - 24);
const KEY_HZ = 392;
const EIGHTH = 0.23;
const TUNE_SECS = TUNE.reduce((n, long, i) => (i % 2 ? n + long : n), 0) * EIGHTH;
/** Between one time through and the next, in seconds: Kaj's station likes a pause. */
const PAUSE = 1.6;

/** Once through the tune, out of a loudspeaker the size of a saucer. */
function playTune(at: { x: number; y: number }): Playing | null {
  return soundAt(at, TUNE_SECS, (ac, to, now) => {
    const tin = ac.createBiquadFilter();
    tin.type = "bandpass";
    tin.frequency.value = 1500;
    tin.Q.value = 0.8;
    tin.connect(to);
    const sources: AudioScheduledSourceNode[] = [];
    const note = (semitones: number, after: number, secs: number, gain: number, wave: OscillatorType) => {
      const src = ac.createOscillator();
      src.type = wave;
      src.frequency.value = KEY_HZ * 2 ** (semitones / 12);
      const loud = ac.createGain();
      loud.gain.setValueAtTime(0.0001, now + after);
      loud.gain.linearRampToValueAtTime(gain, now + after + 0.02);
      loud.gain.setValueAtTime(gain, now + after + secs * 0.7);
      loud.gain.exponentialRampToValueAtTime(0.0001, now + after + secs);
      src.connect(loud).connect(tin);
      src.start(now + after);
      src.stop(now + after + secs + 0.02);
      sources.push(src);
    };
    let eighths = 0;
    for (let i = 0; i < TUNE.length; i += 2) {
      const [semitones, long] = [TUNE[i]!, TUNE[i + 1]!];
      if (semitones !== REST) {
        const [after, secs] = [eighths * EIGHTH, long * EIGHTH * 0.95];
        note(semitones, after, secs, 0.16, "sawtooth");
        note(semitones - 5, after, secs, 0.07, "square");
      }
      eighths += long;
    }
    // Oom on the beat, pah off it.
    BASS.forEach((semitones, i) => {
      note(semitones, i * 2 * EIGHTH, EIGHTH * 0.9, 0.4, "triangle");
      for (const third of [16, 19])
        note(semitones - (i % 2 ? 7 : 0) + third, (i * 2 + 1) * EIGHTH, EIGHTH * 0.4, 0.06, "square");
    });
    return sources;
  });
}

let radio: { stop(): void } | null = null;
/** P4, over and over while it is on and somebody is in town to hear it. */
function turnRadio(isOn: boolean, at: { x: number; y: number }): void {
  if (isOn === (radio !== null)) return;
  if (radio) {
    radio.stop();
    radio = null;
    return;
  }
  let tune: Playing | null = null;
  let endsAt = 0;
  const listen = () => {
    if (world.room !== "town" || performance.now() < endsAt) return;
    tune = playTune(at);
    // Out of earshot it is asked again soon, for whoever comes walking.
    endsAt = performance.now() + (tune ? TUNE_SECS + PAUSE : 1) * 1000;
  };
  listen();
  const timer = setInterval(listen, 500);
  radio = {
    stop: () => {
      clearInterval(timer);
      tune?.stop();
    },
  };
}

// MARK: Each use

/** Whoever stands on the trampoline goes up, whoever it was that jumped. */
function hop(): void {
  const mat = LILLE_BY.things.find((t) => t.id === "lille-by.trampoline")!;
  for (const a of world.avatars.values())
    if (a.x >= mat.x && a.x < mat.x + mat.w && a.y >= mat.y && a.y < mat.y + mat.h)
      a.jump = performance.now();
}

/** What goes one way or another by luck, and not in turn. */
const BY_LUCK = ["goal", "table", "dung", "gnome"];

for (const thing of LILLE_BY.things) {
  if (!thing.use) continue;
  const name = thing.id.slice(LILLE_BY.id.length + 1);
  const middle = { x: thing.x + thing.w / 2, y: thing.y + thing.h / 2 };
  const { ways } = thing.use;
  if (BY_LUCK.includes(name)) pickWay(thing.id, () => Math.floor(Math.random() * ways));
  onThing(thing.id, (way, _who, isReplay) => {
    uses.set(name, { way, at: isReplay ? Number.NEGATIVE_INFINITY : performance.now() });
    if (name === "radio") turnRadio(way === 1, middle);
    if (isReplay) return;
    playThing(middle, NOTES[name]?.(way) ?? []);
    if (name === "table") skaal(middle);
    else if (name === "bus") busPasses();
    else if (name === "trampoline") hop();
    else if (name === "gnome")
      playThing(
        GNOME_SPOTS[way]!,
        times(6, (i): Note => ({
          after: 0.4 + i * 0.1,
          secs: 0.08,
          gain: 0.25,
          hz: chance(900, 1300),
          slide: 0.85,
          wave: "triangle",
        })),
      );
  });
}
