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

export function drawCars(f: Frame): void {
  if (world.room !== "town") return;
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
