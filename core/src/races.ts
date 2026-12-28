/**
 * Street races: the courses on the town's roads, and one race from the moment somebody calls it until its coins are
 * handed out. Pure, so the server judges a race and the client shows it from the same rules.
 *
 * Whoever calls a race picks the course, the stake and the cars. It is `open` until `OPEN_MS` is up or the caller starts
 * it, on the `grid` while the last bets go down, `racing` from the lights until everybody is home or out, then `over`.
 * Everybody drives through the course's gates in order; the pot is shared by place, as at a game table, and whoever
 * looks on can back a racer (`payouts.ts`).
 *
 * The cars of a race go through one another, and through whatever is parked in the road. Where the others are is a
 * moment old by the time one sees it, so a bump would be decided by the line and not by the driving.
 */
import { type CarModel, KMH } from "./cars.ts";
import { NARROWEST } from "./drive.ts";
import {
  MAX_SIDE_BET,
  MAX_STAKE,
  potShares,
  type SideBet,
  SPLITS,
  type Split,
  sideBetShares,
} from "./games/payouts.ts";
import { ROADS } from "./old-town.ts";

export type Spot = readonly [x: number, y: number];

export interface Course {
  /** In `course_times`: never change one. */
  id: CourseId;
  name: string;
  blurb: string;
  /** Times round it, for a circuit; null for a run from one place to another. */
  laps: number | null;
  /** Down the middle of the roads, corner to corner, from the start; a circuit ends where it began. */
  line: readonly Spot[];
  /** Where along the line its gates are, for one that goes over the grass; else they are worked out (`gatesOf`). */
  gatesAt?: readonly number[];
  /** Its grid stands along the line behind the start, two abreast or in single file; else straight behind it. */
  grid?: "abreast" | "file";
}

export type CourseId =
  "drag" | "lille-by" | "night-mail" | "ring" | "eight" | "grand-tour" | "limits" | "drawn";

/** The middle of a road (`ROADS`), across it: the courses go where the roads do. */
const middleOf = (name: string): number => {
  const [x0, y0, x1, y1] = ROADS.find((r) => r.name === name)!.box;
  return x1 - x0 < y1 - y0 ? (x0 + x1 + 1) / 2 : (y0 + y1 + 1) / 2;
};
const [WEST, EAST, OUTER] = ["West Road", "East Road", "Outer Road"].map(middleOf) as [
  number,
  number,
  number,
];
const [NORTH, FAELLED, COAST] = ["North Road", "Fælledvej", "Coast Road"].map(middleOf) as [
  number,
  number,
  number,
];

export const COURSES: readonly Course[] = [
  {
    id: "drag",
    name: "Coast Road Drag",
    blurb: "One straight, no corners, no excuses.",
    laps: null,
    line: [
      [-7, COAST],
      [66, COAST],
    ],
  },
  {
    id: "lille-by",
    name: "Lille By Loop",
    blurb: "Four corners, three times. The neighbours have been told.",
    laps: 3,
    line: [
      [62, FAELLED],
      [OUTER, FAELLED],
      [OUTER, NORTH],
      [EAST, NORTH],
      [EAST, FAELLED],
      [62, FAELLED],
    ],
  },
  {
    id: "eight",
    name: "The Figure Eight",
    blurb: "Round one quarter and then the other, the other way round. Look both ways in the middle.",
    laps: 2,
    line: [
      [60, FAELLED],
      [OUTER, FAELLED],
      [OUTER, NORTH],
      [EAST, NORTH],
      [EAST, FAELLED],
      [OUTER, FAELLED],
      [OUTER, COAST],
      [EAST, COAST],
      [EAST, FAELLED],
      [60, FAELLED],
    ],
  },
  {
    id: "night-mail",
    name: "The Night Mail",
    blurb: "North Road to the garage by way of everywhere. Signed for on arrival.",
    laps: null,
    line: [
      [-6, NORTH],
      [EAST, NORTH],
      [EAST, FAELLED],
      [OUTER, FAELLED],
      [OUTER, COAST],
      [6, COAST],
    ],
  },
  {
    id: "ring",
    name: "The Ring",
    blurb: "Twice round the old town. It has a wall for a reason.",
    laps: 2,
    line: [
      [6, COAST],
      [WEST, COAST],
      [WEST, NORTH],
      [EAST, NORTH],
      [EAST, COAST],
      [6, COAST],
    ],
  },
  {
    id: "grand-tour",
    name: "The Grand Tour",
    blurb: "Every road that goes round, flat out.",
    laps: 1,
    line: [
      [20, COAST],
      [WEST, COAST],
      [WEST, NORTH],
      [OUTER, NORTH],
      [OUTER, COAST],
      [20, COAST],
    ],
  },
];

