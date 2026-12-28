/**
 * What one hears of Nusantara Mini when somebody uses something there: the gamelan and the angklung in their own tuning
 * (`gamelan.ts`), and the kitchen, the minibus and the rest as lists of notes. Whatever draws the quarter, this is one and
 * the same, so it is turned on once, when the game starts.
 */
import { thingById } from "@tokenmaxxing/core/district.ts";
import { INSTRUMENTS, type Instrument, pitch, SLENDRO, tuneWay, voice } from "./gamelan.ts";
import { BAR, type Note, type Playing, playThing, WOOD } from "./thing-sounds.ts";
import { onThing, pickWay } from "./things.ts";
import { serverNow } from "./world.ts";

const idOf = (name: string): string => `nusantara-mini.${name}`;

/** A row of notes `every` seconds, each a pitch or null for a rest. */
const line = (
  every: number,
  hz: readonly (number | null)[],
  like: Omit<Note, "after" | "hz">,
  from = 0,
): Note[] => hz.flatMap((f, i) => (f === null ? [] : [{ ...like, after: from + i * every, hz: f }]));
/** The same strokes at given times. */
const beats = (times: readonly number[], like: Omit<Note, "after">): Note[] =>
  times.map((after) => ({ ...like, after }));

const SCALE = [
  ...Object.values(SLENDRO),
  ...(["ji", "ro", "lu", "ma", "nem"] as const).map((d) => pitch(d, 1)),
];

// MARK: The minibus

const DANGDUT_BEAT = 0.47;
const [A2, E2, F2, A4, B4, C5, D5, E5, F5] = [110, 82.4, 87.3, 440, 493.9, 523.3, 587.3, 659.3, 698.5];
const STEP_16 = 0.115;
const angkot: readonly (readonly Note[])[] = [
  // Dangdut: the drum that gives it its name, a walking bass, a flute that slides into everything.
  [
    ...Array.from({ length: 8 }, (_, i) => i * 2 * DANGDUT_BEAT).flatMap((t): Note[] => [
      { after: t, hz: 96, slide: 1.9, secs: 0.3, gain: 0.5 },
      { after: t + DANGDUT_BEAT * 0.5, secs: 0.05, round: 2600, gain: 0.3 },
      { after: t + DANGDUT_BEAT, hz: 190, slide: 0.7, secs: 0.16, gain: 0.3 },
      { after: t + DANGDUT_BEAT * 1.5, hz: 92, slide: 2.1, secs: 0.34, gain: 0.45 },
    ]),
    ...line(DANGDUT_BEAT, [A2, null, A2, E2, F2, null, F2, A2, E2, null, E2, E2, A2, E2, A2, null], {
      secs: 0.42,
      wave: "triangle",
      gain: 0.3,
    }),
    ...line(DANGDUT_BEAT, [A4, C5, B4, A4, F5, E5, D5, C5, B4, D5, C5, B4, A4, null, E5, A4], {
      secs: 0.5,
      swell: 0.05,
      slide: 1.012,
      wave: "triangle",
      gain: 0.2,
    }),
  ],
  // A remix: four on the floor, and a line that has been through several phones.
  [
    ...beats(
      Array.from({ length: 16 }, (_, i) => i * STEP_16 * 4),
      { hz: 130, slide: 0.36, secs: 0.2, gain: 0.6 },
    ),
    ...beats(
      Array.from({ length: 16 }, (_, i) => (i * 4 + 2) * STEP_16),
      { secs: 0.05, round: 7000, narrow: 1.5, gain: 0.18 },
    ),
    ...line(
      STEP_16 * 2,
      [
        A4,
        A4,
        E5,
        A4,
        C5,
        null,
        D5,
        C5,
        A4,
        A4,
        E5,
        F5,
        E5,
        null,
        C5,
        B4,
        A4,
        A4,
        E5,
        A4,
        C5,
        null,
        D5,
        E5,
        F5,
        E5,
        D5,
        C5,
        B4,
        D5,
        A4,
        null,
      ],
      { secs: 0.17, wave: "sawtooth", gain: 0.09, over: [[1.008, 1, 1]] },
    ),
  ],
  // Telolet.
  line(0.17, [466, 587, 698, 932, 698, 587, 466, null, 466, 698, 587, 932, 698, null, 587, 466], {
    secs: 0.17,
    held: true,
    swell: 0.012,
    wave: "sawtooth",
    gain: 0.12,
    over: [
      [1.006, 1, 1],
      [2.003, 0.4, 1],
    ],
  }),
];

