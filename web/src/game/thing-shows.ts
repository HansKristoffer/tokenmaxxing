/**
 * What a use of a thing shows in the 2D town, in small: how it stands after (`wayOf`), how it shakes or swings, and
 * what comes off it: rings, notes, a puff of smoke, a heart. Its sounds are `thing-sounds.ts`'s, for both renderers.
 * Each is worked out from when it was and the clock, so nothing here is stepped from frame to frame.
 */
import { THINGS, type Thing, thingById } from "@tokenmaxxing/core/district.ts";
import { HALL } from "@tokenmaxxing/core/old-town.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { gull } from "../art/harbour.ts";
import { CHURCH_BELL, churchBell, FLAG_AT, FLAG_FRAMES, flagCloth } from "../art/lilleby.ts";
import {
  duck,
  football,
  gnome,
  heartSprite,
  hen,
  kite,
  noteSprite,
  usbStick,
  wordSprite,
} from "../art/little.ts";
import { CITIES } from "../art/nusantara-ground.ts";
import { C } from "../art/palette.ts";
import { hash } from "../art/pixels.ts";
import { type Frame, inView } from "./frame.ts";
import { drawGlow } from "./glow.ts";
import { BALL_BACK, BALL_FLIGHT, dannebrogNow, GNOME_AWAY, GNOME_SPOTS } from "./lilleby.ts";
import { BARRIER, bellsNow, FROM_THE_WELL, flagsFly, GULLS_FLY } from "./oldtown.ts";
import { onThing } from "./things.ts";

interface Used {
  way: number;
  /** When, on this page's clock; long ago if it was so before one came. */
  at: number;
}
const used = new Map<string, Used>();
/** How long ago `id` was used, in seconds: endlessly, if nobody has. */
const since = (id: string, now: number): number => (now - (used.get(id)?.at ?? -Infinity)) / 1000;

// MARK: How it stands

/** Any of the four lanterns lights all of them. */
const LANTERNS = ["w1", "w2", "n1", "n2"].map((n) => `nusantara-mini.lantern-${n}`);
/** What is seen of a use on another thing: the vat's colour is on the cloth. */
const SHOWS_FOR: Record<string, string> = { "nusantara-mini.batik": "nusantara-mini.vat" };
/** Seconds a use changes the thing's own picture, for those that do and are over by themselves. */
const LASTS: Record<string, number> = {
  "nusantara-mini.kelir": 40,
  "nusantara-mini.angkot": 8,
  "nusantara-mini.krupuk": 1.4,
};

/**
 * How a thing stands now, for its picture. What `stays`: the way it was left. What is over by itself: 0 at rest, and
 * one more than its way while it lasts.
 */
export function wayOf({ id, use }: Thing): number {
  const now = performance.now();
  if (LANTERNS.includes(id)) return lanternsLit() ? 1 : 0;
  if (id === "old-town.flagpole") return flagsFly() ? 0 : 1;
  if (id === "old-town.fog-bell") {
    const lean = leanOf(id, now);
    return lean ? lean + 3 : 0;
  }
  const last = used.get(SHOWS_FOR[id] ?? id);
  if (!last) return 0;
  if (SHOWS_FOR[id] || use?.stays) return last.way;
  return since(id, now) < (LASTS[id] ?? 0) ? last.way + 1 : 0;
}
function lanternsLit(): boolean {
  let last: Used | undefined;
  for (const id of LANTERNS) {
    const u = used.get(id);
    if (u && (!last || u.at > last.at || (u.at === last.at && u.way > last.way))) last = u;
  }
  return last?.way === 1;
}

/** What jiggles where it stands while it sounds, and for how long, in seconds. */
const SHAKES: Record<string, number> = {
  "old-town.organ": 5,
  "old-town.pillory": 0.5,
  "lille-by.tractor": 8,
  "lille-by.van": 1,
  "lille-by.bike": 0.5,
  "lille-by.post": 0.3,
  "lille-by.dung": 0.4,
  "nusantara-mini.lesung": 0.3,
  "nusantara-mini.angkot": 8,
  "nusantara-mini.kenong": 0.3,
  "nusantara-mini.demung": 0.2,
  "nusantara-mini.saron": 0.2,
  "nusantara-mini.kendang": 0.25,
  "nusantara-mini.bonang": 0.2,
  "nusantara-mini.gong": 1.2,
  "nusantara-mini.becak-bell": 0.5,
  "nusantara-mini.kentongan": 0.8,
  "nusantara-mini.angklung-1": 0.6,
  "nusantara-mini.angklung-2": 0.6,
  "nusantara-mini.bakso": 0.5,
};
/** How many pixels a thing is off to the side this frame. */
export function shakeOf(id: string, now: number): number {
  const secs = SHAKES[id];
  return secs && since(id, now) < secs ? Math.round(Math.sin(now / 28)) : 0;
}