/**
 * A course worked out from the town as it stands (`town-limits.ts`, `race-draw.ts`), as it goes over the line: whole
 * numbers, for it is sent with every word of its race.
 */
export interface Route {
  /** Corner to corner, a circuit from its start and back to it: x, y, x, y, in quarters of a tile. */
  line: readonly number[];
  /** Where along it the gates are, in tiles; the first is the start, and of one that goes one way the last the finish. */
  gates: readonly number[];
  /** Of one that was drawn: what it is called, where whoever drew it pointed, its laps, and room for two on its grid. */
  name?: string;
  points?: readonly number[];
  laps?: number | null;
  abreast?: boolean;
}

/** The one course that grows with the town: every race on it brings its own `Route`. */
export const LIMITS = {
  id: "limits",
  name: "Town Limits",
  blurb: "By the outermost streets on every side of town. When the town grows, so does this.",
} as const;
/** The ones people draw themselves. */
export const DRAWN = {
  id: "drawn",
  name: "Your own course",
  blurb: "Drawn by hand. Nobody promised that it is fair.",
} as const;

/** The course of a race on `id`; `route` for one that is worked out. */
export function courseOf(id: unknown, route: Route | null = null): Course | undefined {
  if (id !== LIMITS.id && id !== DRAWN.id) return COURSES.find((c) => c.id === id);
  if (!route) return;
  let course = routed.get(route);
  if (!course) {
    const line = Array.from({ length: route.line.length / 2 }, (_, i): Spot => [
      route.line[i * 2]! / 4,
      route.line[i * 2 + 1]! / 4,
    ]);
    course =
      id === LIMITS.id
        ? { ...LIMITS, laps: 1, line, gatesAt: route.gates }
        : {
            ...DRAWN,
            name: route.name || DRAWN.name,
            laps: route.laps ?? null,
            line,
            gatesAt: route.gates,
            grid: route.abreast ? "abreast" : "file",
          };
    routed.set(route, course);
  }
  return course;
}
const routed = new WeakMap<Route, Course>();

/** The course of a race, or of a practice (`practice.ts`). */
export const courseIn = (race: Pick<Race, "course" | "route">): Course => courseOf(race.course, race.route)!;

export const isCourseId = (id: unknown): id is CourseId =>
  id === LIMITS.id || id === DRAWN.id || COURSES.some((c) => c.id === id);

/** A line over the road at (x, y), driven through going `a`. */
export interface Gate {
  x: number;
  y: number;
  a: number;
}

/** Half a gate: the roadway, its pavements, and a little for whoever ran wide. */
export const GATE_HALF = 3.5;
/** About how far it is from one gate to the next along a straight, tiles. */
const GATE_EVERY = 22;

const gates = new WeakMap<Course, Gate[]>();

