/**
 * The shooter's fighters as they pass through the flat town: the same little people, with a bib, a gun and a streak
 * where they shoot. The arena says where they are (`fps/live.ts`), not the world.
 */
import type { GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { circleAt } from "@tokenmaxxing/core/fps/royale.ts";
import type { FighterInfo } from "@tokenmaxxing/core/fps/wire.ts";
import { type Facing, TILE } from "@tokenmaxxing/core/world.ts";
import { characterFrame } from "../art/characters.ts";
import { C } from "../art/palette.ts";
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