const SWING_SECS = 6;
/** How far a bell leans this frame, -2 to 2, dying down after a pull. */
export function leanOf(id: string, now: number): number {
  const t = since(id, now);
  return t < SWING_SECS ? Math.round(Math.sin(t * 7) * 2.4 * (1 - t / SWING_SECS)) : 0;
}

// MARK: What comes off it

type Kind = "note" | "ring" | "puff" | "heart" | "drop" | "word";
/** One small thing let loose at (`x`, `y`), in world pixels, `at` a time: where it is hangs on its age alone. */
interface Bit {
  kind: Kind;
  x: number;
  y: number;
  /** Pixels a second, and what pulls it down. */
  vx: number;
  vy: number;
  pull: number;
  at: number;
  secs: number;
  color: string;
  /** A ring's reach, a puff's size, a drop's. */
  size: number;
  text?: string;
}
let bits: Bit[] = [];
/** More than this at once is a crowd at every instrument, and the oldest go. */
const MOST_BITS = 160;

const loose = (kind: Kind, x: number, y: number, more: Partial<Bit> = {}): void => {
  if (bits.length >= MOST_BITS) bits.shift();
  bits.push({
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    pull: 0,
    at: performance.now(),
    secs: 1,
    color: C.white,
    size: 1,
    ...more,
  });
};
const chance = (from: number, to: number): number => from + Math.random() * (to - from);
const times = (n: number, f: (i: number) => void): void => {
  for (let i = 0; i < n; i++) f(i);
};

const TONES = [
  "#e8b84a",
  "#e2743a",
  "#d8456f",
  "#8a5ac8",
  "#4f86d0",
  "#3fa08a",
  "#7fae3e",
  "#f2d34a",
  "#f28bb2",
  "#9ad1d4",
];
const note = (x: number, y: number, way: number, after = 0): void =>
  loose("note", x + chance(-3, 3), y, {
    vx: chance(-4, 4),
    vy: -15,
    secs: 1.5,
    at: performance.now() + after * 1000,
    color: TONES[way % TONES.length]!,
    size: Math.random() < 0.4 ? 2 : 1,
  });
const ring = (
  x: number,
  y: number,
  size = 26,
  secs = 1.3,
  color = "rgba(255, 246, 214, 0.9)",
  after = 0,
): void => loose("ring", x, y, { size, secs, color, at: performance.now() + after * 1000 });
const puff = (x: number, y: number, color = "#d9d5cf", size = 3, after = 0): void =>
  loose("puff", x + chance(-1, 1), y, {
    vx: chance(2, 7),
    vy: chance(-16, -10),
    secs: chance(1.1, 1.8),
    at: performance.now() + after * 1000,
    color,
    size,
  });
const drops = (n: number, x: number, y: number, colors: readonly string[], up = 50): void =>
  times(n, (i) =>
    loose("drop", x, y, {
      vx: chance(-26, 26),
      vy: -chance(up * 0.5, up),
      pull: 150,
      secs: chance(0.5, 0.9),
      color: colors[i % colors.length]!,
      size: 1 + (i % 2),
    }),
  );
const word = (x: number, y: number, text: string, color: string = C.white): void =>
  loose("word", x, y, { text, color, vy: -7, secs: 1.7 });

/** The middle of a thing's ground in pixels, and the top of it. */
interface Spot {
  x: number;
  y: number;
  top: number;
  foot: number;
}
const spotOf = ({ x, y, w, h, high }: Thing): Spot => {
  const foot = (y + h) * TILE;
  return {
    x: (x + w / 2) * TILE,
    y: (y + h / 2) * TILE,
    top: foot - Math.max(10, Math.min(3, high) * TILE) - 6,
    foot,
  };
};
const spot = (id: string): Spot => spotOf(thingById(id)!);

