/**
 * The cars on the 2D tier: each one's sprite turned the way it points (`art/cars2d.ts`), with who is in it written
 * over it. On two wheels they are in the open: there they sit on it, as themselves.
 */
import { onTwoWheels, PAINTS } from "@tokenmaxxing/core/cars.ts";
import { type Facing, TILE } from "@tokenmaxxing/core/world.ts";
import { bikeSeat, bikeSprite } from "../art/bikes2d.ts";
import type { CarLook } from "../art/car-inks.ts";
import { carLamps, carSprite } from "../art/cars2d.ts";
import { characterFrame, type Pose } from "../art/characters.ts";
import { C } from "../art/palette.ts";
import { type Frame, inView } from "../game/frame.ts";
import { pill } from "../game/labels.ts";
import { drawAura } from "../game/legendary.ts";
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

// MARK: on two wheels

/** The row of a character's sprite that is on the saddle, and the middle of it across. */
const HIPS = 13;
const MIDDLE = 8;
/** Tiles to half a turn of the pedals. */
const PUSH = 0.55;

/** Which way somebody riding it is seen: from the side for as long as it can be told. */
function facingOf(a: number): Facing {
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  if (Math.abs(cos) > 0.6) return cos > 0 ? "right" : "left";
  return sin > 0 ? "down" : "up";
}

const lookOf = (s: ShownCar, firm?: string): CarLook => ({
  town: s.car.kind === "town",
  firm,
  brake: s.brake,
  ...(onTwoWheels(s.model) && { lean: s.lean, dive: s.dive, ridden: s.ridden }),
});

/** Whoever is on it, sprite by sprite between the bike and the bars; `(x, y)` is its middle on the ground. */
function drawRidden(g: CanvasRenderingContext2D, s: ShownCar, x: number, y: number, now: number): void {
  const look = lookOf(s);
  const bike = bikeSprite(s.model, paintOf(s), s.a, look);
  // Whole pixels, and the riders by the same ones, or they would shiver on the saddle.
  const [left, top] = [Math.round(x - bike.x), Math.round(y - bike.y)];
  g.drawImage(bike.canvas, left, top);
  const facing = facingOf(s.a);
  const riders = s.car.seats.flatMap((id, seat) => {
    const a = id === null ? undefined : world.avatars.get(id);
    return a ? [{ a, seat }] : [];
  });
  if (!riders.length) return;
  // Whoever is nearer goes on last: the driver, but for on the way up the picture.
  if (facing !== "up") riders.reverse();
  for (const { a, seat } of riders) {
    const [sx, sy] = bikeSeat(s.model, s.a, look, seat);
    const [px, py] = [Math.round(left + bike.x + sx - MIDDLE), Math.round(top + bike.y + sy - HIPS)];
    drawAura(g, a, px, py, now);
    g.drawImage(characterFrame(a.info.look, facing, poseOf(s, seat)), px, py);
  }
  if (facing === "down") {
    const ahead = bikeSprite(s.model, paintOf(s), s.a, look, true);
    g.drawImage(ahead.canvas, left, top);
  }
}

/** How far over its middle the names go, world pixels: over the roof, or the head of whoever is highest up. */
function overOf(s: ShownCar): number {
  if (!onTwoWheels(s.model)) return (s.model.height + s.model.width / 2) * TILE;
  const heads = s.car.seats.flatMap((id, seat) =>
    id === null ? [] : [HIPS - bikeSeat(s.model, s.a, lookOf(s), seat)[1]],
  );
  return Math.max(...heads) + 1;
}

function poseOf(s: ShownCar, seat: number): Pose {
  if (s.model.build !== "bicycle" || seat > 0) return "sit";
  return Math.floor(s.rolled / PUSH) % 2 === 0 ? "walkA" : "walkB";
}

export function drawCars(f: Frame): void {
  if (world.room !== "town") return;
  for (const mark of raceMarks()) drawMark(f, mark);
  const { g, items, labels, toScreen, dpr } = f;
  for (const s of live.cars.values()) {
    const x = s.x * TILE;
    const y = s.y * TILE;
    const reach = s.model.length * TILE;
    const isBike = onTwoWheels(s.model);
    const wide = s.model.width * TILE;
    if (!inView(f, x - reach / 2, y - reach / 2, reach, reach, TILE)) continue;
    const firm = s.car.kind === "company" ? world.companies.get(s.car.owner)?.brand?.roof : undefined;
    items.push({
      y,
      draw: () => {
        if (isBike) {
          drawRidden(g, s, x, y, f.now);
          return;
        }
        g.save();
        g.translate(x, y);
        g.rotate(s.a);
        g.fillStyle = C.shadow;
        g.fillRect(-reach / 2 + 1, -wide / 2 + 3, reach, wide);
        g.restore();
        const c = carSprite(s.model, paintOf(s), s.a, lookOf(s, firm));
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
    const [sx, sy] = toScreen(x, y - overOf(s));
    labels.push(() => {
      if (names.length) pill(g, sx, sy, names.join(" · "), dpr, "rgba(43, 36, 51, 0.7)", C.white);
      const said = speaker?.bubble?.text;
      if (said) pill(g, sx, sy - 16 * dpr, said.slice(0, 80), dpr, C.white, C.ink);
    });
  }
}
