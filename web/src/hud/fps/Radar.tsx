/** The town from above, turning with you: your side always, the others only for a moment after they fire. */
import { circleAt } from "@tokenmaxxing/core/fps/royale.ts";
import { useEffect, useRef } from "react";
import { live } from "../../fps/live.ts";
import { fpsState, isBreakout, isRoyale } from "../../fps/session.ts";
import { fps } from "../../fps/store.ts";
import { world } from "../../game/world.ts";
import { mapPicture } from "../Minimap.tsx";
import { TEAM_COLOR } from "./teams.ts";

const SIZE = 168;
/** Tiles from the middle to the rim. */
const REACH = 22;
const HEARD_MS = 1800;
/** Often enough for the eye: it is a small thing in a corner. */
const EVERY_MS = 33;

export function Radar() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = SIZE * dpr;
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < EVERY_MS || world.room !== "town") return;
      last = now;
      const { map } = world;
      const px = SIZE / 2 / REACH;
      const { picture, scale } = mapPicture(map);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, SIZE, SIZE);
      g.save();
      g.beginPath();
      g.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = "#2a4a5e";
      g.fillRect(0, 0, SIZE, SIZE);
      g.translate(SIZE / 2, SIZE / 2);
      // Ahead is up: yaw 0 looks down the map.
      g.rotate(live.yaw + Math.PI);
      g.scale(px, px);
      g.translate(-live.eye.x, -live.eye.z);
      g.imageSmoothingEnabled = false;
      g.globalAlpha = 0.85;
      g.drawImage(picture, map.x0, map.y0, picture.width / scale, picture.height / scale);
      g.globalAlpha = 1;
      const { heard, hatch } = fpsState();
      const { royale, skew } = fps.get();
      if (royale?.ring && royale.phase !== "soon") {
        const c = circleAt(royale.ring, Date.now() + skew);
        // Everything outside is dimmed; the next one is a thin white line.
        g.fillStyle = "rgba(110, 60, 255, 0.42)";
        g.beginPath();
        g.rect(live.eye.x - REACH * 2, live.eye.z - REACH * 2, REACH * 4, REACH * 4);
        g.arc(c.x, c.z, Math.max(0.01, c.r), 0, Math.PI * 2, true);
        g.fill("evenodd");
        for (const [ring, color] of [
          [c, "#b79cff"],
          [royale.ring.to, "#ffffff"],
        ] as const) {
          g.strokeStyle = color;
          g.lineWidth = 0.45;
          g.beginPath();
          g.arc(ring.x, ring.z, Math.max(0.2, ring.r), 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = "#7dffb0";
        for (const k of royale.kits) g.fillRect(k.x - 0.6, k.z - 0.6, 1.2, 1.2);
      }
      if (hatch) {
        // Where the guns are: at the rim when it is further off than that.
        const [dx, dz] = [hatch.x - live.eye.x, hatch.z - live.eye.z];
        const k = Math.min(1, (REACH - 1.6) / Math.max(0.01, Math.hypot(dx, dz)));
        g.save();
        g.translate(live.eye.x + dx * k, live.eye.z + dz * k);
        g.rotate(-live.yaw - Math.PI);
        g.fillStyle = "#14181f";
        g.fillRect(-1.6, -1.6, 3.2, 3.2);
        g.fillStyle = "#f0a93c";
        g.fillRect(-1.25, -1.25, 2.5, 2.5);
        // A little gun, whichever way the map is turned.
        g.fillStyle = "#14181f";
        g.fillRect(-0.9, -0.5, 1.8, 0.6);
        g.fillRect(0.15, 0, 0.5, 0.8);
        g.restore();
      }
      for (const ghost of live.ghosts.values()) {
        if (ghost.id === live.through) continue;
        const team = live.teams.get(ghost.id);
        if (!team) continue;
        const since = now - (heard.get(ghost.id) ?? Number.NEGATIVE_INFINITY);
        const isSeen = live.mode === "watch" || isBreakout() || (!isRoyale() && team === live.myTeam);
        if (!isSeen && since > HEARD_MS) continue;
        // Past the rim it is held at the edge.
        const [dx, dz] = [ghost.x - live.eye.x, ghost.z - live.eye.z];
        const k = Math.min(1, (REACH - 1.4) / Math.max(0.01, Math.hypot(dx, dz)));
        g.save();
        g.translate(live.eye.x + dx * k, live.eye.z + dz * k);
        g.rotate(-ghost.yaw);
        g.globalAlpha = isSeen ? 1 : 1 - since / HEARD_MS;
        g.fillStyle = isRoyale() ? "#ff5a4a" : TEAM_COLOR[team];
        g.strokeStyle = "#14181f";
        g.lineWidth = 0.35;
        g.beginPath();
        g.moveTo(0, 1.35);
        g.lineTo(0.95, -0.9);
        g.lineTo(0, -0.35);
        g.lineTo(-0.95, -0.9);
        g.closePath();
        g.stroke();
        g.fill();
        g.restore();
      }
      for (const f of live.foes.values()) {
        if (f.act === "fall") continue;
        const isBoss = f.kind === "boss";
        const [dx, dz] = [f.x - live.eye.x, f.z - live.eye.z];
        const far = Math.hypot(dx, dz);
        // A robot past the rim is nobody's worry; the boss always is.
        if (!isBoss && far > REACH) continue;
        const k = Math.min(1, (REACH - 2) / Math.max(0.01, far));
        const r = isBoss ? 1.9 + 0.25 * Math.sin(now / 160) : 0.62;
        g.fillStyle = "#ff3d2e";
        g.strokeStyle = "#14181f";
        g.lineWidth = isBoss ? 0.5 : 0.3;
        g.beginPath();
        g.arc(live.eye.x + dx * k, live.eye.z + dz * k, r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        if (!isBoss) continue;
        g.fillStyle = "#fff2dc";
        g.beginPath();
        g.arc(live.eye.x + dx * k, live.eye.z + dz * k, 0.75, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      // You, always in the middle, always looking up.
      g.fillStyle = "#ffffff";
      g.strokeStyle = "#14181f";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(SIZE / 2, SIZE / 2 - 6);
      g.lineTo(SIZE / 2 + 4.5, SIZE / 2 + 5);
      g.lineTo(SIZE / 2, SIZE / 2 + 2);
      g.lineTo(SIZE / 2 - 4.5, SIZE / 2 + 5);
      g.closePath();
      g.stroke();
      g.fill();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="fps-radar" style={{ width: SIZE, height: SIZE }} />;
}
