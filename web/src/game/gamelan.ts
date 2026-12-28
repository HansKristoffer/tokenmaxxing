/**
 * The gamelan in Nusantara Mini's pendopo, and the angklung across the water: how it is tuned, what each instrument
 * sounds like, and the tune plain E plays along with. All of it is worked out here and nothing is played:
 * `nusantara-sounds.ts` does that.
 *
 * The scale is slendro, five steps to the octave and none of them equal, set by ear for this set as every gamelan's is.
 * The octave is a little wide. The angklung hang in the same scale, the old way, so everybody is in tune with everybody.
 *
 * The tune runs on the server's clock, so whoever presses E plays the note it has now: strangers who never spoke play
 * in unison, with the bonang running ahead of them.
 */
import type { Note, Overtones } from "./thing-sounds.ts";

/** The scale's names and pitches in Hz, in the octave the demung plays. */
export const SLENDRO = { ji: 270, ro: 310, lu: 357, ma: 411, nem: 470 } as const;
export type Degree = keyof typeof SLENDRO;
/** From a note to the one of its name above it: wider than twice. */
export const OCTAVE = 544 / 270;
export const pitch = (degree: Degree, octave: number): number => SLENDRO[degree] * OCTAVE ** octave;

type Tone = readonly [degree: Degree, octave: number];
const row = (octave: number, ...degrees: Degree[]): Tone[] => degrees.map((d) => [d, octave]);

/** What each way of an instrument sounds, in the order of its keys. The kendang has no pitch. */
export const TONES = {
  gong: [
    ["nem", -3],
    ["ro", -2],
  ],
  kenong: row(1, "ro", "ma", "nem"),
  demung: [["nem", -1], ...row(0, "ji", "ro", "lu", "ma", "nem"), ["ji", 1]],
  saron: [["nem", 0], ...row(1, "ji", "ro", "lu", "ma", "nem"), ["ji", 2]],
  bonang: [...row(0, "ji", "ro", "lu", "ma", "nem"), ...row(1, "ji", "ro", "lu", "ma", "nem")],
  "angklung-1": row(1, "ji", "ro", "lu", "ma"),
  "angklung-2": [["nem", 1], ...row(2, "ji", "ro", "lu")],
} as const satisfies Record<string, readonly Tone[]>;
type Pitched = keyof typeof TONES;
export type Instrument = Pitched | "kendang";
export const INSTRUMENTS: readonly Instrument[] = [...(Object.keys(TONES) as Pitched[]), "kendang"];

// MARK: The voices

/** A bronze bar over its trough, and a kettle on its cords: neither rings in whole numbers. */
const SARON: Overtones = [
  [2.39, 0.1, 0.3],
  [2.78, 0.26, 0.22],
  [4.75, 0.1, 0.1],
  [5.91, 0.07, 0.06],
];
const KETTLE: Overtones = [
  [1.52, 0.3, 0.4],
  [3.46, 0.2, 0.2],
  [3.92, 0.12, 0.14],
];
/** How often the big gong's sound swells and sinks in a second: its ombak, the wave in it. */
export const OMBAK_HZ = 1.7;
/**
 * A gong: each of its lowest two sounds is two, a hair apart, and it is the hair that makes the wave. What lies over
 * them is what one hears of it on a laptop.
 */
const gongOver = (hz: number): Overtones => {
  const hair = OMBAK_HZ / hz;
  return [
    [1 + hair, 0.8, 0.95],
    [1.48, 0.22, 0.6],
    [2, 0.5, 0.7],
    [2 + hair, 0.4, 0.66],
    [2.67, 0.24, 0.42],
    [3.02, 0.22, 0.36],
    [4.1, 0.14, 0.2],
    [5.3, 0.08, 0.12],
  ];
};
/** Two tubes of bamboo to a frame, the short one an octave over the long. */
const TUBES: Overtones = [[OCTAVE, 0.55, 0.8]];

/** The knock of the mallet, before the note. */
const knock = (round: number, gain: number): Note => ({ secs: 0.035, round, narrow: 1.4, gain });

const KENDANG: readonly (readonly Note[])[] = [
  // Dhah, the open bass; tak, a slap; thung, the ring of the small end; dlang, both hands.
  [{ hz: 158, slide: 0.46, secs: 0.36, gain: 0.62 }, knock(700, 0.3)],
  [
    { secs: 0.07, round: 2300, narrow: 1.6, gain: 0.55 },
    { hz: 620, slide: 0.8, secs: 0.06, gain: 0.22 },
  ],
  [{ hz: 208, slide: 0.94, secs: 0.44, gain: 0.45, over: [[1.51, 0.25, 0.4]] }, knock(1200, 0.12)],
  [
    { hz: 132, slide: 1.35, secs: 0.3, gain: 0.5 },
    { after: 0.03, hz: 330, slide: 0.9, secs: 0.2, gain: 0.28 },
    knock(1500, 0.25),
  ],
];

/** Shakes in one go of an angklung, and how far apart. */
const SHAKES = 9;
const SHAKE_SECS = 0.072;