// MARK: The wayang

/** The dalang knocks on the puppet chest with a mallet between his toes. */
const chest = (times: readonly number[], gain = 0.4): Note[] =>
  beats(times, { hz: 310, slide: 0.8, secs: 0.09, gain, over: WOOD });
const soft = { secs: 2.2, gain: 0.13, over: BAR } as const;
const KNOCKS = 0.62;
const wayang: readonly (readonly Note[])[] = [
  // The world begins: slowly.
  [
    ...chest([0, 0.9, 1.5, 1.9, 2.15, 2.3, 2.4]),
    ...line(
      1.4,
      [5, 7, 6, 5, 3, 5, 4, 2, 3, 5, 6, 5, 3, 2, 0].map((i) => SCALE[i]!),
      soft,
      3,
    ),
  ],
  // The battle: the knocks are the blows.
  [
    ...chest(
      Array.from({ length: 30 }, (_, i) => i * 0.34 + (i % 3) * 0.05),
      0.34,
    ),
    ...line(
      0.34,
      [5, 5, 7, 5, 8, 7, 5, 4, 5, 5, 7, 8, 9, 8, 7, 5, 4, 5, 3, 4, 5].map((i) => SCALE[i]!),
      {
        ...soft,
        secs: 0.6,
      },
    ),
  ],
  // The clowns come on: a walk with a bounce in it.
  [
    ...chest([0, 0.3, 0.6, 1.8, 2.1, 2.4]),
    ...line(
      KNOCKS / 2,
      [
        2,
        null,
        4,
        null,
        5,
        4,
        2,
        null,
        3,
        null,
        5,
        null,
        7,
        5,
        3,
        null,
        2,
        null,
        4,
        5,
        7,
        null,
        5,
        4,
        2,
        null,
        0,
        null,
      ].map((i) => (i === null ? null : SCALE[i]!)),
      { ...soft, secs: 0.7, gain: 0.17 },
      2.8,
    ),
  ],
];

// MARK: Everything else

const drip = (after: number, hz: number): Note => ({ after, hz, slide: 1.7, secs: 0.07, gain: 0.2 });
const splash: Note = { secs: 0.5, round: 900, slide: 0.5, gain: 0.35, swell: 0.03 };
const tok = (after: number): Note => ({ after, hz: 520, slide: 0.93, secs: 0.2, gain: 0.55, over: WOOD });
/** Bites of a crunch: when, and how bright. */
const BITES = [0, 0.03, 0.05, 0.09, 0.12, 0.13, 0.19, 0.24, 0.26, 0.33, 0.41, 0.46, 0.55, 0.7];
const TINS = [610, 840, 720, 1130, 560, 930, 780, 1010, 660];
const gust: Note = { secs: 3.4, round: 520, slide: 1.6, narrow: 0.8, swell: 1.2, gain: 0.22 };