/** The gates of a course in the order they are driven, the start first; a circuit's last leads back to the start. */
export function gatesOf(course: Course): readonly Gate[] {
  let out = gates.get(course);
  if (out) return out;
  out = [];
  const { line, laps, gatesAt } = course;
  let past = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i]!, line[i + 1]!];
    const long = Math.hypot(bx - ax, by - ay);
    const a = Math.atan2(by - ay, bx - ax);
    const at = (d: number): Gate => ({ x: ax + Math.cos(a) * d, y: ay + Math.sin(a) * d, a });
    if (gatesAt) {
      for (const d of gatesAt) if (d >= past && d < past + long) out.push(at(d - past));
      past += long;
      continue;
    }
    if (i === 0) out.push(at(0));
    // Clear of the corners at both ends, where everybody takes their own way round.
    const n = Math.max(1, Math.round(long / GATE_EVERY));
    for (let k = 0; k < n; k++) out.push(at(((k + 0.5) * long) / n));
    if (laps === null && i + 2 === line.length) out.push(at(long));
  }
  gates.set(course, out);
  return out;
}

/** How many gates there are to drive through in all, the start and the finish among them. */
export const gatesIn = (course: Course): number =>
  gatesOf(course).length * (course.laps ?? 1) + (course.laps ? 1 : 0);

/** The gate that comes after `passed` of them. */
export const nextGate = (course: Course, passed: number): Gate => {
  const all = gatesOf(course);
  return all[passed % all.length]!;
};

/** The lap somebody is on, from 1. */
export const lapOf = (course: Course, passed: number): number =>
  Math.min(course.laps ?? 1, Math.max(1, Math.ceil(passed / gatesOf(course).length)));

/** Corners no further apart than this are one turn, tiles; and it is one from so sharp on, radians. */
const ONE_TURN = 5;
const TURN = 0.7;

/** How many turns there are from the lights to the flag, and how sharp each is, once round. */
export function turnsOf({ line, laps }: Course): { turns: number; sharpest: number[] } {
  // A circuit turns at its start too, if it does.
  const round = laps === null ? line : [...line, line[1]!];
  const sharpest: number[] = [];
  let sum = 0;
  let since = 0;
  const done = () => {
    if (Math.abs(sum) >= TURN) sharpest.push(Math.abs(sum));
    sum = 0;
  };
  for (let i = 1; i + 1 < round.length; i++) {
    const [[ax, ay], [bx, by], [cx, cy]] = [round[i - 1]!, round[i]!, round[i + 1]!];
    since = Math.hypot(bx - ax, by - ay);
    const turn = Math.atan2(cy - by, cx - bx) - Math.atan2(by - ay, bx - ax);
    const sharp = Math.atan2(Math.sin(turn), Math.cos(turn));
    // Another way round, or a stretch of straight: that is the next one.
    if (since > ONE_TURN || sharp * sum < 0) done();
    sum += sharp;
  }
  done();
  return { turns: sharpest.length * (laps ?? 1), sharpest };
}

/** From the lights to the flag, tiles. */
export function lengthOf(course: Course): number {
  let once = 0;
  for (let i = 1; i < course.line.length; i++)
    once += Math.hypot(
      course.line[i]![0] - course.line[i - 1]![0],
      course.line[i]![1] - course.line[i - 1]![1],
    );
  // One way, the grid stands on the first of the line.
  return once * (course.laps ?? 1) - (course.laps === null ? (course.gatesAt?.[0] ?? 0) : 0);
}

/**
 * A course's name in the book of times: another for every way it has been laid, so nobody's time stands on a course that
 * has grown since.
 */
export function layOf(course: Course): string {
  let h = course.laps ?? 0;
  for (const v of course.line.flat()) h = Math.imul(h ^ (v * 4), 0x01000193) >>> 0;
  return `${course.id}.${h.toString(36)}`;
}

interface Point {
  x: number;
  y: number;
}

/** How far along the way from `from` to `to` gate `g` is driven through, 0 to 1; null when it isn't. */
export function through(g: Gate, from: Point, to: Point): number | null {
  const [cos, sin] = [Math.cos(g.a), Math.sin(g.a)];
  const before = (from.x - g.x) * cos + (from.y - g.y) * sin;
  const after = (to.x - g.x) * cos + (to.y - g.y) * sin;
  if (before >= 0 || after < 0) return null;
  const k = before / (before - after);
  const [x, y] = [from.x + (to.x - from.x) * k - g.x, from.y + (to.y - from.y) * k - g.y];
  return Math.abs(y * cos - x * sin) <= GATE_HALF ? k : null;
}

