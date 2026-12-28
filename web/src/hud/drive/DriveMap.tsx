/**
 * The round map while you drive, or walk behind yourself on a calm HUD: the town from above, turning so that ahead is
 * up, and the street's plate hung from it. The places one goes to stay on its rim when they are further off.
 */
import { onTwoWheels, PAINTS } from "@tokenmaxxing/core/cars.ts";
import { courseIn } from "@tokenmaxxing/core/races.ts";
import { DIRS } from "@tokenmaxxing/core/world.ts";
import { useEffect, useRef } from "react";
import { live, myCar } from "../../drive/live.ts";
import { myRace, raceMarks } from "../../drive/race.ts";
import { metresOf } from "../../drive/route.ts";
import { useDrive } from "../../drive/store.ts";
import { viewHooks } from "../../game/camera.ts";
import { drawPos, self, world } from "../../game/world.ts";
import { hud } from "../../store.ts";
import { useTicker } from "../ui.tsx";
import { PLACES, whereabouts } from "./places.ts";
import { roofsNow } from "./roofs.ts";
import { StreetSign } from "./StreetSign.tsx";
import { INK, paintCar, paintPerson, paintWay, townPicture } from "./townmap.ts";
import { followWay, guideNow, useWay } from "./way.ts";

/** Often enough for the eye: it is a small thing in a corner. */
const EVERY_MS = 33;
const GUIDE_MS = 250;
/** Pixels to a tile of the picture under it: sharp at twice the size it is shown at. */
const PICTURE = 10;
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

export function DriveMap({
  size,
  reach,
}: {
  size: number;
  /** Tiles from the middle to the rim. */ reach: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const north = useRef<HTMLSpanElement>(null);
  const street = useDrive((s) => s.street);
  const way = useWay();
  // On the grass one is on no street: the last plate stays up, as in life. One that started there says so.
  const last = useRef<string | null>(null);
  if (street) last.current = street;
  const isWalking = useDrive((s) => s.mode === "none");
  // On foot nobody tells of the street: look now and then.
  useTicker(1000, isWalking);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = size * dpr;
    let raf = 0;
    let drawnAt = 0;
    let guidedAt = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const me = whereIAm(now);
      if (now - drawnAt < EVERY_MS || !me || world.room !== "town") return;
      drawnAt = now;
      if (myCar() && now - guidedAt > GUIDE_MS) {
        guidedAt = now;
        followWay();
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintRound(g, size, reach, me, now);
      const up = -me.a - Math.PI / 2;
      const rim = size / 2 - 1;
      if (north.current)
        north.current.style.transform = `translate(${Math.sin(up) * rim}px, ${-Math.cos(up) * rim}px)`;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size, reach]);

  return (
    <div className="drive-map" style={{ width: size }}>
      {way && (
        <p className="drive-way">
          <span aria-hidden="true">{way.to.icon}</span> {way.to.name} <b>{metresOf(way.rest.length)} m</b>
        </p>
      )}
      <button
        type="button"
        className="drive-round"
        style={{ height: size }}
        aria-label="Map of the town (M)"
        title="Map (M)"
        tabIndex={-1}
        onClick={() => hud.set({ panel: { kind: "map" } })}
      >
        <canvas ref={ref} style={{ width: size, height: size }} />
        <span ref={north} className="drive-north" aria-hidden="true">
          N
        </span>
      </button>
      <StreetSign name={(isWalking ? null : last.current) ?? hereAbouts()} />
    </div>
  );
}

/** The middle of the map and which way is up: my car, else me and the way I look. */
function whereIAm(now: number): { x: number; y: number; a: number } | null {
  const car = myCar();
  if (car) return car;
  const me = self();
  if (!me) return null;
  const { x, y } = drawPos(me, now);
  const [dx, dy] = DIRS[me.facing];
  return { x: x + 0.5, y: y + 0.5, a: viewHooks.freeYaw?.() ?? Math.atan2(dy, dx) };
}

const hereAbouts = (): string => {
  const me = whereIAm(performance.now());
  return me ? whereabouts(me.x, me.y) : "the grass";
};

function paintRound(
  g: CanvasRenderingContext2D,
  size: number,
  reach: number,
  me: { x: number; y: number; a: number },
  now: number,
): void {
  const { map } = world;
  const mid = size / 2;
  const px = mid / reach;
  const turn = -me.a - Math.PI / 2;
  const isNear = (at: { x: number; y: number }) => Math.hypot(at.x - me.x, at.y - me.y) < reach + 2;
  g.clearRect(0, 0, size, size);
  g.save();
  g.beginPath();
  g.arc(mid, mid, mid - 1, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = "#79b4d1";
  g.fillRect(0, 0, size, size);
  g.translate(mid, mid);
  g.rotate(turn);
  g.scale(px, px);
  g.translate(-me.x, -me.y);
  g.imageSmoothingQuality = "high";
  g.drawImage(townPicture(map, roofsNow(map), PICTURE), map.x0, map.y0, map.width, map.height);
  // In a race the map is the race's: its course, and the gate one goes for.
  const race = myRace();
  const way = race ? null : guideNow();
  if (race) paintWay(g, courseIn(race).line, 0.9);
  if (way) paintWay(g, [[me.x, me.y], ...way.rest.points.slice(1)], 1.25);
  const mates = world.avatars.get(world.selfId)?.info.companyId ?? null;
  for (const a of world.avatars.values()) {
    if (a.info.id === world.selfId || a.state === "drive") continue;
    const at = drawPos(a, now);
    if (isNear(at)) paintPerson(g, at.x + 0.5, at.y + 0.5, mates !== null && a.info.companyId === mates);
  }
  for (const c of live.cars.values())
    if (!c.mine && isNear(c))
      paintCar(g, c.x, c.y, c.a, (PAINTS[c.car.paint] ?? PAINTS[0]).colour, 1, onTwoWheels(c.model));
  g.restore();
  const places = size < 130 ? PLACES.slice(0, 3) : PLACES;
  const next = race && raceMarks().find((m) => m.is === "next")?.gate;
  const shownPlaces = race ? (next ? [{ icon: "🏁", x: next.x, y: next.y }] : []) : places;

  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const p of shownPlaces) {
    const [dx, dy] = [(p.x - me.x) * px, (p.y - me.y) * px];
    const x = dx * Math.cos(turn) - dy * Math.sin(turn);
    const y = dx * Math.sin(turn) + dy * Math.cos(turn);
    const far = Math.hypot(x, y);
    const rim = mid - 15;
    const k = Math.min(1, rim / Math.max(1, far));
    const r = far > rim ? 9 : 11;
    g.fillStyle = "#fbf7ef";
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(mid + x * k, mid + y * k, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.font = `${far > rim ? 10 : 13}px ${EMOJI}`;
    g.fillStyle = "#fff";
    g.fillText(p.icon, mid + x * k, mid + y * k + 1);
  }
  // You: always in the middle, always looking up.
  g.fillStyle = "#fff";
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(mid, mid - 10);
  g.lineTo(mid + 7.5, mid + 8);
  g.lineTo(mid, mid + 3.5);
  g.lineTo(mid - 7.5, mid + 8);
  g.closePath();
  g.stroke();
  g.fill();
}