/** The notes that make up way `way` of an instrument, or null when it has no such way. */
export function voice(instrument: Instrument, way: number): readonly Note[] | null {
  if (instrument === "kendang") return KENDANG[way] ?? null;
  const tone: Tone | undefined = TONES[instrument][way];
  if (!tone) return null;
  const hz = pitch(...tone);
  switch (instrument) {
    case "gong":
      return [
        { hz, secs: way ? 6 : 9, gain: way ? 0.5 : 0.62, swell: way ? 0.03 : 0.06, over: gongOver(hz) },
        knock(180, 0.35),
      ];
    case "kenong":
      return [{ hz, secs: 2.6, gain: 0.26, over: KETTLE }, knock(900, 0.12)];
    case "demung":
      return [{ hz, secs: 2.4, gain: 0.42, over: SARON }, knock(1100, 0.16)];
    case "saron":
      return [{ hz, secs: 1.7, gain: 0.26, over: SARON }, knock(2000, 0.12)];
    case "bonang":
      return [{ hz, secs: 1.1, gain: 0.3, over: KETTLE }, knock(1500, 0.1)];
    default:
      return Array.from({ length: SHAKES }, (_, i): Note => ({
        after: i * SHAKE_SECS,
        hz,
        secs: 0.15,
        // It swells as the arm gets going and dies as it stops.
        gain: 0.16 * Math.sin(((i + 1) / (SHAKES + 1)) * Math.PI) ** 0.7,
        over: TUBES,
      }));
  }
}

// MARK: The tune

/**
 * Lancaran Udan Salju, the snowfall: thirty-two beats, a gong at every sixteenth. A dot under a note in the notation is a
 * minus here.
 */
const [LOW, MID, HIGH] = [-1, 0, 1];
const BALUNGAN: readonly Tone[] = [
  ...tones(MID, "lu", "ji", "lu", "ro"),
  ...tones(MID, "lu", "ji", "ro"),
  ["nem", LOW],
  ...tones(MID, "ro", "lu", "ma", "lu"),
  ...tones(MID, "nem", "ma", "lu", "ro"),
  ...tones(MID, "ma", "nem"),
  ["ji", HIGH],
  ...tones(MID, "nem"),
  ...tones(MID, "ma", "lu", "ro", "lu"),
  ...tones(MID, "ma", "lu", "ro", "ji"),
  ...tones(MID, "lu", "ro", "ji"),
  ["nem", LOW],
];
function tones(octave: number, ...degrees: Degree[]): Tone[] {
  return row(octave, ...degrees);
}
export const TUNE_BEATS = BALUNGAN.length;
export const BEAT_MS = 560;
/** Beats to a gatra, the tune's bar: its last note is the one the others lean on. */
const GATRA = 4;

/** What sounds well for a note an instrument does not have: the one two steps off, which Java calls kempyung. */
const KEMPYUNG: Record<Degree, Degree> = { ji: "ma", ro: "nem", lu: "nem", ma: "ro", nem: "lu" };

/** The way of `instrument` for a tone: that very one, or its name in another octave, or the nearest thing to it. */
function wayOf(instrument: Pitched, [degree, octave]: Tone, up = 0): number {
  const all: readonly Tone[] = TONES[instrument];
  const exact = all.findIndex(([d, o]) => d === degree && o === octave + up);
  if (exact >= 0) return exact;
  const named = all.findIndex(([d]) => d === degree);
  if (named >= 0) return named;
  return Math.max(
    0,
    all.findIndex(([d]) => d === KEMPYUNG[degree]),
  );
}
const at = (beat: number): Tone => BALUNGAN[((beat % TUNE_BEATS) + TUNE_BEATS) % TUNE_BEATS]!;
/** The kendang's part, two strokes to a beat, over a gatra. */
const KENDANGAN = [2, 1, 0, 1, 2, 1, 3, 0] as const;

/** Which way of `instrument` the tune has at `ms` on the server's clock: what plain E plays. */
export function tuneWay(instrument: Instrument, ms: number): number {
  const beat = Math.round(ms / BEAT_MS);
  const half = Math.round(ms / (BEAT_MS / 2));
  switch (instrument) {
    // It closes the phrase, whenever that is.
    case "gong":
      return 0;
    case "kendang":
      return KENDANGAN[((half % KENDANGAN.length) + KENDANGAN.length) % KENDANGAN.length]!;
    case "kenong":
      return wayOf(instrument, at(Math.floor(beat / GATRA) * GATRA + GATRA - 1), 1);
    case "bonang": {
      // Mipil: the two notes to come, each twice as fast and played twice, the last of them landing with the tune.
      const pair = Math.floor((half + 1) / 4) * 2;
      return wayOf(instrument, at(pair + ((half + 1) % 2)), pair % GATRA ? 1 : 0);
    }
    case "saron":
      return wayOf(instrument, at(beat), 1);
    default:
      return wayOf(instrument, at(beat));
  }
}
