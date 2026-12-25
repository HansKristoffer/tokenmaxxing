/**
 * The guns, as numbers. Everything a shot does is worked out from these by the server and, for the one who fires, by
 * their own client a moment earlier (`arms.ts`), so there is one table.
 *
 * What each is for: the pistol is free and kills with a clean shot to the head, so nobody is ever harmless; the SMG
 * is for running about, the shotgun for corners, the M4 for everything, the sniper for whoever can wait.
 */

export const GUN_IDS = ["knife", "pistol", "revolver", "smg", "shotgun", "m4", "sniper"] as const;
export type GunId = (typeof GUN_IDS)[number];

/** Where a gun is carried: 0 the long one, 1 the sidearm, 2 the knife. Keys 1, 2 and 3. */
export type Slot = 0 | 1 | 2;

export interface Gun {
  id: GunId;
  name: string;
  /** What the shop and the kill feed call it, for fun. */
  nick: string;
  slot: Slot;
  /** Coins, once; 0 comes with the job. */
  price: number;
  /** One line in the shop. */
  blurb: string;
  /** Damage a bullet (or a pellet) does to a body close by, and what a head and a leg are times that. */
  damage: number;
  head: number;
  leg: number;
  pellets: number;
  /** Full damage up to `near` tiles, `least` of it from `far` on. */
  near: number;
  far: number;
  least: number;
  /** Milliseconds between two shots, and whether holding the button goes on firing. */
  gapMs: number;
  auto: boolean;
  mag: number;
  reloadMs: number;
  /** From taking it out until it can fire. */
  drawMs: number;
  /** Speed on foot, times the usual. */
  pace: number;
  /** Half the cone a bullet may stray in, in degrees: standing still, and what moving and being in the air add. */
  spread: number;
  moveSpread: number;
  airSpread: number;
  /** What each shot adds to it, the most that comes to, and how much of it goes in a second. */
  bloom: number;
  bloomMax: number;
  bloomHeal: number;
  /** Aiming down it: the cone times this, the picture's width times that, and how long it takes to raise. */
  aimSpread: number;
  aimZoom: number;
  aimMs: number;
  /** A telescope: the view goes black round it, and unaimed it is no use. */
  scope: boolean;
  /**
   * How it climbs: degrees right and up, shot by shot. Learnable, as it is the same every time; past the end the last
   * few repeat, to and fro.
   */
  kick: readonly (readonly [number, number])[];
  /** Tiles a blade reaches; bullets go as far as there is town. */
  reach: number;
  /** How loud and how far a shot is heard, 0 to 1. */
  loud: number;
}

/** The M4's climb: straight up, then off to the right, then back across. */
const M4_KICK: Gun["kick"] = [
  [0, 0.55],
  [0.05, 0.7],
  [-0.08, 0.78],
  [0.1, 0.8],
  [0.22, 0.72],
  [0.34, 0.6],
  [0.42, 0.46],
  [0.36, 0.32],
  [0.12, 0.24],
  [-0.28, 0.2],
  [-0.5, 0.18],
  [-0.56, 0.14],
  [-0.46, 0.12],
  [-0.2, 0.12],
  [0.24, 0.12],
  [0.46, 0.1],
  [0.4, 0.1],
  [0.14, 0.12],
  [-0.24, 0.1],
  [-0.4, 0.1],
];
const SMG_KICK: Gun["kick"] = [
  [0, 0.3],
  [0.08, 0.36],
  [-0.12, 0.4],
  [0.16, 0.38],
  [-0.18, 0.34],
  [0.22, 0.3],
  [0.2, 0.22],
  [-0.24, 0.2],
  [-0.28, 0.16],
  [0.26, 0.14],
  [0.24, 0.12],
  [-0.22, 0.12],
];

