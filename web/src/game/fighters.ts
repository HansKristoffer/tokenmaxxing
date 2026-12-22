/**
 * The shooter's fighters as they pass through the flat town: the same little people, with a bib, a gun and a streak
 * where they shoot, and whatever a breakout has let out. The arena says where they are (`fps/live.ts`), not the world.
 */
import {
  EMERGE_MS,
  HOME_MS,
  isLeaving,
  ORB,
  SLAM_MS,
  STRIKE_AT,
  waysOf,
} from "@tokenmaxxing/core/fps/breakout.ts";
import type { GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { circleAt } from "@tokenmaxxing/core/fps/royale.ts";
import type { FighterInfo } from "@tokenmaxxing/core/fps/wire.ts";
import { type Facing, TILE } from "@tokenmaxxing/core/world.ts";
import { BOSS_SIZE, bossSprite } from "../art/bosses.ts";
import { characterFrame } from "../art/characters.ts";
import { MINION_H, MINION_W, minionFrame } from "../art/minions.ts";
import { C } from "../art/palette.ts";
import type { Foe } from "../fps/foes.ts";
import { live } from "../fps/live.ts";
import type { Ghost } from "../fps/others.ts";
import { fps } from "../fps/store.ts";
import { nameOf, TEAM_COLOR } from "../hud/fps/teams.ts";
import { type Frame, inView } from "./frame.ts";
import { pill } from "./labels.ts";
import { world } from "./world.ts";

const STREAK_MS = 90;
const DOWN_MS = 1400;
/** How long each gun is, pixels: enough to tell a rifle from a knife. */
const LONG: Record<GunId, number> = {
  knife: 4,
  pistol: 5,
  revolver: 6,
  smg: 7,
  shotgun: 10,
  m4: 10,
  sniper: 13,
};

interface Streak {
  at: number;
  from: [number, number];
  to: [number, number];
}
const streaks: Streak[] = [];
const down: { at: number; ghost: Ghost; info: FighterInfo }[] = [];

/** Which way of the four a yaw looks (0 is down the map, a quarter turn right). */
export function facingOf(yaw: number): Facing {
  const [x, y] = [Math.sin(yaw), Math.cos(yaw)];
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? "right" : "left";
  return y > 0 ? "down" : "up";
}

/** Where someone in the shooter is, in tiles as the world counts them; null for everybody else, and the fallen. */
export function fighterAt(id: number): { x: number; y: number } | null {
  const g = live.ghosts.get(id);
  return g ? { x: g.x - 0.5, y: g.z - 0.5 } : null;
}

export function drawFighters(f: Frame): void {
  if (world.room !== "town") return;
  const { g, now, items, labels, dpr } = f;
  const infos = new Map(fps.get().roster.map((r) => [r.id, r]));

  for (const s of live.shots) {
    if (s.gun === "knife") continue;
    const by = live.ghosts.get(s.id);
    if (by) for (const e of s.ends) streaks.push({ at: now, from: [by.x, by.z], to: [e.x, e.z] });
  }
  live.shots.length = 0;
  for (const { id, ghost } of live.falls) {
    const info = infos.get(id);
    if (info) down.push({ at: now, ghost, info });
  }
  live.falls.length = 0;
  while (streaks[0] && now - streaks[0].at > STREAK_MS) streaks.shift();
  while (down[0] && now - down[0].at > DOWN_MS) down.shift();

  for (const { at, ghost, info } of down) {
    const [px, py] = [ghost.x * TILE, ghost.z * TILE];
    const t = (now - at) / DOWN_MS;
    items.push({
      y: py + TILE / 2,
      draw: () => {
        g.save();
        g.globalAlpha = Math.min(1, (1 - t) * 3);
        g.translate(px, py);
        g.rotate((Math.min(1, t * 6) * Math.PI) / 2);
        g.drawImage(characterFrame(info.look, "down", "stand"), -8, -8);
        g.restore();
      },
    });
  }

  for (const ghost of live.ghosts.values()) {
    const info = infos.get(ghost.id);
    if (!info) continue;
    const [px, py] = [ghost.x * TILE - TILE / 2, ghost.z * TILE - TILE / 2];
    if (!inView(f, px, py, TILE, TILE, 3 * TILE)) continue;
    const facing = facingOf(ghost.yaw);
    const step =
      ghost.speed > 0.6 && ghost.onGround ? (Math.floor(now / 130) % 2 ? "walkA" : "walkB") : "stand";
    const top = Math.round(py - 2 - ghost.y * 12 + ghost.duck * 2);
    items.push({
      y: py + TILE - 0.5,
      draw: () => {
        g.fillStyle = C.shadow;
        g.fillRect(px + 4, py + 14, 8, 2);
        const gun = () => drawGun(g, ghost, px + 8, top + 11);
        if (facing === "up") gun();
        g.drawImage(characterFrame(info.look, facing, step), px, top);
        g.fillStyle = TEAM_COLOR[info.team];
        g.fillRect(px + 5, top + 10, 6, 3);
        if (facing !== "up") gun();
      },
    });
    const [sx, sy] = f.toScreen(px + 8, top - 1);
    labels.push(() => pill(g, sx, sy, nameOf(info), dpr, TEAM_COLOR[info.team], C.ink));
  }

  const { royale, skew } = fps.get();
  if (royale?.ring && royale.phase !== "soon") {
    // The circle, and the kits lying about in it.
    const c = circleAt(royale.ring, Date.now() + skew);
    items.push({
      y: Number.POSITIVE_INFINITY,
      draw: () => {
        g.strokeStyle = "rgba(141, 91, 255, 0.9)";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(c.x * TILE, c.z * TILE, Math.max(1, c.r * TILE), 0, Math.PI * 2);
        g.stroke();
      },
    });
    for (const k of royale.kits)
      items.push({
        y: k.z * TILE + TILE / 2,
        draw: () => {
          const [x, y] = [Math.round(k.x * TILE) - 4, Math.round(k.z * TILE) - 3];
          g.fillStyle = C.ink;
          g.fillRect(x - 1, y - 1, 10, 8);
          g.fillStyle = C.white;
          g.fillRect(x, y, 8, 6);
          g.fillStyle = C.flowerRed;
          g.fillRect(x + 3, y + 1, 2, 4);
          g.fillRect(x + 2, y + 2, 4, 2);
        },
      });
  }

  drawFoes(f);

  if (streaks.length > 0)
    items.push({
      // Over whoever it passes.
      y: Number.POSITIVE_INFINITY,
      draw: () => {
        g.strokeStyle = "rgba(255, 226, 140, 0.8)";
        g.lineWidth = 0.7;
        g.beginPath();
        for (const { from, to } of streaks) {
          g.moveTo(from[0] * TILE, from[1] * TILE - 5);
          g.lineTo(to[0] * TILE, to[1] * TILE - 5);
        }
        g.stroke();
      },
    });
}

/** A boss is this many times its sprite out here: it stands over the houses. */
const BOSS_UP = 3;

/** A breakout: the boss, its robots, the ring under a blow, and the orbs in the air. */
function drawFoes(f: Frame): void {
  const { g, now, items, labels, dpr } = f;
  const { breakout } = fps.get();
  live.bursts.length = 0;
  for (const foe of live.foes.values()) {
    const [px, py] = [Math.round(foe.x * TILE), Math.round(foe.z * TILE)];
    items.push({
      y: py,
      draw: () => {
        if (foe.kind === "boss") drawBoss(g, foe, breakout?.boss ?? "", px, py, now);
        else drawRobot(g, foe, px, py, now);
      },
    });
    if (foe.kind !== "boss" || isLeaving(foe.act) || !breakout) continue;
    const [sx, sy] = f.toScreen(px, py - BOSS_SIZE * BOSS_UP - 4);
    const text = `${breakout.emoji} ${breakout.name} ${Math.ceil(foe.hp * 100)}%`;
    labels.push(() => pill(g, sx, sy, text, dpr, "#ff5a4a", C.ink));
  }
  for (const o of live.orbs)
    items.push({
      y: Number.POSITIVE_INFINITY,
      draw: () => {
        const r = Math.max(1.5, ORB[o.kind].r * TILE);
        g.fillStyle = o.kind === "boss" ? "#ff7a5c" : "#9dff8a";
        g.beginPath();
        g.arc(o.x * TILE, o.z * TILE - o.y * 8, r, 0, Math.PI * 2);
        g.fill();
      },
    });
}

function drawBoss(
  g: CanvasRenderingContext2D,
  foe: Foe,
  id: string,
  px: number,
  py: number,
  now: number,
): void {
  // Coming up it is cut off at the ground; going home it gets smaller, and is in at the gate.
  const up = foe.act === "rise" ? Math.min(1, foe.since / EMERGE_MS) : 1;
  const home = foe.act === "home" ? Math.min(1, foe.since / HOME_MS) : 0;
  const size = BOSS_SIZE * BOSS_UP * (1 - home ** 2);
  const landing = foe.since / (SLAM_MS * STRIKE_AT);
  if (foe.act === "slam" && landing < 1) {
    g.strokeStyle = "rgba(255, 90, 60, 0.85)";
    g.fillStyle = "rgba(255, 90, 60, 0.22)";
    g.lineWidth = 1.5;
    const reach = waysOf(id).slamR * TILE;
    for (const [r, isFull] of [
      [reach, false],
      [reach * landing, true],
    ] as const) {
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      if (isFull) g.fill();
      else g.stroke();
    }
  }
  g.fillStyle = C.shadow;
  g.fillRect(px - size * 0.32, py - 2, size * 0.64, 5);
  const isBeaten = foe.hp <= 0;
  const hop = foe.speed > 0.4 ? Math.abs(Math.sin(now / (isBeaten ? 90 : 170))) * (isBeaten ? 7 : 3) : 0;
  const sway = foe.act === "reel" ? Math.sin(now / 45) * 3 : 0;
  g.save();
  g.imageSmoothingEnabled = false;
  const sprite = bossSprite(id, now - foe.hitAt < 70);
  g.drawImage(
    sprite,
    0,
    0,
    BOSS_SIZE,
    BOSS_SIZE * up,
    px - size / 2 + sway,
    // In at the gate, a step and a half further up.
    py - size * up - hop - home * TILE * 1.3,
    size,
    size * up,
  );
  g.restore();
}

function drawRobot(g: CanvasRenderingContext2D, foe: Foe, px: number, py: number, now: number): void {
  if (foe.act === "fall" || foe.act === "home") return;
  g.fillStyle = C.shadow;
  g.fillRect(px - 4, py - 1, 8, 2);
  const frame = minionFrame(Math.floor(now / 220 + foe.id) % 2);
  g.drawImage(frame, px - MINION_W / 2, py - MINION_H - (foe.speed > 0.6 ? Math.floor(now / 110) % 2 : 0));
}

/** The gun, turned the way they aim: the one thing on them that isn't one of four ways. */
function drawGun(g: CanvasRenderingContext2D, ghost: Ghost, x: number, y: number): void {
  g.save();
  g.translate(x, y);
  // Yaw 0 looks down the map, which on the canvas is a quarter turn on from its x.
  g.rotate(Math.PI / 2 - ghost.yaw);
  g.fillStyle = C.ink;
  g.fillRect(2, -1, LONG[ghost.gun], 2);
  g.restore();
}
