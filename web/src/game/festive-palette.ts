import type { Festive, FestiveId } from "@tokenmaxxing/core/festive.ts";
import { plural } from "@tokenmaxxing/core/format.ts";

/**
 * The festive themes' look, shared by the 2D canvas (`sky.ts`), the 3D town (`render3d/town/fx3d.ts`) and the HUD's
 * toast, so they agree. Pure: no DOM, no three. Each theme is graded in two places: the scene's tint (a multiply
 * colour in 2D, the hemisphere and sun colours in 3D) and the sky dome (3D only).
 */

export type RGB = readonly [number, number, number];

interface Look {
  /** The tint's colour by day, at dusk and at night; how far it goes by day, and how much more at dusk and night. */
  grade: { day: RGB; dusk: RGB; night: RGB; base: number; gain: number };
  /** The sky dome's colours: top and horizon, at dusk and at night (hex, for three). */
  sky: { duskTop: string; duskHor: string; nightTop: string; nightHor: string };
  /** The toast for the first visit of the day, `days` from the theme's day: "Happy Halloween", "6 sleeps to Christmas". */
  greeting: (days: number) => string;
}

// One entry per theme (its HUD accent is hud.css `[data-festive]`).
const LOOK: Record<FestiveId, Look> = {
  halloween: {
    // Violet gloom, orange at dusk.
    grade: { day: [214, 196, 232], dusk: [255, 138, 62], night: [112, 70, 176], base: 0.2, gain: 0.55 },
    sky: { duskTop: "#45257a", duskHor: "#ff6f2a", nightTop: "#140a30", nightHor: "#4a2468" },
    greeting: (days) =>
      days < 0
        ? "🎃 Halloween tomorrow: knock on the doorsteps, Gerda has the details"
        : "🎃 Happy Halloween",
  },
  christmas: {
    // Warm candle at dusk, cool blue-white at night.
    grade: { day: [255, 245, 233], dusk: [255, 198, 122], night: [150, 186, 242], base: 0.08, gain: 0.42 },
    sky: { duskTop: "#5b6fb4", duskHor: "#ffc27c", nightTop: "#0b1636", nightHor: "#2c4378" },
    greeting: (days) => {
      if (days < 0) return `🎄 ${plural(-days, "sleep")} to Christmas`;
      return days === 0 ? "🎄 Merry Christmas Eve" : "🎄 Merry Christmas";
    },
  },
  sanktHans: {
    // Bonfire-orange dusk, a light day.
    grade: { day: [255, 246, 214], dusk: [255, 146, 58], night: [150, 112, 150], base: 0.1, gain: 0.5 },
    sky: { duskTop: "#6a4a7e", duskHor: "#ff8a3a", nightTop: "#10122e", nightHor: "#53375a" },
    greeting: (days) =>
      days < 0 ? "🔥 Sankt Hans tomorrow: bonfires on the beach" : "🔥 Glædelig Sankt Hans",
  },
  nytar: {
    // Deep blue night with gold at the edges.
    grade: { day: [236, 240, 255], dusk: [255, 200, 110], night: [76, 96, 190], base: 0.1, gain: 0.5 },
    sky: { duskTop: "#2c3a90", duskHor: "#f0b550", nightTop: "#050a3a", nightHor: "#26358f" },
    greeting: (days) => {
      if (days < 0) return "🎆 Nytårsaften tomorrow";
      return days === 0 ? "🎆 Godt nytår i aften" : "🎆 Godt nytår";
    },
  },
  paaske: {
    // Fresh pastel spring light, pink at dusk.
    grade: { day: [255, 251, 222], dusk: [255, 214, 206], night: [176, 192, 232], base: 0.14, gain: 0.3 },
    sky: { duskTop: "#8aa0d8", duskHor: "#ffc9c0", nightTop: "#142048", nightHor: "#4c5f98" },
    greeting: (days) => {
      if (days < 0) return `🐣 ${plural(-days, "sleep")} to Easter: painted eggs are hidden in town`;
      return days === 0 ? "🐣 Glædelig påske, Easter Sunday" : "🐣 Glædelig påske, Easter Monday";
    },
  },
  befrielsen: {
    // A quiet dusk blue with candle gold.
    grade: { day: [244, 245, 250], dusk: [160, 176, 226], night: [120, 138, 206], base: 0.05, gain: 0.4 },
    sky: { duskTop: "#3d4f94", duskHor: "#e8c070", nightTop: "#0a1236", nightHor: "#2a3c78" },
    greeting: (days) => (days === 0 ? "🕯️ Lys i vinduerne i aften, 4. maj" : "🕊️ Glædelig befrielsesdag"),
  },
  agustusan: {
    // Clear warm light, a gold-and-rose dusk for the evening of the 17th.
    grade: { day: [255, 247, 234], dusk: [255, 170, 120], night: [190, 166, 208], base: 0.08, gain: 0.4 },
    sky: { duskTop: "#5f7cc0", duskHor: "#ffb07c", nightTop: "#0c1438", nightHor: "#3c3f78" },
    greeting: (days) => {
      if (days === 0) return "🇮🇩 Selamat Hari Kemerdekaan! Dirgahayu RI, merdeka!";
      const when = days === -1 ? "Besok" : `${-days} hari lagi`;
      return `🇮🇩 ${when}: 17 Agustus, Hari Kemerdekaan`;
    },
  },
};

/** `a` moved `t` (0..1) of the way to `b`. */
export const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/**
 * The theme's tint at this light: `rgb` to mix the scene's own tint toward by `k` (0..1, already scaled by the
 * intensity). `darkness` and `warmth` are the sun's (`Light`).
 */
export function festiveGrade(f: Festive, darkness: number, warmth: number): { rgb: RGB; k: number } {
  const g = LOOK[f.id].grade;
  const strength = Math.max(darkness, warmth);
  let rgb = mix(g.day, g.night, darkness);
  rgb = mix(rgb, g.dusk, warmth * (1 - darkness * 0.5));
  return { rgb, k: Math.min(1, f.intensity * (g.base + g.gain * strength)) };
}

/** The sky dome's colours for the theme. */
export const festiveSky = (id: FestiveId): Look["sky"] => LOOK[id].sky;

/** The toast for the first visit of the day in a theme. */
export const festiveGreeting = (f: Festive): string => LOOK[f.id].greeting(f.days);
