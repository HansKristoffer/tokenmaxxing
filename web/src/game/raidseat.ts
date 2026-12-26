import { canSit, ownSeatAt } from "@tokenmaxxing/core/raid.ts";
import type { Facing } from "@tokenmaxxing/core/world.ts";
import { conn } from "../net.ts";
import { act } from "./prompt.ts";
import { seatTile } from "./raid.ts";
import { send } from "./send.ts";
import { self, world } from "./world.ts";

/** The pet's location for its raid shots, in 3D world coordinates. */
export const raidPet: { at: [number, number] | null } = { at: null };

export function mySeat(): [number, number] | null {
  return world.room === "dungeon" ? seatTile(world.selfId) : null;
}

export function seated(): boolean {
  return world.room === "dungeon" && self()?.state === "sit";
}

export function seatedAt(): [number, number] | null {
  const me = self();
  return seated() && me ? [me.x, me.y] : null;
}

export function standUp(): void {
  if (seated()) send(conn.step("up"));
}

export function sitsAt(x: number, y: number): boolean {
  const me = self();
  const seat = mySeat();
  return (
    !!me &&
    canSit(world.room, seat, me.state) &&
    ownSeatAt(seat, x, y) &&
    !!seat &&
    Math.abs(me.x - seat[0]) + Math.abs(me.y - seat[1]) === 1
  );
}

export function sit(x: number, y: number): boolean {
  const me = self();
  const seat = mySeat();
  if (!me || !seat || !sitsAt(x, y)) return false;
  const dx = seat[0] - me.x;
  const dy = seat[1] - me.y;
  let dir: Facing = "down";
  if (dx < 0) dir = "left";
  else if (dx > 0) dir = "right";
  else if (dy < 0) dir = "up";
  return act("Take your desk", () => send(conn.sit(dir)));
}
