/** A race course over the town's own map, and who is where on it while it is raced (`Races.tsx`). */
import { type Course, gatesOf, type Race } from "@tokenmaxxing/core/races.ts";
import { mapOf } from "@tokenmaxxing/core/world.ts";
import { type CSSProperties, useEffect, useRef } from "react";
import { live } from "../../drive/live.ts";
import { world } from "../../game/world.ts";
import { useTicker } from "../ui.tsx";
import { factsOf } from "./races.ts";
import { roofsNow } from "./roofs.ts";
import { townPicture } from "./townmap.ts";

/** The part of the island the roads are on, tiles: from its north-west corner to its south-east one. */
export const ROADS_VIEW = [-28, -27, 82, 44] as const;
/** Tiles round a course that goes out beyond them. */
const HEM = 5;
/** Pixels to a tile of the picture under the course: the round map's own, so it is there already. */
export const PICTURE = 10;
export const lineOf = (course: Course): string => course.line.map((p) => p.join()).join(" ");

/** What of the town a course is shown on: the island's roads, and as far beyond them as it goes. `x y w h`, tiles. */
function viewOf(course: Course): readonly [number, number, number, number] {
  const xs = course.line.map((p) => p[0]);
  const x0 = Math.min(ROADS_VIEW[0], ...xs.map((x) => x - HEM));
  const x1 = Math.max(ROADS_VIEW[2], ...xs.map((x) => x + HEM));
  const y0 = Math.min(ROADS_VIEW[1], ...course.line.map((p) => p[1] - HEM));
  return [x0, y0, x1 - x0, ROADS_VIEW[3] - y0];
}

/** That view for a picture, and by how much what is drawn on it has to be bigger to look as it does on the roads alone. */
export function sheetOf(course: Course): { viewBox: string; k: number; style: CSSProperties } {
  const [x, y, w, h] = viewOf(course);
  const k = w / (ROADS_VIEW[2] - ROADS_VIEW[0]);
  return { viewBox: [x, y, w, h].join(" "), k, style: { "--aspect": w / h, "--k": k } as CSSProperties };
}

/** The course over the town's own map, and who is where on it. */
export function CourseMap({ course, race }: { course: Course; race: Race | undefined }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const map = mapOf("town");
  const roofs = roofsNow(map);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const [x, y, w, h] = viewOf(course);
    canvas.width = w * PICTURE;
    canvas.height = h * PICTURE;
    g.drawImage(townPicture(map, roofs, PICTURE), (map.x0 - x) * PICTURE, (map.y0 - y) * PICTURE);
  }, [map, roofs, course]);
  const { viewBox, k, style } = sheetOf(course);
  const isOn = race?.phase === "racing" || race?.phase === "grid";
  useTicker(100, isOn);
  const all = gatesOf(course);
  const cars = isOn ? [...live.cars.values()] : [];
  return (
    <div className="course-map" style={style}>
      <canvas ref={ref} />
      <svg viewBox={viewBox} role="img" aria-label={`${course.name}, ${factsOf(course)}`}>
        <polyline className="under" points={lineOf(course)} />
        <polyline points={lineOf(course)} />
        {/* Which way round: an arrow at every other gate. */}
        {all.map(
          (g, i) =>
            i % 2 === 1 && (
              <path
                // biome-ignore lint/suspicious/noArrayIndexKey: a course's gates are fixed
                key={i}
                className="arrow"
                d="M-0.9 -1.2L0.9 0L-0.9 1.2"
                transform={`translate(${g.x} ${g.y}) rotate(${(g.a * 180) / Math.PI}) scale(${k})`}
              />
            ),
        )}
        <Flag at={all[0]!} k={k} />
        {course.laps === null && <Flag at={all.at(-1)!} k={k} isFinish />}
        {race?.racers.map((r) => {
          const car = cars.find((c) => c.car.seats[0] === r.id);
          return (
            car && (
              <circle
                key={r.id}
                className={r.id === world.selfId ? "racer me" : "racer"}
                cx={car.x}
                cy={car.y}
                r={1.7 * k}
              >
                <title>{r.name}</title>
              </circle>
            )
          );
        })}
      </svg>
    </div>
  );
}

/** The line one starts or finishes at, across the road. */
export function Flag({
  at,
  k,
  isFinish,
}: {
  at: { x: number; y: number; a: number };
  k: number;
  isFinish?: boolean;
}) {
  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${(at.a * 180) / Math.PI}) scale(${k})`}>
      <rect className="flag-back" x={-1.1} y={-3} width={2.2} height={6} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} className="flag-dark" x={(i % 2) - 1} y={i - 3} width={1} height={1} />
      ))}
      {isFinish && <title>The finish</title>}
    </g>
  );
}