/** What each use sets loose, once. What has nothing here gives a small ring, so one always sees that it answered. */
const SHOWS: Record<string, (way: number, s: Spot) => void> = {
  "old-town.pillory": (_way, s) => {
    word(s.x, s.top - 4, "MAIN", "#ffb0a0");
    times(3, () => drops(2, s.x, s.top + 8, ["#d8392f", "#8fbf4a"]));
  },
  "old-town.pigs": (_way, s) => loose("heart", s.x - 14, s.foot - 48, { vy: -12, secs: 1.6 }),
  "old-town.organ": (way, s) => {
    times(9, (i) => note(s.x, s.top, way * 2 + i, i * 0.5));
    drops(3, s.x, s.foot - 14, ["#e8b84a"]);
  },
  "old-town.ginger-cat": (_way, s) => loose("heart", s.x - 3, s.foot - 18, { vy: -11, secs: 1.6 }),
  "old-town.grey-cat": (_way, s) => loose("heart", s.x - 3, s.foot - 28, { vy: -11, secs: 1.6 }),
  "old-town.barrier": (_way, s) => word(s.x + 14, s.top - 8, "429", "#ffd98a"),
  "old-town.well": (_way, s) => ring(s.x, s.foot - 14, 14, 1.2),
  "old-town.fog-bell": (_way, s) => times(3, (i) => ring(s.x + 4, s.foot - 20, 54, 1.8, undefined, i * 0.7)),
  "lille-by.tower": (_way, s) =>
    times(3, (i) => ring(s.x, s.foot - 62, 70, 2.2, "rgba(255, 224, 150, 0.8)", i * 2.1)),
  "lille-by.feeder": (_way, s) =>
    times(12, () =>
      loose("drop", s.x - 6, s.foot - 14, {
        vx: chance(-60, -24),
        vy: chance(-40, -20),
        pull: 130,
        secs: 0.9,
        color: "#ecd9a6",
      }),
    ),
  "lille-by.post": (_way, s) => loose("drop", s.x, s.top - 2, { vy: 14, secs: 0.6, color: C.white, size: 4 }),
  "lille-by.van": (_way, s) => times(6, (i) => note(s.x, s.top - 6, i, i * 0.21)),
  "lille-by.table": (_way, s) => {
    times(5, (i) =>
      loose("drop", s.x - 32 + i * 16, s.top, {
        vx: chance(-8, 8),
        vy: -34,
        pull: 110,
        secs: 0.6,
        color: "#f6dc72",
        size: 2,
      }),
    );
    word(s.x, s.top - 8, "SKÅL", "#ffe9a8");
  },
  "lille-by.bike": (_way, s) => times(2, (i) => ring(s.x, s.top + 2, 12, 0.6, undefined, i * 0.17)),
  "lille-by.stall": (_way, s) =>
    loose("drop", s.x, s.top, { vy: -40, pull: 130, secs: 0.75, color: "#e8b84a", size: 3 }),
  "lille-by.dung": (_way, s) => times(7, (i) => puff(s.x + chance(-9, 9), s.top + 4, "#9fb35a", 3, i * 0.35)),
  "lille-by.tractor": (_way, s) =>
    times(30, (i) => puff(s.x + 7, s.top - 4, i === 29 ? "#3b3540" : "#a7a3a0", 2 + (i % 2), 1 + i * 0.25)),
  "lille-by.gnome": (_way, s) => times(4, () => puff(s.x, s.foot - 6, C.white, 2)),
  "nusantara-mini.gong": (way, s) => {
    const color = way ? "rgba(255, 226, 150, 0.7)" : "rgba(255, 210, 110, 0.9)";
    times(way ? 3 : 5, (i) => ring(s.x + (way ? 8 : -8), s.foot - 14, way ? 44 : 74, 2.4, color, i * 0.6));
  },
  "nusantara-mini.krupuk": (_way, s) => {
    drops(9, s.x, s.top, ["#fbf1d8", "#ecd9a6"], 60);
    word(s.x, s.top - 8, "KRAUK", "#fff2c9");
  },
  "nusantara-mini.jukung": (_way, s) =>
    loose("drop", s.x, s.y, { vy: -52, pull: 110, secs: 0.95, color: "#ee8b2f", size: 4 }),
  "nusantara-mini.sate": (_way, s) => {
    times(10, (i) => puff(s.x, s.top + 4, "#cfcac4", 3, i * 0.14));
    drops(6, s.x, s.top + 8, ["#ffb347", "#ff7a3a"], 36);
  },
  "nusantara-mini.bakso": (_way, s) => {
    times(3, (i) => ring(s.x, s.top + 6, 12, 0.5, undefined, i * 0.2));
    times(6, (i) => puff(s.x, s.top + 4, C.white, 2, i * 0.15));
  },
  "nusantara-mini.lesung": (way, s) => {
    ring(s.x, s.foot - 6, 16, 0.5);
    drops(4 + way, s.x, s.foot - 12, ["#e0c070", "#f1e2b0"], 34);
  },
  "nusantara-mini.vat": (way, s) =>
    drops(8, s.x, s.foot - 10, [["#f4efe0", "#2f4f96", "#8a5a34", "#a3342c"][way] ?? C.white], 40),
  "nusantara-mini.angkot": (way, s) =>
    times(15, (i) => note(s.x + chance(-18, 18), s.top - 4, way * 3 + i, i * 0.5)),
  "nusantara-mini.kentongan": (way, s) =>
    times(way ? 4 : 5, (i) => ring(s.x, s.top + 10, 18, 0.5, undefined, i * 0.25)),
  "nusantara-mini.becak-bell": (_way, s) =>
    times(2, (i) => ring(s.x, s.top + 4, 12, 0.6, undefined, i * 0.22)),
};
/** The gamelan and the angklung: a note for every stroke, its colour the note's. */
for (const name of ["kenong", "demung", "saron", "kendang", "bonang", "angklung-1", "angklung-2"])
  SHOWS[`nusantara-mini.${name}`] = (way, s) => note(s.x, s.top, name === "angklung-2" ? way + 4 : way);

