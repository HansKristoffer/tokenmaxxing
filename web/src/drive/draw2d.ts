/**
 * The cars on the 2D tier: each one's sprite turned the way it points (`art/cars2d.ts`), with who is in it written
 * over it.
 */
import { PAINTS } from "@tokenmaxxing/core/cars.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { carLamps, carSprite } from "../art/cars2d.ts";
import { C } from "../art/palette.ts";
import { type Frame, inView } from "../game/frame.ts";
import { pill } from "../game/labels.ts";
import { world } from "../game/world.ts";
import { live, myCar, type ShownCar } from "./live.ts";
import { type RaceMark, raceMarks } from "./race.ts";

/** Where the camera looks when I'm in a car, as an avatar's place (the tile's top left); null otherwise. */
export function carFocus(): { x: number; y: number } | null {
  const car = world.room === "town" ? myCar() : null;
  return car ? { x: car.x - 0.5, y: car.y - 0.5 } : null;
}

const paintOf = (s: ShownCar): string => PAINTS[s.car.paint]?.colour ?? PAINTS[0].colour;

/** Where the headlamps of the lit cars are, in world pixels, for the light round them at night. */
export function carLights(): [number, number][] {
  return [...live.cars.values()]
    .filter((s) => s.lights)
    .flatMap((s) =>
      carLamps(s.model, s.a).head.map(([x, y]): [number, number] => [s.x * TILE + x, s.y * TILE + y]),
    );
}

/** A square of the chequers on the road, world pixels, and how far beyond the paint a post stands, tiles. */
const SQUARE = 4;
const KERB = 0.75;
const GATE = "#ffc83d";

/** A race's line across the road, or a gate one is to drive through. */
function drawMark(f: Frame, { gate, is, name, isUnderGantry, half }: RaceMark): void {
  const wide = Math.round((half - KERB) * TILE);
  const { g, items, labels, toScreen, dpr } = f;
  const [x, y] = [gate.x * TILE, gate.y * TILE];
  if (!inView(f, x - wide, y - wide, wide * 2, wide * 2, TILE * 2)) return;
  const isLine = is === "start" || is === "finish";
  items.push({
    // Paint: under whatever stands or drives on it.
    y: y - wide - TILE,
    draw: () => {
      g.save();
      g.translate(x, y);
      g.rotate(gate.a);
      if (isLine)
        for (let k = 0; k * SQUARE < wide * 2; k++)
          for (const side of [0, 1]) {
            g.fillStyle = (k + side) % 2 ? C.ink : C.white;
            g.fillRect((side - 1) * SQUARE, k * SQUARE - wide, SQUARE, SQUARE);
          }
      else {
        g.globalAlpha = is === "next" ? 0.65 + 0.35 * Math.sin(f.now / 160) : 0.4;
        g.fillStyle = is === "next" ? GATE : C.white;
        g.fillRect(-2, -wide, 4, wide * 2);
      }
      g.restore();
    },
  });
  if (is === "then" || isUnderGantry) return;
  // A post by either kerb, with a pennant on it.
  for (const side of [-1, 1]) {
    const px = Math.round(x - Math.sin(gate.a) * side * half * TILE);
    const py = Math.round(y + Math.cos(gate.a) * side * half * TILE);
    items.push({
      y: py,
      draw: () => {
        g.fillStyle = C.ink;
        g.fillRect(px, py - 22, 2, 22);
        g.fillStyle = isLine ? C.white : GATE;
        g.fillRect(px + 2, py - 22, 9, 6);
        if (isLine) {
          g.fillStyle = C.ink;
          for (const [dx, dy] of [
            [0, 0],
            [6, 0],
            [3, 3],
          ] as const)
            g.fillRect(px + 2 + dx, py - 22 + dy, 3, 3);
        }
      },
    });
  }
  if (!isLine) return;
  const [sx, sy] = toScreen(x, y - wide - 26);
  labels.push(() => pill(g, sx, sy, `🏁 ${name}`, dpr, C.white, C.ink));
}

export function drawCars(f: Frame): void {
  if (world.room !== "town") return;
  for (const mark of raceMarks()) drawMark(f, mark);
  const { g, items, labels, toScreen, dpr } = f;
  for (const s of live.cars.values()) {
    const x = s.x * TILE;
    const y = s.y * TILE;
    const reach = s.model.length * TILE;
    const wide = s.model.width * TILE;
    if (!inView(f, x - reach / 2, y - reach / 2, reach, reach, TILE)) continue;
    const firm = s.car.kind === "company" ? world.companies.get(s.car.owner)?.brand?.roof : undefined;
    items.push({
      y,
      draw: () => {
        g.save();
        g.translate(x, y);
        g.rotate(s.a);
        g.fillStyle = C.shadow;
        g.fillRect(-reach / 2 + 1, -wide / 2 + 3, reach, wide);
        g.restore();
        const look = { town: s.car.kind === "town", firm, brake: s.brake };
        const c = carSprite(s.model, paintOf(s), s.a, look);
        g.drawImage(c.canvas, Math.round(x - c.x), Math.round(y - c.y));
      },
    });
    const people = s.car.seats.flatMap((id) => {
      const a = id === null ? undefined : world.avatars.get(id);
      return a ? [a] : [];
    });
    if (!people.length) continue;
    const names = people.filter((a) => a.info.id !== world.selfId).map((a) => a.info.name);
    const speaker = people.find((a) => a.bubble && f.now < a.bubble.until);
    const [sx, sy] = toScreen(x, y - (s.model.height + s.model.width / 2) * TILE);
    labels.push(() => {
      if (names.length) pill(g, sx, sy, names.join(" · "), dpr, "rgba(43, 36, 51, 0.7)", C.white);
      const said = speaker?.bubble?.text;
      if (said) pill(g, sx, sy - 16 * dpr, said.slice(0, 80), dpr, C.white, C.ink);
    });
  }
}
