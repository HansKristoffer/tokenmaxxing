/**
 * What goes over the line in the shooter. Positions go out many times a second to everybody, so they are text, written
 * once for all (as the town's `moves` are); the rest is small and rare.
 */
import type { Look } from "../world.ts";
import type { Arms } from "./arms.ts";
import type { Body } from "./body.ts";
import { ANGLE, type Command, type Fighter } from "./fighter.ts";
import { GUN_IDS, type GunId, type Slot } from "./guns.ts";
import { STUFF, type Stuff } from "./solids.ts";

/** How often the arena says where everybody is, while somebody plays. */
export const SEND_MS = 33;
/** How often the ones who only pass by in town hear of it. */
export const TOWN_EVERY = 3;

/** The two sides. In a Battle Royale nobody has one. */
export type Team = "tabs" | "spaces";
export const TEAMS: readonly Team[] = ["tabs", "spaces"];
export const TEAM_NAMES: Record<Team, string> = { tabs: "Tabs", spaces: "Spaces" };
export const otherTeam = (t: Team): Team => (t === "tabs" ? "spaces" : "tabs");

/** Who somebody in the shooter is. Sent when it changes. */
export interface FighterInfo {
  id: number;
  name: string;
  look: Look;
  level: number;
  companyId: number | null;
  team: Team;
  /** This round. */
  kills: number;
  deaths: number;
  alive: boolean;
}

/** Where somebody is and what they are at, as everybody sees them. */
export interface Seen {
  id: number;
  /**
   * How long before the tick this was so, ms. Commands come in handfuls, so where the server has somebody at a tick
   * is a moment ago, now more, now less; shown as if it were now, they would stutter.
   */
  age: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  duck: number;
  gun: GunId;
  aiming: boolean;
  onGround: boolean;
  sprinting: boolean;
  reloading: boolean;
  /** Just back: nothing hurts them yet. */
  shielded: boolean;
}

/** A shot everybody sees and hears: from where, and where each bullet ended. */
export interface SeenShot {
  id: number;
  gun: GunId;
  /** The ends of its bullets, and what each met: town, or a person, or the sky. */
  ends: { x: number; y: number; z: number; met: Stuff | "person" | "sky" }[];
}

/** One tick of the arena. */
export interface Tick {
  /** The server's clock, ms. */
  t: number;
  seen: Seen[];
  shots: SeenShot[];
}

const FLAG = { duck: 1, aim: 2, air: 4, sprint: 8, reload: 16, shield: 32 } as const;
const cm = (n: number): number => Math.round(n * 100);
const MET = [...STUFF, "person", "sky"] as const;

export function writeTick(tick: Tick): string {
  const seen = tick.seen
    .map((s) => {
      const flags =
        (s.duck > 0.5 ? FLAG.duck : 0) |
        (s.aiming ? FLAG.aim : 0) |
        (s.onGround ? 0 : FLAG.air) |
        (s.sprinting ? FLAG.sprint : 0) |
        (s.reloading ? FLAG.reload : 0) |
        (s.shielded ? FLAG.shield : 0);
      // Turned right round many times a yaw is still one turn.
      const turn = Math.PI * 2;
      const yaw = Math.round((((s.yaw % turn) + turn) % turn) * 1000);
      return `${s.id},${cm(s.x)},${cm(s.y)},${cm(s.z)},${yaw},${Math.round(s.pitch * 1000)},${flags},${GUN_IDS.indexOf(s.gun)},${Math.round(s.age)}`;
    })
    .join(";");
  const shots = tick.shots
    .map((s) => {
      const ends = s.ends.map((e) => `${cm(e.x)},${cm(e.y)},${cm(e.z)},${MET.indexOf(e.met)}`).join(",");
      return `${s.id},${GUN_IDS.indexOf(s.gun)},${ends}`;
    })
    .join(";");
  return `${tick.t}|${seen}|${shots}`;
}