/** The gates somebody who has `passed` so many has after going from `from` to `to`, and where on the way the last was. */
export function advance(
  course: Course,
  passed: number,
  from: Point,
  to: Point,
): { passed: number; at: number } {
  const most = gatesIn(course);
  let at = 0;
  while (passed < most) {
    const k = through(nextGate(course, passed), from, to);
    if (k === null || k < at) break;
    at = k;
    passed++;
  }
  return { passed, at };
}

// MARK: The grid

export const MAX_RACERS = 8;
/** From the start line back to the first row, from one row to the next, how far the right car stands behind the left. */
const FRONT = 2.4;
const ROW = 3.4;
const STAGGER = 1.2;
/** Off the middle of the road, tiles. */
const LANE = 1.05;

/** From one car to the next in single file. They go through one another, so a car's length is not needed. */
const FILE = 1.6;

/** Where the car in `slot` waits for the lights: behind the start, the first to enter in front. */
export function slotOf(course: Course, slot: number): Gate {
  const start = gatesOf(course)[0]!;
  if (course.grid === "file") return behind(course, FRONT + slot * FILE);
  const side = slot % 2 === 0 ? -1 : 1;
  const back = FRONT + Math.floor(slot / 2) * ROW + (side > 0 ? STAGGER : 0);
  const { x, y, a } = course.grid
    ? behind(course, back)
    : { x: start.x - Math.cos(start.a) * back, y: start.y - Math.sin(start.a) * back, a: start.a };
  return { x: x - Math.sin(a) * side * LANE, y: y + Math.cos(a) * side * LANE, a };
}

/** The place `back` tiles before the start along the line, round the end of a circuit. */
function behind({ line, laps, gatesAt }: Course, back: number): Gate {
  let left = laps === null ? gatesAt![0]! - back : -back;
  for (let i = left < 0 ? line.length - 1 : 1; ; i += left < 0 ? -1 : 1) {
    const [[ax, ay], [bx, by]] = [line[i - 1]!, line[i]!];
    const long = Math.hypot(bx - ax, by - ay);
    const a = Math.atan2(by - ay, bx - ax);
    const at = (d: number): Gate => ({ x: ax + Math.cos(a) * d, y: ay + Math.sin(a) * d, a });
    if (left < 0) {
      if (left + long >= 0 || i === 1) return at(Math.max(0, long + left));
      left += long;
    } else {
      if (left <= long || i === line.length - 1) return at(left);
      left -= long;
    }
  }
}

// MARK: Cars

/** Anything on wheels may race. `level`: it all goes the same, whatever it is. `open`: as it was bought. */
export type Tune = "level" | "open";
export const TUNES: Record<Tune, { name: string; says: string }> = {
  level: { name: "Same tune", says: "Everything goes the same, a bycykel too. The driving decides." },
  open: {
    name: "As bought",
    says: "Everything goes as it was bought. A Veyrun is a Veyrun, and a bycykel is a bycykel.",
  },
};
/** What every car of a `level` race is made to do: about what a good sports car does. */
const LEVEL = { top: 12.6, pull: 8.4, grip: 0.86, rough: 0.42 } as const;

/** Over the grass every car has tyres for it: at least this much of its top speed is left there. */
const RALLY = 0.78;

/**
 * `model` as it goes in a race on `course`. What has two wheels is held to a car's width there: what keeps the cars on
 * the road keeps it there too, or it would cut every corner through the old town. And everybody's speed is told on
 * one scale: side by side, a bycykel and a car read the same.
 */
export function tuned(model: CarModel, tune: Tune, course: Course): CarModel {
  const goes = {
    ...model,
    ...(tune === "level" && LEVEL),
    width: Math.max(model.width, NARROWEST),
    dial: KMH,
  };
  return course.gatesAt ? { ...goes, rough: Math.max(goes.rough, RALLY) } : goes;
}