/** What each thing sounds like, a list of notes for each of its ways. */
export const NUSANTARA_NOTES: Readonly<Record<string, readonly (readonly Note[])[]>> = {
  angkot,
  kelir: wayang,
  lesung: [
    [{ hz: 176, slide: 0.85, secs: 0.34, gain: 0.55, over: WOOD }],
    [{ hz: 760, slide: 0.9, secs: 0.1, gain: 0.4, over: WOOD }],
    [{ hz: 112, slide: 0.8, secs: 0.42, gain: 0.65, over: WOOD }],
  ],
  vat: [
    [splash],
    ...[0, 1, 2].map((): Note[] => [splash, drip(0.7, 900), drip(0.95, 760), drip(1.35, 1050)]),
  ],
  sate: [
    [
      ...beats([0, 0.28, 0.56, 0.84], { secs: 0.22, round: 500, slide: 1.8, swell: 0.08, gain: 0.35 }),
      { after: 0.3, secs: 1.8, round: 5200, narrow: 0.7, swell: 0.3, gain: 0.2 },
    ],
  ],
  krupuk: [
    BITES.map((after, i): Note => ({
      after,
      secs: 0.045,
      round: 1800 + ((i * 1370) % 4200),
      narrow: 1.2,
      gain: 0.95,
    })),
  ],
  bakso: [beats([0, 0.24, 0.48], { hz: 2480, secs: 0.7, gain: 0.3, over: BAR })],
  jukung: [[{ ...splash, gain: 0.25 }, { ...tok(0.35), hz: 240, gain: 0.3 }, drip(0.6, 820)]],
  "becak-bell": [
    beats(
      [0, 1].flatMap((ring) => Array.from({ length: 9 }, (_, i) => ring * 0.55 + i * 0.042)),
      { hz: 2050, secs: 0.12, gain: 0.2, over: BAR },
    ),
  ],
  kentongan: [
    // Doro muluk, the doves fly up: slow, then all at once.
    [0, 0.8, 1.5, 2.05, 2.45, 2.7, 2.88, 3.0, 3.1].map(tok),
    [0, 0.22, 0.9, 1.12, 1.8, 2.02].map(tok),
  ],
  islands: [
    line(
      0.22,
      Array.from({ length: 17 }, (_, i) => SCALE[Math.min(9, Math.floor(i * 0.56))]!),
      { ...soft, secs: 1.3 },
    ),
  ],
  layangan: [
    beats([0, 0.06, 0.12, 0.18, 0.24, 0.3, 0.36, 0.42], { secs: 0.02, round: 3000, gain: 0.2 }),
    [gust],
    [gust, { ...gust, after: 1.6 }],
    // The bow on its back: two notes that lean on each other.
    [
      gust,
      {
        after: 1,
        hz: 186,
        slide: 1.06,
        secs: 13,
        swell: 2,
        held: true,
        wave: "sawtooth",
        gain: 0.045,
        over: [[1.013, 1, 1]],
      },
    ],
  ],
  tali: [
    [
      ...TINS.map((hz, i): Note => ({ after: i * 0.085, hz, secs: 0.22, gain: 0.24, over: BAR })),
      ...Array.from({ length: 10 }, (_, i): Note => ({
        after: 0.4 + i * 0.13,
        hz: 3100 + ((i * 670) % 1500),
        slide: 1.25,
        secs: 0.06,
        gain: 0.09,
      })),
    ],
  ],
};
const LANTERNS = ["lantern-w1", "lantern-w2", "lantern-n1", "lantern-n2"];
/** The match, and then a soft note for each lantern that takes. */
const LIGHTING: readonly (readonly Note[])[] = [
  [{ secs: 0.4, round: 1400, slide: 0.5, gain: 0.12, swell: 0.1 }],
  [
    { secs: 0.35, round: 4200, slide: 0.6, gain: 0.25, swell: 0.02 },
    ...line(
      0.28,
      [0, 2, 3, 5, 7, 8].map((i) => SCALE[i]!),
      { ...soft, secs: 1.8, gain: 0.1 },
      0.4,
    ),
  ],
];

/** How quickly the hand that strikes the next bar damps the last one. */
const DAMP_SECS = 0.12;
/** What rings on whoever plays on: a gong and a kettle are left to it. */
const DAMPED: readonly Instrument[] = ["demung", "saron", "angklung-1", "angklung-2"];
/** Kinds of a tune one does not hear twice at once: starting one ends the last. */
const TAKES_OVER = new Set(["angkot", "kelir", "layangan"]);

let isOn = false;
/** From now on the quarter is heard. Turned on once; it is silent by itself whenever one is not in town. */
export function hearNusantara(): void {
  if (isOn) return;
  isOn = true;
  const middle = (name: string) => {
    const { x, y, w, h } = thingById(idOf(name))!;
    return { x: x + w / 2, y: y + h / 2 };
  };
  for (const name of INSTRUMENTS) {
    const at = middle(name);
    const last = new Map<number | null, Playing | null>();
    onThing(idOf(name), (way, who, isReplay) => {
      const notes = voice(name, way);
      if (isReplay || !notes) return;
      if (DAMPED.includes(name)) last.get(who)?.stop(DAMP_SECS);
      last.set(who, playThing(at, notes));
    });
    pickWay(idOf(name), () => tuneWay(name, serverNow()));
  }
  const once = (name: string, ways: readonly (readonly Note[])[]) => {
    const at = middle(name);
    let last: Playing | null = null;
    onThing(idOf(name), (way, _who, isReplay) => {
      if (isReplay) return;
      if (TAKES_OVER.has(name)) last?.stop(0.3);
      last = playThing(at, ways[way] ?? ways[0]!);
    });
  };
  for (const [name, ways] of Object.entries(NUSANTARA_NOTES)) once(name, ways);
  for (const name of LANTERNS) {
    once(name, LIGHTING);
    // E lights them, however they were left.
    pickWay(idOf(name), () => 1);
  }
}
