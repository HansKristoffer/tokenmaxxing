/** The gamelan in Nusantara Mini: in tune with itself, playable by anybody, and never too loud. */
import { describe, expect, test } from "bun:test";
import { DISTRICTS, thingById } from "@tokenmaxxing/core/district.ts";
import {
  BEAT_MS,
  INSTRUMENTS,
  OCTAVE,
  OMBAK_HZ,
  pitch,
  SLENDRO,
  TONES,
  TUNE_BEATS,
  tuneWay,
  voice,
} from "../src/game/gamelan.ts";
import type { Note } from "../src/game/thing-sounds.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { hear } from "./listen.ts";

installHeadlessGlobals();
const { softly } = await import("../src/game/thing-sounds.ts");
const { NUSANTARA_NOTES } = await import("../src/game/nusantara-sounds.ts");

const cents = (a: number, b: number) => 1200 * Math.log2(b / a);
const thing = (name: string) => thingById(`nusantara-mini.${name}`)!;

describe("the tuning", () => {
  test("is slendro: five steps of about 240 cents, no two the same, and an octave a little wide", () => {
    const scale = [...Object.values(SLENDRO), SLENDRO.ji * OCTAVE];
    const steps = scale.slice(1).map((hz, i) => cents(scale[i]!, hz));
    for (const step of steps) {
      expect(step).toBeGreaterThan(225);
      expect(step).toBeLessThan(260);
    }
    expect(new Set(steps.map((s) => s.toFixed(1))).size).toBe(5);
    expect(cents(1, OCTAVE)).toBeGreaterThan(1200);
    expect(cents(1, OCTAVE)).toBeLessThan(1225);
  });

  test("every instrument has a voice for each of its keys, at the pitch its key names", () => {
    for (const name of INSTRUMENTS) {
      const { ways, keys } = thing(name).use!;
      expect(keys?.length, name).toBe(ways);
      for (let way = 0; way < ways; way++) {
        const notes = voice(name, way);
        expect(notes?.length, `${name} ${way}`).toBeGreaterThan(0);
        if (name === "kendang") continue;
        const [degree, octave] = TONES[name][way]!;
        const pitched = notes!.filter((n) => n.hz !== undefined);
        for (const n of pitched) expect(n.hz, `${name} ${way}`).toBeCloseTo(pitch(degree, octave), 6);
        if (name !== "gong") expect(keys![way]!.replace(/[↑↓]/, ""), `${name} ${way}`).toBe(degree);
      }
      expect(voice(name, ways)).toBeNull();
    }
  });

  test("the angklung hang in the gamelan's own notes", () => {
    const bronze = new Set(
      [...TONES.demung, ...TONES.saron, ...TONES.bonang].map((t) => pitch(...t).toFixed(3)),
    );
    for (const tone of TONES["angklung-1"]) expect(bronze.has(pitch(...tone).toFixed(3))).toBe(true);
    // Between them the two racks go up the scale without a gap.
    const both = [...TONES["angklung-1"], ...TONES["angklung-2"]].map((t) => pitch(...t));
    for (let i = 1; i < both.length; i++) expect(cents(both[i - 1]!, both[i]!)).toBeWithin(225, 262);
  });

  test("bronze does not ring in whole numbers, and the gong beats slowly", () => {
    const over = (name: "demung" | "bonang" | "gong") => voice(name, 0)![0]!.over!;
    for (const name of ["demung", "bonang"] as const)
      expect(
        over(name).every(([times]) => Math.abs(times - Math.round(times)) > 0.02),
        name,
      ).toBe(true);
    const hz = pitch(...TONES.gong[0]);
    expect(hz).toBeWithin(45, 70);
    expect((over("gong")[0]![0] - 1) * hz).toBeCloseTo(OMBAK_HZ, 6);
    expect(OMBAK_HZ).toBeWithin(1, 3);
  });
});