/** What shows by how it stands or how long ago it was, and needs nothing set loose. */
const QUIET = new Set([
  "old-town.bell-rope",
  ...["coop", "flag", "radio", "goal", "trampoline", "bus"].map((n) => `lille-by.${n}`),
  ...["kelir", "islands", "layangan", "tali"].map((n) => `nusantara-mini.${n}`),
  ...LANTERNS,
]);

for (const thing of THINGS) {
  if (!thing.use) continue;
  const place = spotOf(thing);
  onThing(thing.id, (way, _who, isReplay) => {
    used.set(thing.id, { way, at: isReplay ? -Infinity : performance.now() });
    if (isReplay || QUIET.has(thing.id)) return;
    const show = SHOWS[thing.id];
    if (show) show(way, place);
    else ring(place.x, place.top + 8, 14, 0.7);
  });
}

/** An ellipse's outline in square pixels, lying on the ground or hanging in the air. */
function drawRing(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  const n = Math.max(12, Math.round(rx * 1.6));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), 1, 1);
  }
}

function drawBit(f: Frame, b: Bit, t: number): void {
  const { g } = f;
  const k = t / b.secs;
  const [x, y] = [b.x + b.vx * t, b.y + b.vy * t + (b.pull * t * t) / 2];
  if (!inView(f, x - 40, y - 40, 80, 80)) return;
  g.globalAlpha = Math.min(1, (1 - k) * 2.2);
  g.fillStyle = b.color;
  switch (b.kind) {
    case "ring":
      g.globalAlpha = 1 - k;
      drawRing(g, x, y, 3 + b.size * k, (3 + b.size * k) * 0.6);
      break;
    case "note":
      g.drawImage(
        noteSprite(b.color, b.size > 1),
        Math.round(x + Math.sin(t * 5) * 2 - 4),
        Math.round(y - 4),
      );
      break;
    case "heart":
      g.drawImage(heartSprite(), Math.round(x + Math.sin(t * 4) * 1.5 - 4), Math.round(y - 4));
      break;
    case "puff": {
      const r = b.size + k * 3;
      g.globalAlpha = (1 - k) * 0.65;
      g.fillRect(Math.round(x - r), Math.round(y - r + 1), Math.round(r * 2), Math.round(r * 2 - 2));
      g.fillRect(Math.round(x - r + 1), Math.round(y - r), Math.round(r * 2 - 2), Math.round(r * 2));
      break;
    }
    case "drop":
      if (b.size > 2) {
        g.fillStyle = C.ink;
        g.fillRect(Math.round(x) - 1, Math.round(y) - 1, b.size + 2, b.size + 2);
        g.fillStyle = b.color;
      }
      g.fillRect(Math.round(x), Math.round(y), b.size, b.size);
      break;
    case "word": {
      const word = wordSprite(b.text!, b.color);
      g.drawImage(word, Math.round(x - word.width / 2), Math.round(y) + 9 - word.height);
    }
  }
}

/** All of it that shows this frame: what was set loose, and what moves by how it was left. */
export function drawShows(f: Frame): void {
  const { g, items, now } = f;
  if (bits.length) {
    bits = bits.filter((b) => now - b.at < b.secs * 1000);
    if (bits.length)
      items.push({
        y: Number.POSITIVE_INFINITY,
        draw: () => {
          for (const b of bits) if (now >= b.at) drawBit(f, b, (now - b.at) / 1000);
          g.globalAlpha = 1;
        },
      });
  }
  strokes(f);
  fromTheWell(f);
  barrier(f);
  villageShows(f);
  quarterShows(f);
  gulls(f);
}

// MARK: The old town