export const GUNS: Record<GunId, Gun> = {
  knife: {
    id: "knife",
    name: "Knife",
    nick: "Code Review",
    slot: 2,
    price: 0,
    blurb: "Quiet, personal, and it hurts most from behind.",
    damage: 45,
    head: 1.3,
    leg: 0.8,
    pellets: 1,
    near: 9,
    far: 10,
    least: 1,
    gapMs: 420,
    auto: true,
    mag: 0,
    reloadMs: 0,
    drawMs: 250,
    pace: 1.1,
    spread: 0,
    moveSpread: 0,
    airSpread: 0,
    bloom: 0,
    bloomMax: 0,
    bloomHeal: 1,
    aimSpread: 1,
    aimZoom: 1,
    aimMs: 120,
    scope: false,
    kick: [[0, 0]],
    reach: 1.25,
    loud: 0.12,
  },
  pistol: {
    id: "pistol",
    name: "Pistol",
    nick: "Quick Fix",
    slot: 1,
    price: 0,
    blurb: "Free with the job. Four to the body, or one to the head if you are close and calm.",
    damage: 28,
    head: 3.6,
    leg: 0.8,
    pellets: 1,
    near: 12,
    far: 32,
    least: 0.62,
    gapMs: 155,
    auto: false,
    mag: 12,
    reloadMs: 1500,
    drawMs: 320,
    pace: 1.04,
    spread: 0.28,
    moveSpread: 1.1,
    airSpread: 4,
    bloom: 0.75,
    bloomMax: 3.2,
    bloomHeal: 6.5,
    aimSpread: 0.6,
    aimZoom: 0.86,
    aimMs: 130,
    scope: false,
    kick: [
      [0.04, 0.9],
      [-0.1, 0.95],
      [0.14, 0.9],
      [-0.12, 0.85],
    ],
    reach: 200,
    loud: 0.55,
  },
  revolver: {
    id: "revolver",
    name: "Revolver",
    nick: "Force Push",
    slot: 1,
    price: 250,
    blurb: "Six arguments nobody comes back from. Two to the body, one to the head, at any distance.",
    damage: 54,
    head: 2.4,
    leg: 0.75,
    pellets: 1,
    near: 20,
    far: 45,
    least: 0.8,
    gapMs: 480,
    auto: false,
    mag: 6,
    reloadMs: 2300,
    drawMs: 480,
    pace: 1,
    spread: 0.2,
    moveSpread: 2.6,
    airSpread: 7,
    bloom: 2.6,
    bloomMax: 5,
    bloomHeal: 5,
    aimSpread: 0.5,
    aimZoom: 0.8,
    aimMs: 170,
    scope: false,
    kick: [
      [0.15, 2.6],
      [-0.2, 2.6],
    ],
    reach: 200,
    loud: 0.85,
  },
  smg: {
    id: "smg",
    name: "SMG",
    nick: "Hotfix",
    slot: 0,
    price: 300,
    blurb: "Fires on the run and hardly notices. Wins indoors, loses across the square.",
    damage: 19,
    head: 2.1,
    leg: 0.85,
    pellets: 1,
    near: 8,
    far: 24,
    least: 0.5,
    gapMs: 72,
    auto: true,
    mag: 32,
    reloadMs: 1900,
    drawMs: 420,
    pace: 1.02,
    spread: 0.75,
    moveSpread: 0.7,
    airSpread: 3,
    bloom: 0.2,
    bloomMax: 2.2,
    bloomHeal: 7,
    aimSpread: 0.62,
    aimZoom: 0.84,
    aimMs: 150,
    scope: false,
    kick: SMG_KICK,
    reach: 200,
    loud: 0.6,
  },
  shotgun: {
    id: "shotgun",
    name: "Shotgun",
    nick: "Merge Conflict",
    slot: 0,
    price: 350,
    blurb: "Both sides cannot be right. One of you is, if the other is close enough.",
    damage: 12,
    head: 1.4,
    leg: 0.9,
    pellets: 10,
    near: 4,
    far: 14,
    least: 0.25,
    gapMs: 850,
    auto: false,
    mag: 6,
    reloadMs: 2600,
    drawMs: 520,
    pace: 0.96,
    spread: 2.7,
    moveSpread: 0.6,
    airSpread: 1.5,
    bloom: 0,
    bloomMax: 0,
    bloomHeal: 5,
    aimSpread: 0.78,
    aimZoom: 0.88,
    aimMs: 190,
    scope: false,
    kick: [
      [0.3, 3],
      [-0.3, 3],
    ],
    reach: 60,
    loud: 0.95,
  },
  m4: {
    id: "m4",
    name: "M4",
    nick: "Main Branch",
    slot: 0,
    price: 600,
    blurb: "The one everybody ends up on. Tap it far away, hold it close, pull down.",
    damage: 27,
    head: 2.8,
    leg: 0.8,
    pellets: 1,
    near: 22,
    far: 50,
    least: 0.75,
    gapMs: 92,
    auto: true,
    mag: 30,
    reloadMs: 2300,
    drawMs: 550,
    pace: 0.96,
    spread: 0.24,
    moveSpread: 1.9,
    airSpread: 6,
    bloom: 0.17,
    bloomMax: 1.5,
    bloomHeal: 6,
    aimSpread: 0.5,
    aimZoom: 0.72,
    aimMs: 180,
    scope: false,
    kick: M4_KICK,
    reach: 200,
    loud: 0.8,
  },
  sniper: {
    id: "sniper",
    name: "Sniper rifle",
    nick: "Breaking Change",
    slot: 0,
    price: 800,
    blurb: "One shot, one incident. Miss, and everyone knows where you are.",
    damage: 108,
    head: 2,
    leg: 0.7,
    pellets: 1,
    near: 200,
    far: 201,
    least: 1,
    gapMs: 1350,
    auto: false,
    mag: 5,
    reloadMs: 3100,
    drawMs: 800,
    pace: 0.88,
    spread: 5.2,
    moveSpread: 3.5,
    airSpread: 9,
    bloom: 0,
    bloomMax: 0,
    bloomHeal: 5,
    aimSpread: 0.006,
    aimZoom: 0.2,
    aimMs: 260,
    scope: true,
    kick: [
      [0.4, 3.4],
      [-0.4, 3.4],
    ],
    reach: 200,
    loud: 1,
  },
};