export function readTick(wire: string): Tick {
  const [t, seen, shots] = wire.split("|") as [string, string, string];
  return {
    t: Number(t),
    seen: seen
      ? seen.split(";").map((part): Seen => {
          const [id, x, y, z, yaw, pitch, flags, gun, age] = part.split(",").map(Number) as number[];
          const has = (f: number) => (flags! & f) !== 0;
          return {
            id: id!,
            age: age!,
            x: x! / 100,
            y: y! / 100,
            z: z! / 100,
            yaw: yaw! / 1000,
            pitch: pitch! / 1000,
            duck: has(FLAG.duck) ? 1 : 0,
            gun: GUN_IDS[gun!] ?? "knife",
            aiming: has(FLAG.aim),
            onGround: !has(FLAG.air),
            sprinting: has(FLAG.sprint),
            reloading: has(FLAG.reload),
            shielded: has(FLAG.shield),
          };
        })
      : [],
    shots: shots
      ? shots.split(";").map((part): SeenShot => {
          const n = part.split(",").map(Number);
          const ends: SeenShot["ends"] = [];
          for (let i = 2; i + 3 < n.length; i += 4)
            ends.push({
              x: n[i]! / 100,
              y: n[i + 1]! / 100,
              z: n[i + 2]! / 100,
              met: MET[n[i + 3]!] ?? "sky",
            });
          return { id: n[0]!, gun: GUN_IDS[n[1]!] ?? "knife", ends };
        })
      : [],
  };
}

/** A batch of commands: consecutive, and what the server's clock said of the others when they were given. */
export interface Batch {
  /** The time on the server's clock at which this client was showing everybody else. */
  at: number;
  commands: Command[];
}

/** The most commands one message may carry: a second's worth, for a client that hung. */
const MOST = 60;

export function writeBatch(b: Batch): string {
  const first = b.commands[0]!;
  const list = b.commands.map(
    (c) => `${c.keys},${Math.round(c.yaw * ANGLE)},${Math.round(c.pitch * ANGLE)},${c.slot}`,
  );
  return `${first.seq}|${Math.round(b.at)}|${list.join(";")}`;
}

/** A batch off the wire, or null for anything that isn't one. */
export function readBatch(raw: unknown): Batch | null {
  if (typeof raw !== "string" || raw.length > 4000) return null;
  const [seq, at, list] = raw.split("|");
  const first = Number(seq);
  const when = Number(at);
  if (!list || !Number.isSafeInteger(first) || first < 0 || !Number.isFinite(when)) return null;
  const commands: Command[] = [];
  for (const [i, part] of list.split(";").entries()) {
    if (i >= MOST) return null;
    const [keys, yaw, pitch, slot] = part.split(",").map(Number);
    if (![keys, yaw, pitch].every(Number.isSafeInteger) || !(slot === 0 || slot === 1 || slot === 2))
      return null;
    if (keys! < 0 || keys! > 1023 || Math.abs(pitch!) > 1.6 * ANGLE) return null;
    commands.push({
      seq: first + i,
      keys: keys!,
      yaw: yaw! / ANGLE,
      pitch: pitch! / ANGLE,
      slot: slot as Slot,
    });
  }
  return { at: when, commands };
}

/** Your own state as the server has it, to put your guess right with. `seq` is the last command it has seen to. */
export interface Truth {
  seq: number;
  body: Body;
  arms: Omit<Arms, "guns">;
  hp: number;
}

export const truthOf = (seq: number, f: Fighter, hp: number): Truth => {
  const { guns: _, ...arms } = f.arms;
  return { seq, body: { ...f.body }, arms: { ...arms, rounds: [...arms.rounds] }, hp };
};

/** What the arena tells one player, or all of them, as it happens. */
export interface HitNews {
  victim: number;
  damage: number;
  head: boolean;
  killed: boolean;
  /** The first of you to see it lands here: for the number that floats up. */
  x: number;
  y: number;
  z: number;
}
export interface HurtNews {
  /** Null: the circle. */
  by: number | null;
  damage: number;
  hp: number;
  /** Where it came from, for the mark at the edge of the picture. */
  x: number;
  z: number;
}
export interface KillNews {
  killer: number | null;
  victim: number;
  gun: GunId | "circle";
  head: boolean;
}

export type Phase = "play" | "over";
/** How the round stands. */
export interface Score {
  tabs: number;
  spaces: number;
  phase: Phase;
  /** When the round, or the pause after it, ends (the server's clock). */
  endsAt: number;
  winner: Team | "draw" | null;
}