/** What you race in without a car at hand (`CAR_MODELS`). */
export const LOANER = "corollama";

// MARK: A race

/** From calling it to the grid, at most; and on the grid until the lights. */
export const OPEN_MS = 60_000;
export const GRID_MS = 12_000;
/** The longest a race goes on: a while, and as long as somebody takes who dawdles at so many tiles a second. */
const LONGEST_MS = 60_000;
const DAWDLE = 3.5;
export const limitOf = (course: Course): number => LONGEST_MS + (lengthOf(course) / DAWDLE) * 1000;
/** Once the first is home, the others have this long. */
export const LAST_HOME_MS = 30_000;
/** How long the result stays up; and why there was no race. */
export const OVER_MS = 25_000;
export const CALLED_OFF_MS = 6_000;
/** The lights come on, one a second, this long before they go out. */
export const LIGHTS_MS = 3_000;

export const STAKES = [0, 25, 50, 100, 250, MAX_STAKE] as const;
export { MAX_SIDE_BET };

/** How a race is kept among the games played (`match_players.game`), and what it is called there. */
export const RACE_GAME = "race";
export const RACE_GAME_NAME = "Street racing";

export interface Racer {
  id: number;
  name: string;
  /** The car's model, once they are on the grid. */
  car: string | null;
  /** Their place on the grid. */
  slot: number;
  /** Gates behind them. */
  passed: number;
  /** Home, so many ms after the lights; null until then. */
  ms: number | null;
  /** Out of it: they got out, or their line went. */
  isOut: boolean;
}

/** Coins to somebody. */
export interface Coins {
  id: number;
  coins: number;
}

export interface RaceResult {
  /** Best first; a dead heat shares its place. Empty when it was called off. */
  places: number[][];
  /** What each takes of the pot, and of the bets. */
  pot: Coins[];
  bets: Coins[];
  /** Nobody backed the winner: every bet went back. */
  isBetsBack: boolean;
  /** Why there was no race, if there was none: every coin went back. */
  calledOff: string | null;
}

/** What whoever calls a race asks for. */
export interface Call {
  course: CourseId;
  tune: Tune;
  /** Coins each racer puts in the pot. */
  stake: number;
  split: Split;
}

/** A race as everybody hears of it. */
export interface Race extends Call {
  id: number;
  /** The way it goes, on the course that grows with the town; null on the others. */
  route: Route | null;
  /** Who called it. */
  by: number;
  phase: "open" | "grid" | "racing" | "over";
  /** When this phase ends at the latest (epoch ms). */
  until: number;
  /** When the lights go out; null before the grid. */
  goAt: number | null;
  racers: Racer[];
  bets: SideBet[];
  result: RaceResult | null;
  /** The coins are where they belong. */
  isPaid: boolean;
  /** The best anybody has done this course in such cars, when it was done in this race. */
  record: { id: number; ms: number } | null;
}

/** One time in a course's book. */
export interface RaceTime {
  /** The course as it was laid (`layOf`). */
  lay: string;
  tune: Tune;
  userId: number;
  name: string;
  ms: number;
  /** The car's model. */
  car: string;
  at: number;
}

/** `raw` as the page sent it, or what is wrong with it. */
export function checkCall(raw: unknown): Call | { refused: string } {
  const { course, tune, stake, split } = (
    typeof raw === "object" && raw !== null ? raw : {}
  ) as Partial<Call>;
  if (!isCourseId(course)) return { refused: "There's no such course." };
  if (tune !== "level" && tune !== "open") return { refused: "Which cars?" };
  if (!Number.isInteger(stake) || stake! < 0 || stake! > MAX_STAKE)
    return { refused: `A stake is 0 to ${MAX_STAKE} coins.` };
  if (typeof split !== "string" || !Object.hasOwn(SPLITS, split)) return { refused: "Who gets the pot?" };
  return { course, tune, stake: stake!, split };
}

export const racerIn = (race: Race, id: number): Racer | undefined => race.racers.find((r) => r.id === id);