/** What everybody has: the sidearm and the knife that cost nothing. */
export const FREE_GUNS: readonly GunId[] = GUN_IDS.filter((id) => GUNS[id].price === 0);

export const isGunId = (v: unknown): v is GunId => GUN_IDS.some((id) => id === v);

/** A gun's item id in the bag. */
export const gunItem = (id: GunId): string => `gun.${id}`;

/** What someone carries, by slot; no long gun is null. */
export type Loadout = readonly [GunId | null, GunId, GunId];

/** A loadout from what they own and would like; what they don't own falls back on what is free. */
export function loadoutOf(owned: ReadonlySet<GunId>, wish: readonly (GunId | null)[] = []): Loadout {
  const has = (id: GunId) => GUNS[id].price === 0 || owned.has(id);
  const pick = (slot: Slot): GunId | null => {
    const wanted = wish.find((id) => id && GUNS[id].slot === slot && has(id));
    if (wanted) return wanted;
    // The dearest they own.
    const mine = GUN_IDS.filter((id) => GUNS[id].slot === slot && has(id));
    return mine.sort((a, b) => GUNS[b].price - GUNS[a].price)[0] ?? null;
  };
  return [pick(0), pick(1) ?? "pistol", pick(2) ?? "knife"];
}

/** Multiplier for a knife hit from behind, on players and foes alike. */
export const BACKSTAB = 3;

export type Zone = "head" | "body" | "leg";
/** What a hit does, before health: by distance and where it lands. */
export function damageOf(gun: Gun, zone: Zone, distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - gun.near) / (gun.far - gun.near)));
  const zoned = zone === "head" ? gun.head : zone === "leg" ? gun.leg : 1;
  return gun.damage * (1 - (1 - gun.least) * t) * zoned;
}