/** Where the bells hang in the hall's tower, in pixels. */
const TOWER = { x: (HALL.x + HALL.w / 2) * TILE, y: (HALL.y + HALL.h) * TILE - 116 } as const;
/** Seconds the bells swing on after the last stroke. */
const SWINGS_ON = 3;
/** How the hall's bells lean, and how high its duck hops: both only while they ring, the hour or somebody at the rope. */
export function hallRings(): { lean: number; hop: number } {
  const { secs, beat, strokes, isHour } = bellsNow();
  const left = strokes * beat + SWINGS_ON - secs;
  if (left <= 0) return { lean: 0, hop: 0 };
  const turn = (secs / beat) * Math.PI;
  return {
    lean: Math.round(Math.sin(turn * 2) * 2.3 * Math.min(1, left / SWINGS_ON)),
    // The duck comes out for the clock, and for nobody else.
    hop: isHour && left > SWINGS_ON ? Math.round(Math.abs(Math.sin(turn * 2)) * 4) : 0,
  };
}
/** A ring from the tower for every stroke. */
function strokes({ g, items }: Frame): void {
  const { secs, beat, strokes } = bellsNow();
  const n = Math.min(strokes - 1, Math.floor(secs / beat));
  const age = (secs - n * beat) / 2.2;
  if (age >= 1) return;
  items.push({
    y: Number.POSITIVE_INFINITY,
    draw: () => {
      g.globalAlpha = 1 - age;
      g.fillStyle = "rgba(255, 224, 150, 0.85)";
      drawRing(g, TOWER.x, TOWER.y, 10 + 62 * age, 6 + 37 * age);
      g.globalAlpha = 1;
    },
  });
}

const ARM = 34;
/** The toll barrier's arm: down over the street, up for a moment after somebody lifts it, and slowly down again. */
function barrier({ g, items, now }: Frame): void {
  const post = spot("old-town.barrier");
  const t = since("old-town.barrier", now);
  // Up at once, it thinks for a good while, and comes down.
  const falls = (t - BARRIER.up - BARRIER.waits) / BARRIER.down;
  const up = falls >= 0 ? Math.max(0, 1 - falls) : Math.min(1, t / BARRIER.up);
  items.push({
    y: post.foot - 0.5,
    draw: () => {
      const a = up * 1.25;
      for (let k = 0; k < ARM; k++) {
        const [x, y] = [
          Math.round(post.x + 2 + Math.cos(a) * k),
          Math.round(post.foot - 13 - Math.sin(a) * k),
        ];
        g.fillStyle = C.ink;
        g.fillRect(x, y - 1, 2, 4);
        g.fillStyle = Math.floor(k / 5) % 2 ? C.white : "#d8392f";
        g.fillRect(x, y, 1, 2);
      }
    },
  });
}

/**
 * Shout down the friars' well, and it comes up in Grisebrønden on the other side of town: an echo, bubbles, a USB
 * stick, or a rubber duck that swims there until the next shout.
 */
function fromTheWell({ g, items, now }: Frame): void {
  const last = used.get("old-town.well");
  const t = since("old-town.well", now) - FROM_THE_WELL.after;
  const left = FROM_THE_WELL.stays - t;
  if (!last || t < 0) return;
  const { x, foot } = spot("old-town.pigs");
  const water = foot - 14;
  if (last.way !== 3 && left < 0) return;
  items.push({
    y: foot - 6,
    draw: () => {
      if (last.way === 0) {
        g.fillStyle = C.foam;
        for (let i = 0; i < 3; i++) {
          const k = (t * 0.8 + i / 3) % 1;
          g.globalAlpha = (1 - k) * Math.min(1, left / 2);
          drawRing(g, x + 9, water - 1, 2 + k * 9, 1 + k * 4);
        }
      } else if (last.way === 1) {
        for (let i = 0; i < 7; i++) {
          const k = (t * 1.1 + i * 0.37) % 1;
          g.globalAlpha = 1 - k * 0.6;
          g.fillStyle = i % 2 ? C.foam : C.waterLight;
          g.fillRect(
            Math.round(x + 4 + ((i * 5) % 13)),
            Math.round(water + 2 - k * 7),
            i % 3 ? 1 : 2,
            i % 3 ? 1 : 2,
          );
        }
      } else {
        const sprite = last.way === 2 ? usbStick() : duck("rubber");
        const a = now / 2600;
        // Round the sow, in front of her stone, and never through it.
        const at = [x + Math.cos(a) * 13 - 5, water + 1 + Math.sin(a * 2) * 1.5 - 5] as const;
        g.globalAlpha = last.way === 2 ? Math.min(1, left) : 1;
        g.drawImage(sprite, Math.round(at[0]), Math.round(at[1]));
      }
      g.globalAlpha = 1;
    },
  });
}

/** Where the harbour's gulls sit when nobody rings, in pixels. */
const PERCHES: readonly (readonly [number, number])[] = [
  [31.8, 47],
  [30.1, 54.8],
  [35.6, 44.7],
  [42.2, 60.8],
  [47.6, 58.2],
].map(([x, y]) => [x! * TILE, y! * TILE] as const);
/** The gulls: on their posts, until the fog bell sends them round the harbour. */
function gulls(f: Frame): void {
  const { g, items, now } = f;
  const t = since("old-town.fog-bell", now);
  for (const [i, [px, py]] of PERCHES.entries()) {
    const flies = t < GULLS_FLY;
    const k = flies ? Math.sin((t / GULLS_FLY) * Math.PI) : 0;
    // Endlessly long ago, if nobody has rung it: that has no sine.
    const round = flies ? t * (1.1 + i * 0.13) + i : 0;
    const x = Math.round(px + k * (Math.cos(round) * (50 + i * 9) - 20));
    const y = Math.round(py - 14 - k * (46 + i * 8) + k * Math.sin(round * 1.3) * 16);
    if (!inView(f, x - 8, y - 8, 20, 20)) continue;
    const pose = !flies ? "stand" : Math.floor(now / 130 + i) % 2 ? "up" : "down";
    items.push({
      y: flies ? Number.POSITIVE_INFINITY : py + 1.5,
      draw: () => g.drawImage(gull(pose), x - 6, y),
    });
  }
}