/** Still to come home. */
export const isRunning = (r: Racer): boolean => !r.isOut && r.ms === null;

/** Whether `id` has a place in `race` that keeps them from another. */
export const isTakenBy = (race: Race, id: number): boolean => {
  const racer = racerIn(race, id);
  return racer !== undefined && race.phase !== "over" && isRunning(racer);
};

/** Alone one drives against the clock; coins need somebody to win them from. */
export const fewest = (race: Pick<Race, "stake">): number => (race.stake > 0 ? 2 : 1);

/** Bets go down until the lights go out. */
export const takesBets = (race: Race, now: number): boolean =>
  race.phase === "open" || (race.phase === "grid" && now < race.goAt!);

/** Why `id` can't put `amount` on `on`, or null when they can. */
export function betRefused(race: Race, id: number, on: unknown, amount: unknown, now: number): string | null {
  if (!takesBets(race, now)) return "Bets are closed.";
  if (racerIn(race, id)) return "You can't bet on your own race.";
  if (race.bets.some((b) => b.userId === id)) return "You've already bet on this one.";
  if (!race.racers.some((r) => r.id === on)) return "They're not racing.";
  if (!Number.isInteger(amount) || (amount as number) < 1 || (amount as number) > MAX_SIDE_BET)
    return `A bet is 1 to ${MAX_SIDE_BET} coins.`;
  return null;
}

/**
 * Everybody as they lie, best first: those home by their time, then whoever has more gates behind them, and of two with
 * as many the one nearer the next (`where`, if it is known), those out last.
 */
export function standings(race: Race, where?: (id: number) => Point | undefined): Racer[] {
  const course = courseIn(race);
  const toGo = (r: Racer): number => {
    const at = where?.(r.id);
    if (!at) return 0;
    const g = nextGate(course, r.passed);
    return Math.hypot(at.x - g.x, at.y - g.y);
  };
  const rank = (r: Racer): number => (r.ms !== null ? 0 : r.isOut ? 2 : 1);
  return race.racers
    .map((r) => ({ r, far: isRunning(r) ? toGo(r) : 0 }))
    .sort(
      (a, b) =>
        rank(a.r) - rank(b.r) ||
        (a.r.ms ?? 0) - (b.r.ms ?? 0) ||
        b.r.passed - a.r.passed ||
        a.far - b.far ||
        a.r.slot - b.r.slot,
    )
    .map(({ r }) => r);
}

const calledOff = (why: string): RaceResult => ({
  places: [],
  pot: [],
  bets: [],
  isBetsBack: true,
  calledOff: why,
});

/** How it ended: who came where, and whose the coins are. Called off, for `why`, or when nobody got home. */
export function resultOf(race: Race, why: string | null = null): RaceResult {
  if (why !== null) return calledOff(why);
  if (!race.racers.some((r) => r.ms !== null)) return calledOff("Nobody made it to the flag.");
  const places: Racer[][] = [];
  for (const r of standings(race)) {
    const last = places.at(-1)?.[0];
    // Dead level: the same time, or as far as each other with nobody to say who was ahead.
    if (last && last.ms === r.ms && last.passed === r.passed && (r.ms !== null || last.isOut === r.isOut))
      places.at(-1)!.push(r);
    else places.push([r]);
  }
  const ids = places.map((group) => group.map((r) => r.id));
  const side = sideBetShares(race.bets, ids[0]!);
  const coins = (shares: Map<number, number>): Coins[] => [...shares].map(([id, n]) => ({ id, coins: n }));
  return {
    places: ids,
    pot: coins(potShares(ids, race.stake * race.racers.length, race.split)),
    bets: coins(side.shares),
    isBetsBack: side.refund,
    calledOff: null,
  };
}

/** `62340` as `1:02.34`. */
export function raceTime(ms: number): string {
  const hundredths = Math.floor(ms / 10);
  const s = Math.floor(hundredths / 100);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 60)}:${two(s % 60)}.${two(hundredths % 100)}`;
}
