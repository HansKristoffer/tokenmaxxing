/**
 * Drawing a race course on the map of the town: click from corner to corner or drag along the streets, and the way a car
 * can really go is there as one does. What no car gets to is in the dark. Beside it, somebody has already been round.
 */
import { carModel } from "@tokenmaxxing/core/cars.ts";
import { type Drawing, drawnRoute, surprise } from "@tokenmaxxing/core/race-draw.ts";
import { tryOut } from "@tokenmaxxing/core/race-driver.ts";
import {
  type Course,
  courseOf,
  DRAWN,
  gatesOf,
  LOANER,
  raceTime,
  type Spot,
  tuned,
} from "@tokenmaxxing/core/races.ts";
import { mapOf } from "@tokenmaxxing/core/world.ts";
import { type CSSProperties, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { townGround } from "../../drive/ground.ts";
import { myCar } from "../../drive/live.ts";
import { self, world } from "../../game/world.ts";
import { Flag, lineOf, PICTURE, ROADS_VIEW } from "./CourseMap.tsx";
import { NOTHING, waysNow, withStroke } from "./drawing.ts";
import { factsOf } from "./races.ts";
import { roofsNow } from "./roofs.ts";
import { townPicture } from "./townmap.ts";

/** The course of a drawing as the town stands, or what is wrong with it; null while there is nothing to say. */
export function courseFrom(drawing: Drawing): { course: Course } | { refused: string } | null {
  if (drawing.points.length < 4) return null;
  const route = drawnRoute(waysNow(), drawing, DRAWN.name);
  return "refused" in route ? route : { course: courseOf(DRAWN.id, route)! };
}

/** Pointer moves nearer than this to the last are not kept, tiles. */
const FINE = 0.6;
/** After the last change, the test driver sets off. */
const SETS_OFF_MS = 250;

export function DrawCourse({
  drawing,
  course,
  refused,
  onDraw,
}: {
  drawing: Drawing;
  course: Course | null;
  refused: string | null;
  onDraw: (d: Drawing) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const map = mapOf("town");
  const roofs = roofsNow(map);
  const ways = waysNow();
  const [stroke, setStroke] = useState<Spot[]>([]);
  /** What was there before each change, for taking it back. */
  const [before, setBefore] = useState<Drawing[]>([]);
  const [says, setSays] = useState<string | null>(null);
  const [x, y, w, h] = [map.x0, map.y0, map.width, ROADS_VIEW[3] - map.y0];
  const k = Math.max(0.8, w / 110);

  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!canvas.current || !g) return;
    canvas.current.width = w * PICTURE;
    canvas.current.height = h * PICTURE;
    g.drawImage(townPicture(map, roofs, PICTURE), 0, 0);
    const { x0, y0, cols, rows, isShut } = ways.shut();
    const dark = document.createElement("canvas");
    dark.width = cols;
    dark.height = rows;
    const d = dark.getContext("2d");
    if (!d) return;
    d.fillStyle = "rgba(22, 18, 31, 0.62)";
    for (const [i, is] of isShut.entries()) if (is) d.fillRect(i % cols, Math.floor(i / cols), 1, 1);
    g.imageSmoothingEnabled = true;
    g.drawImage(dark, (x0 - x) * PICTURE, (y0 - y) * PICTURE, (cols / 2) * PICTURE, (rows / 2) * PICTURE);
  }, [map, roofs, ways, x, y, w, h]);

  const change = (next: Drawing) => {
    setBefore([...before, drawing]);
    setSays(null);
    onDraw(next);
  };
  const spotOf = (e: PointerEvent): Spot => {
    const box = svg.current!.getBoundingClientRect();
    return [x + ((e.clientX - box.left) / box.width) * w, y + ((e.clientY - box.top) / box.height) * h];
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStroke([spotOf(e)]);
  };
  const move = (e: PointerEvent) => {
    const last = stroke.at(-1);
    if (!last) return;
    const at = spotOf(e);
    if (Math.hypot(at[0] - last[0], at[1] - last[1]) > FINE) setStroke([...stroke, at]);
  };
  const up = () => {
    if (stroke.length === 0) return;
    setStroke([]);
    const points = withStroke(drawing.points, stroke, ways);
    if (points === drawing.points) setSays("No car gets there. Stay out of the dark.");
    else change({ ...drawing, points });
  };
  const surpriseMe = () => {
    const me = myCar() ?? (world.room === "town" ? self() : null);
    const got = surprise(ways, { ...townGround(), others: [] }, Math.random, me ? [me.x, me.y] : [10, 5]);
    if (got) change(got);
    else setSays("Nothing good came to mind. Once more?");
  };
  const undo = () => {
    const was = before.at(-1);
    if (!was) return;
    setBefore(before.slice(0, -1));
    setSays(null);
    onDraw(was);
  };

  const points = Array.from({ length: drawing.points.length / 2 }, (_, i) => ({
    x: drawing.points[i * 2]! / 2,
    y: drawing.points[i * 2 + 1]! / 2,
  }));
  const isEmpty = points.length === 0;
  const all = course ? gatesOf(course) : [];
  return (
    <>
      <div className="course-map drawing" style={{ "--aspect": w / h, "--k": k } as CSSProperties}>
        <canvas ref={canvas} />
        <svg
          ref={svg}
          viewBox={`${x} ${y} ${w} ${h}`}
          role="img"
          aria-label={course ? `Your course, ${factsOf(course)}` : "The town, to draw a course on"}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => setStroke([])}
        >
          {course && (
            <>
              <polyline className="under" points={lineOf(course)} />
              <polyline points={lineOf(course)} />
              {all.map(
                (g, i) =>
                  i % 3 === 1 && (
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
            </>
          )}
          {points.map((p, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: points are only added and taken off at the end
            <circle key={i} className="drawn-point" cx={p.x} cy={p.y} r={0.9 * k} />
          ))}
          {stroke.length > 1 && (
            <polyline className="stroke" points={stroke.map((s) => s.join()).join(" ")} />
          )}
        </svg>
        {isEmpty && stroke.length === 0 && (
          <p className="draw-hint">Click from corner to corner, or drag along the streets</p>
        )}
      </div>
      <div className="draw-foot">
        <p role="status">
          {says ?? refused ?? (course ? <Measure course={course} /> : "Where you begin is where it starts.")}
        </p>
        <button type="button" onClick={surpriseMe}>
          🎲 Surprise me
        </button>
        <button type="button" disabled={before.length === 0} onClick={undo}>
          Undo
        </button>
        <button type="button" disabled={isEmpty} onClick={() => change({ ...NOTHING, laps: drawing.laps })}>
          Clear
        </button>
      </div>
    </>
  );
}

/** What it is like, and how long it takes: somebody drives it as soon as one leaves it alone. */
function Measure({ course }: { course: Course }) {
  const [took, setTook] = useState<{ of: Course; ms: number | null } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const car = tuned(carModel(LOANER)!, "level", course);
      setTook({ of: course, ms: tryOut(course, car, { ...townGround(), others: [] }) });
    }, SETS_OFF_MS);
    return () => clearTimeout(timer);
  }, [course]);
  const facts = useMemo(() => factsOf(course), [course]);
  return (
    <>
      <b>{facts}</b>
      <br />
      {took?.of !== course
        ? "The test driver is on the way round…"
        : took.ms === null
          ? "The test driver got stuck. There is a tight spot on it: R puts you back on the road."
          : `The test driver takes ${raceTime(took.ms)}.`}
    </>
  );
}