// MARK: Lille By

/** The hens' yard, in tiles: over the cobbles by the farm. */
const YARD = { x: 52.4, y: -1.4, w: 5.2, h: 1.2 };
/** The church's bell in its opening, the hens by the coop, five of them, and on and off the notes of Kaj's radio, the ducks, the ball and the gnome. */
function villageShows(f: Frame): void {
  const { g, items, now } = f;
  const tower = thingById("lille-by.tower")!;
  const [bx, by] = [
    (tower.x + tower.w / 2) * TILE - 25 + CHURCH_BELL.x - 6,
    (tower.y + tower.h) * TILE - 100 + CHURCH_BELL.y,
  ];
  if (inView(f, bx, by, 13, 11))
    items.push({
      y: (tower.y + tower.h) * TILE - 0.7,
      draw: () => g.drawImage(churchBell(leanOf("lille-by.tower", now)), bx, by),
    });
  if (inView(f, YARD.x * TILE, (YARD.y - 1) * TILE, YARD.w * TILE, (YARD.h + 2) * TILE)) hens(f);
  ducks(f);
  flagOnTheGreen(f);
  // The radio: a note over the hedge now and then, as long as it is on.
  const radio = spot("lille-by.radio");
  if (used.get("lille-by.radio")?.way === 1 && inView(f, radio.x - 20, radio.top - 40, 40, 60)) {
    items.push({
      y: Number.POSITIVE_INFINITY,
      draw: () => {
        for (let i = 0; i < 3; i++) {
          const k = (now / 2400 + i / 3) % 1;
          g.globalAlpha = Math.min(1, (1 - k) * 2);
          const color = TONES[(Math.floor(now / 2400 + i / 3) * 3 + i) % TONES.length]!;
          g.drawImage(
            noteSprite(color, i === 1),
            Math.round(radio.x - 4 + Math.sin(k * 7 + i) * 4),
            Math.round(radio.top - k * 24),
          );
        }
        g.globalAlpha = 1;
      },
    });
  }
  // The ball on its spot before the goal, in the air, or in the glasshouse.
  const goal = thingById("lille-by.goal")!;
  const [sx, sy] = [(goal.x - 1.3) * TILE, (goal.y + 0.7) * TILE];
  const t = since(goal.id, now);
  const way = used.get(goal.id)?.way ?? 0;
  const ends = [
    [(goal.x + 0.5) * TILE, sy - 2],
    [(goal.x - 1.1) * TILE, sy + 9],
    [(goal.x + 2.1) * TILE, sy - 6],
  ] as const;
  const [ex, ey] = ends[way] ?? ends[0];
  const k = t > BALL_BACK ? 0 : Math.min(1, t / BALL_FLIGHT);
  const hop = Math.sin(k * Math.PI) * (way === 2 ? 34 : 14);
  const [x, y] = [sx + (ex - sx) * k, sy + (ey - sy) * k];
  if (inView(f, sx - 10, sy - 50, 90, 70)) {
    items.push({
      y: k > 0 && way !== 1 ? goal.y * TILE + 34 : y + 2,
      draw: () => {
        g.fillStyle = C.shadow;
        g.fillRect(Math.round(x) - 2, Math.round(y) + 2, 5, 2);
        g.drawImage(football(), Math.round(x) - 3, Math.round(y - hop) - 4);
        if (way !== 2 || t < BALL_FLIGHT || t > BALL_FLIGHT + 0.7) return;
        g.fillStyle = "#dff3fb";
        for (let i = 0; i < 12; i++) {
          const s = t - BALL_FLIGHT;
          const [vx, vy] = [(hash(i, 1, 36) - 0.5) * 70, -hash(i, 2, 36) * 50];
          g.fillRect(Math.round(ex + vx * s), Math.round(ey - 16 + vy * s + 90 * s * s), 2, 1);
        }
      },
    });
  }
  // The gnome is where he was moved to, until he is home again.
  const gone = since("lille-by.gnome", now);
  const home = thingById("lille-by.gnome")!;
  const away = gone < GNOME_AWAY ? GNOME_SPOTS[used.get("lille-by.gnome")!.way] : undefined;
  const [gx, gy, up] = away
    ? [away.x * TILE, away.y * TILE + 8, 200]
    : [(home.x + 0.5) * TILE, (home.y + 1) * TILE - 1, 0];
  if (inView(f, gx - 8, gy - 20, 16, 22))
    items.push({ y: gy + up, draw: () => g.drawImage(gnome(), Math.round(gx) - 6, Math.round(gy) - 18) });
}

