/** Somebody in the shooter, as the simulation has them: a body, the arms it holds, and one command that moves both. */
import { type Arms, gunIn, type Handled, handleArms, isBusy, newArms } from "./arms.ts";
import { type Body, moveBody, newBody } from "./body.ts";
import type { Loadout, Slot } from "./guns.ts";
import type { Solids } from "./solids.ts";

export interface Fighter {
  body: Body;
  arms: Arms;
}

export const newFighter = (x: number, z: number, guns: Loadout): Fighter => ({
  body: newBody(x, z),
  arms: newArms(guns),
});

/** What a client sends for one tick: what is held down, where it looks and which gun it wants in hand. */
export interface Command {
  /** Counts up by one, from the client's first. */
  seq: number;
  keys: number;
  yaw: number;
  pitch: number;
  slot: Slot;
}

/** Straight up and straight down are as far as a neck goes. */
export const PITCH_MAX = 1.5;
/** An angle on the wire is a whole number of these, so both sides turn by exactly the same. */
export const ANGLE = 10_000;
export const roundAngle = (a: number): number => Math.round(a * ANGLE) / ANGLE;

/** One tick of `f` under `cmd`. Changes `f`. */
export function stepFighter(f: Fighter, cmd: Command, solids: Solids): Handled {
  const { body, arms } = f;
  moveBody(
    body,
    { keys: cmd.keys, yaw: cmd.yaw, pace: gunIn(arms).pace, aim: arms.aim, busy: isBusy(arms) },
    solids,
  );
  return handleArms(arms, cmd.keys, cmd.slot, {
    speed: Math.sqrt(body.vx * body.vx + body.vz * body.vz),
    inAir: !body.onGround,
    duck: body.duck,
    sprinting: body.sprinting,
  });
}

/** Where `f` really points under `cmd`: where it looks, and what the gun has climbed. */
export const aimOf = (f: Fighter, cmd: Pick<Command, "yaw" | "pitch">): [yaw: number, pitch: number] => [
  cmd.yaw + f.arms.kickYaw,
  Math.min(PITCH_MAX, cmd.pitch + f.arms.kickPitch),
];