describe("the tune", () => {
  const ms = Array.from({ length: TUNE_BEATS * 2 }, (_, half) => (half * BEAT_MS) / 2);

  test("has a note for every instrument at every moment, and comes round", () => {
    for (const name of INSTRUMENTS)
      for (const at of [...ms, 1_800_000_000_123]) {
        const way = tuneWay(name, at);
        expect(way, name).toBeWithin(0, thing(name).use!.ways);
        if (at < 1e9) expect(tuneWay(name, at + TUNE_BEATS * BEAT_MS), name).toBe(way);
      }
  });

  test("whoever is a little early or late plays the same note", () => {
    for (const name of ["demung", "saron", "angklung-1"] as const)
      for (let beat = 0; beat < TUNE_BEATS; beat++) {
        const on = tuneWay(name, beat * BEAT_MS);
        for (const off of [-0.4, 0.4]) expect(tuneWay(name, (beat + off) * BEAT_MS)).toBe(on);
      }
  });

  test("the saron plays the demung's tune an octave up, and the bonang runs ahead of both", () => {
    const degree = (name: "demung" | "saron" | "bonang", at: number) => TONES[name][tuneWay(name, at)]![0];
    let ahead = 0;
    for (let beat = 0; beat < TUNE_BEATS; beat++) {
      const at = beat * BEAT_MS;
      expect(degree("saron", at)).toBe(degree("demung", at));
      // Half a beat before a pair begins the bonang already has its first note.
      if (beat % 2 === 0) expect(degree("bonang", at - BEAT_MS / 2)).toBe(degree("demung", at));
      if (degree("bonang", at) === degree("demung", at + BEAT_MS)) ahead++;
    }
    expect(ahead).toBeGreaterThan(TUNE_BEATS / 3);
  });
});

describe("how loud it gets", () => {
  const RATE = 11_025;
  const peakOf = (x: Float32Array) => x.reduce((a, b) => Math.max(a, Math.abs(b)), 0);

  test("everything that can be used in the quarter has its sounds, and none is louder alone than a bell beside you", () => {
    const quarter = DISTRICTS.find((d) => d.id === "nusantara-mini")!;
    const silent: string[] = [];
    for (const t of quarter.things) {
      if (!t.use) continue;
      const name = t.id.split(".")[1]!;
      const ways: readonly (readonly Note[])[] | undefined = (INSTRUMENTS as readonly string[]).includes(name)
        ? Array.from({ length: t.use.ways }, (_, way) => voice(name as "gong", way)!)
        : NUSANTARA_NOTES[name];
      if (!ways) {
        silent.push(name);
        continue;
      }
      expect(ways.length, name).toBe(t.use.ways);
      for (const notes of ways) {
        const secs = Math.max(...notes.map((n) => (n.after ?? 0) + n.secs));
        const out = new Float32Array(Math.ceil(Math.min(secs, 6) * RATE));
        hear(out, RATE, notes);
        expect(peakOf(out), name).toBeWithin(0.02, 2.2);
      }
    }
    // The lanterns share one sound.
    expect(silent.every((n) => n.startsWith("lantern"))).toBe(true);
  });

  test("a full hall never clips: what leaves for the speakers stays under full, and is itself while it is quiet", () => {
    // Every instrument, two players at each, as fast as the server lets them, all beside you.
    const out = new Float32Array(6 * RATE);
    for (const name of INSTRUMENTS)
      for (let k = 0; k < 6 * 4 * 2; k++) {
        const from = k / 8;
        hear(out, RATE, voice(name, tuneWay(name, from * 1000))!, from, 0.5);
      }
    expect(peakOf(out)).toBeGreaterThan(1);
    expect(peakOf(out.map(softly))).toBeLessThan(1);
    for (const x of [0, 0.2, -0.65]) expect(softly(x)).toBe(x);
    expect(softly(50)).toBeLessThan(1);
    expect(softly(-3)).toBe(-softly(3));
    // It bends, it does not jump.
    for (let x = 0; x < 6; x += 0.01) expect(softly(x + 0.01)).toBeGreaterThanOrEqual(softly(x));
  });
});