/** Seconds from one flag coming down to the other being up, how far down the pole that is, and a tug on the halyard. */
const HOIST = 2.6;
const HALYARD = 52;
const TUG = 0.9;
/** The pole on the green: Dannebrog as people left him, and vimplen from sunset on, whatever anybody left. */
function flagOnTheGreen(f: Frame): void {
  const { g, items, now } = f;
  const pole = thingById("lille-by.flag")!;
  const foot = (pole.y + 1) * TILE;
  const [x, top] = [(pole.x + 0.5) * TILE + FLAG_AT.x, foot - FLAG_AT.up];
  if (!inView(f, x, top, 46, FLAG_AT.up)) return;
  const { isUp, secs, tugSecs } = dannebrogNow();
  // The one that flew comes down, and then the other goes up.
  const k = Math.min(1, secs / HOIST);
  const [isDannebrog, low] = k < 0.5 ? [!isUp, k * 2] : [isUp, 2 - k * 2];
  const tug = tugSecs < TUG ? Math.sin((tugSecs / TUG) * Math.PI) * 5 : 0;
  const cloth = flagCloth(isDannebrog, Math.floor(now / 420) % FLAG_FRAMES);
  items.push({ y: foot - 0.7, draw: () => g.drawImage(cloth, x, Math.round(top + low * HALYARD + tug)) });
}

function hens({ g, items, now }: Frame): void {
  const out = used.get("lille-by.coop")?.way === 1;
  // Shut in, one of them still looks out of the hatch.
  if (!out) return;
  const t = Math.min(1, since("lille-by.coop", now) / 1.6);
  const coop = thingById("lille-by.coop")!;
  const door = [(coop.x + 0.6) * TILE, (coop.y + 1) * TILE + 4] as const;
  for (let i = 0; i < 5; i++) {
    // Each goes somewhere, pecks there a while, and goes somewhere else.
    const legs = now / 2600 + i * 0.37;
    const leg = Math.floor(legs);
    const at = (n: number) =>
      [(YARD.x + hash(n, i, 37) * YARD.w) * TILE, (YARD.y + 0.4 + hash(i, n, 38) * YARD.h) * TILE] as const;
    const [[ax, ay], [bx, by]] = [at(leg), at(leg + 1)];
    const k = Math.min(1, (legs - leg) * 2.5);
    const [wx, wy] = [ax + (bx - ax) * k, ay + (by - ay) * k];
    const [x, y] = [door[0] + (wx - door[0]) * t, door[1] + (wy - door[1]) * t];
    const pecks = k === 1 && Math.floor(now / 260 + i) % 3 === 0;
    const left = bx < ax;
    items.push({
      y: y + 1,
      draw: () => {
        const sprite = hen(i % 2 === 0, pecks);
        g.save();
        g.translate(Math.round(x), Math.round(y) - 9);
        if (left) g.scale(-1, 1);
        g.drawImage(sprite, left ? -sprite.width : 0, 0);
        g.restore();
      },
    });
  }
}

/** The ducks on gadekæret, in tiles, going round each on its own bit of water; when somebody feeds them, all come. */
const DUCKS = [
  { kind: "drake", x: 61.9, y: -7.1, rx: 1, ry: 0.5 },
  { kind: "duck", x: 62.6, y: -5.2, rx: 1.3, ry: 0.6 },
  { kind: "duckling", x: 62, y: -5.1, rx: 1.3, ry: 0.6 },
  { kind: "duckling", x: 61.6, y: -5, rx: 1.3, ry: 0.6 },
  { kind: "drake", x: 62.6, y: -4.1, rx: 0.5, ry: 0.2 },
] as const;
const FED = [64.1, -6.2] as const;
function ducks(f: Frame): void {
  const { g, items, now } = f;
  if (!inView(f, 60 * TILE, -9 * TILE, 5 * TILE, 6 * TILE)) return;
  const t = since("lille-by.feeder", now);
  const here = t < 1 ? 0 : t < 3 ? (t - 1) / 2 : t < 9 ? 1 : Math.max(0, 1 - (t - 9) / 3);
  for (const [i, d] of DUCKS.entries()) {
    const a = now / 5200 + i * 0.35;
    const [rx, ry] = [d.x + Math.cos(a) * d.rx, d.y + Math.sin(a) * d.ry];
    const [fx, fy] = [FED[0] - (i % 3) * 0.55, FED[1] + Math.floor(i / 3) * 0.6 + (i % 2) * 0.2];
    const [x, y] = [(rx + (fx - rx) * here) * TILE, (ry + (fy - ry) * here) * TILE];
    const left = here > 0.02 ? false : Math.sin(a) > 0;
    items.push({
      y,
      draw: () => {
        const bob = Math.floor(now / 500 + i) % 2;
        g.save();
        g.translate(Math.round(x), Math.round(y) - 8 + (here === 1 ? bob : 0));
        if (left) g.scale(-1, 1);
        g.drawImage(duck(d.kind), left ? -12 : 0, 0);
        g.restore();
        g.fillStyle = C.waterLight;
        g.fillRect(Math.round(x) + (left ? 1 : -1), Math.round(y), 9, 1);
      },
    });
  }
}

