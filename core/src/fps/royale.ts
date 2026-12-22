/**
 * Battle Royale, as rules: everybody for themselves, one life, and a circle that closes in on a place nobody knows until
 * it is nearly there. The only thing lying about is something for your health; you fight with what you brought.
 *
 * Here is the circle and the kits; who is hurt by the one and helped by the other is `arena.ts`'s.
 */

/** From somebody asking for it until it begins: time for the rest of the town to join. */
export const LOBBY_MS = 20_000;
/** Fewer than this is no battle. */
export const ROYALE_LEAST = 2;
/** At first nobody can be hurt: time to see where one has been put down. */
export const DROP_SHIELD_MS = 4000;
/** After it is over: who won, before everyone is back to the usual. */
export const ROYALE_PAUSE_MS = 10_000;
/** With only bots left in it, it goes on for this long and no longer. */
export const BOTS_LEFT_MS = 8000;

/** What a kit gives back, and how near one has to be to pick it up. */
export const KIT_HP = 45;
export const KIT_REACH = 0.75;
/** So many lie about at the start, for each who plays and at the least; and so many more fall with every new circle. */
export const kitsFor = (players: number): number => Math.min(26, 8 + players * 2);
export const KITS_A_RING = 3;

interface Stage {
  /** It stands still this long, then takes this long to close to `r`. */
  waitMs: number;
  closeMs: number;
  r: number;
  /** Health a second it costs to be outside. */
  bite: number;
}
/** About four minutes in all: nobody waits long for the next one. */
export const STAGES: readonly Stage[] = [
  { waitMs: 35_000, closeMs: 30_000, r: 18, bite: 2 },
  { waitMs: 25_000, closeMs: 25_000, r: 11, bite: 4 },
  { waitMs: 20_000, closeMs: 20_000, r: 6.5, bite: 7 },
  { waitMs: 15_000, closeMs: 18_000, r: 3, bite: 11 },
  { waitMs: 10_000, closeMs: 15_000, r: 0, bite: 18 },
];
export const ROYALE_MS = STAGES.reduce((ms, s) => ms + s.waitMs + s.closeMs, 0);

export interface Circle {
  x: number;
  z: number;
  r: number;
}
/** The circle as it is now, and the one it is on its way to. */
export interface Ring {
  from: Circle;
  to: Circle;
  /** When it begins to close and when it has (the server's clock). */
  closesAt: number;
  closedAt: number;
  bite: number;
  /** Which of `STAGES`. */
  stage: number;
}

/** Somewhere to patch oneself up. */
export interface Kit {
  id: number;
  x: number;
  z: number;
}

/** A Battle Royale as everybody is told of it. */
export interface Royale {
  /** `soon`: joining; `on`; `over`: somebody has won. */
  phase: "soon" | "on" | "over";
  /** Who asked for it. */
  by: number;
  /** When it begins (`soon`), or began. */
  startsAt: number;
  ring: Ring | null;
  kits: Kit[];
  alive: number;
  total: number;
  winner: number | null;
  /** When everyone is back to the usual (`over`). */
  endsAt: number;
}

/** What the rest of the town hears of it, for the box at the side. */
export interface RoyaleNews {
  phase: Royale["phase"];
  by: string;
  startsAt: number;
  alive: number;
}

/**
 * Every circle there will be, the first all round the town. Worked out from the last one backwards, each round the next,
 * so that whoever stands in the next one is never outside this one, and the last is somewhere one can stand.
 */
export function circlesFor(
  town: { x0: number; z0: number; x1: number; z1: number },
  end: readonly [number, number],
  random: () => number,
): Circle[] {
  const out: Circle[] = [{ x: end[0], z: end[1], r: STAGES.at(-1)!.r }];
  for (let i = STAGES.length - 2; i >= 0; i--) {
    const inner = out[0]!;
    const { r } = STAGES[i]!;
    // Anywhere it still holds the smaller one, less near the rim than chance would have it.
    const far = (r - inner.r) * Math.sqrt(random()) * 0.92;
    const turn = random() * Math.PI * 2;
    out.unshift({ x: inner.x + Math.sin(turn) * far, z: inner.z + Math.cos(turn) * far, r });
  }
  const [x, z] = [(town.x0 + town.x1) / 2, (town.z0 + town.z1) / 2];
  out.unshift({ x, z, r: Math.hypot(town.x1 - town.x0, town.z1 - town.z0) / 2 });
  return out;
}

/** The ring of stage `i`, from `at` on. */
export function ringOf(circles: readonly Circle[], i: number, at: number): Ring {
  const { waitMs, closeMs, bite } = STAGES[i]!;
  return {
    from: circles[i]!,
    to: circles[i + 1]!,
    closesAt: at + waitMs,
    closedAt: at + waitMs + closeMs,
    bite,
    stage: i,
  };
}

/** Where the ring is at `now`. */
export function circleAt({ from, to, closesAt, closedAt }: Ring, now: number): Circle {
  const t = Math.min(1, Math.max(0, (now - closesAt) / (closedAt - closesAt)));
  return {
    x: from.x + (to.x - from.x) * t,
    z: from.z + (to.z - from.z) * t,
    r: from.r + (to.r - from.r) * t,
  };
}

export const isOutside = (at: { x: number; z: number }, c: Circle): boolean =>
  Math.hypot(at.x - c.x, at.z - c.z) > c.r;