// MARK: Nusantara Mini

const KITE_SECS = 60;
function quarterShows(f: Frame): void {
  const { g, items, now } = f;
  // The kite, high over the rice for a minute, on its string.
  const reel = spot("nusantara-mini.layangan");
  const flown = used.get("nusantara-mini.layangan");
  const t = since("nusantara-mini.layangan", now);
  if (flown && flown.way > 0 && t < KITE_SECS) {
    const up = Math.min(1, t / 4, (KITE_SECS - t) / 3);
    const [x, y] = [
      reel.x + up * (58 + Math.sin(now / 1500) * 14),
      reel.foot - 10 - up * (122 + Math.sin(now / 1100) * 9),
    ];
    if (inView(f, reel.x, y - 14, x - reel.x + 20, reel.foot - y + 14))
      items.push({
        y: Number.POSITIVE_INFINITY,
        draw: () => {
          g.fillStyle = "rgba(251, 247, 239, 0.75)";
          for (let k = 0; k < 1; k += 0.01) {
            const sag = Math.sin(k * Math.PI) * 12;
            g.fillRect(
              Math.round(reel.x + (x - reel.x) * k),
              Math.round(reel.foot - 8 + (y - reel.foot + 8) * k + sag),
              1,
              1,
            );
          }
          g.drawImage(kite(flown.way), Math.round(x) - 12, Math.round(y) - 12);
        },
      });
  }
  // The bird rope: tins jump along it, and the sparrows go up and come back.
  const rope = since("nusantara-mini.tali", now);
  const field = spot("nusantara-mini.sawah-5");
  if (inView(f, field.x - 50, field.foot - 90, 100, 100))
    items.push({
      y: field.foot + 0.5,
      draw: () => {
        const flies = rope < 6 ? Math.sin((rope / 6) * Math.PI) : 0;
        for (let i = 0; i < 6; i++) {
          const x = field.x - 28 + i * 10 + flies * Math.sin(rope * 3 + i) * 22;
          const y = field.foot - 12 - ((i * 7) % 5) - flies * (34 + i * 4);
          g.fillStyle = "#6d4f38";
          const flap = flies > 0.02 && Math.floor(now / 90 + i) % 2;
          g.fillRect(Math.round(x), Math.round(y), 3, 2);
          g.fillRect(Math.round(x) + (flap ? 0 : 1), Math.round(y) - 1, flap ? 3 : 1, 1);
          g.fillStyle = "#c9a87a";
          g.fillRect(Math.round(x), Math.round(y) + 1, 2, 1);
        }
      },
    });
}

const LIGHT_EVERY = 0.28;
const LIT_SECS = 45;
/** What glows by its own light, over the night: the lanterns round the lake and the cities on the islands. */
export function lightShows(f: Frame, glow: number): void {
  const { g, now } = f;
  if (lanternsLit()) {
    const from = Math.min(...LANTERNS.map((id) => since(id, now)));
    for (const [i, id] of LANTERNS.entries()) {
      // One after another, the way they were lit.
      const on = Math.min(1, Math.max(0, (from - i * 0.35) * 2));
      const s = spot(id);
      if (on > 0 && inView(f, s.x - 30, s.top - 30, 60, 60))
        drawGlow(g, s.x, s.top + 9, 26, "255, 190, 110", on * (0.25 + glow * 0.6));
    }
  }
  const t = since("nusantara-mini.islands", now);
  if (t > LIT_SECS) return;
  for (const [i, [x, y]] of CITIES.entries()) {
    const on = Math.min(1, Math.max(0, (t - i * LIGHT_EVERY) * 3), LIT_SECS - t);
    if (on <= 0) break;
    const [px, py] = [x * TILE, y * TILE];
    if (!inView(f, px - 8, py - 8, 16, 16)) continue;
    drawGlow(g, px, py, 8, "255, 214, 120", on * 0.9);
    g.fillStyle = "#fff6cf";
    g.fillRect(Math.round(px), Math.round(py), 1, 1);
  }
}
