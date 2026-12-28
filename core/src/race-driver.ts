/**
 * Somebody who can drive a race course: aims a little ahead along its line, and brakes for the corners. No match for a
 * person, so what gets round is good to drive: a course nobody has seen is tried with it (`tryOut`) before it is offered,
 * and the tests drive every other.
 */
import type { CarModel } from "./cars.ts";
import { type CarBody, type CarInput, type DriveGround, stepCar } from "./drive.ts";
import { advance, type Course, gatesIn, limitOf, slotOf } from "./races.ts";

/** What a right-angled corner is taken at, tiles a second; a hairpin; and how hard they brake for one. */
const CORNER = 6;
const HAIRPIN = 2.6;
const BRAKES = 14;
/** Between houses they take a corner at this share of that, and look less far ahead. */
const CAREFUL = 0.62;
/** After so many calls of getting nowhere they are stuck. */
const STUCK = 45;
const FRAME_MS = 1000 / 60;

export class RaceDriver {
  /** Tiles along the line so far; behind the start it is less than nothing. */
  private at = -20;
  private readonly bends: number[] = [0];
  /** How fast each bend is taken. */
  private readonly speeds: number[] = [];
  private still = 0;

  constructor(private readonly course: Course) {
    const { line } = course;
    for (let i = 1; i < line.length; i++)
      this.bends.push(
        this.bends[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]),
      );
    for (let i = 1; i < line.length - 1; i++) this.speeds.push(this.speedAt(i));
  }

  /** Wedged: time for R, which puts one on clear ground (`clearSpot`). */
  get isStuck(): boolean {
    return this.still > STUCK;
  }

  /** How fast the bend at corner `i` is taken: a slight one is none. */
  private speedAt(i: number): number {
    const { line } = this.course;
    const [[ax, ay], [bx, by], [cx, cy]] = [line[i - 1]!, line[i]!, line[i + 1]!];
    const turn = Math.atan2(cy - by, cx - bx) - Math.atan2(by - ay, bx - ax);
    const sharp = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / (Math.PI / 2);
    const most =
      sharp <= 1 ? CORNER / Math.max(0.05, sharp) ** 0.8 : CORNER - (CORNER - HAIRPIN) * (sharp - 1);
    return most * (this.course.gatesAt ? CAREFUL : 1);
  }

  /** `d` tiles along as tiles along the line once: round again on a circuit, and back round its end to the grid. */
  private once(d: number): number {
    const once = this.bends.at(-1)!;
    const { laps, grid } = this.course;
    return laps === null || (d < 0 && !grid) ? d : ((d % once) + once) % once;
  }

  /** The point `d` tiles along: straight on past the ends of a run. */
  private point(d: number): [number, number] {
    const { line } = this.course;
    d = this.once(d);
    let i = 1;
    while (i < line.length - 1 && this.bends[i]! < d) i++;
    const [[ax, ay], [bx, by]] = [line[i - 1]!, line[i]!];
    const k = (d - this.bends[i - 1]!) / (this.bends[i]! - this.bends[i - 1]!);
    return [ax + (bx - ax) * k, ay + (by - ay) * k];
  }

  /** As fast as they dare be here, for the bends to come. */
  private daring(): number {
    const d = this.once(this.at);
    return Math.min(
      ...this.speeds.map((v, i) => {
        const far = this.bends[i + 1]! - d;
        return far < 0 ? Number.POSITIVE_INFINITY : Math.sqrt(v ** 2 + 2 * BRAKES * Math.max(0, far - 2));
      }),
    );
  }

  steer(body: CarBody): CarInput {
    // On along the line for as long as that is nearer.
    const off = (d: number) => {
      const [x, y] = this.point(d);
      return Math.hypot(x - body.x, y - body.y);
    };
    while (off(this.at + 0.25) <= off(this.at)) this.at += 0.25;
    const speed = Math.hypot(body.vx, body.vy);
    this.still = this.at > 0 && speed < 0.6 ? this.still + 1 : 0;
    const [x, y] = this.point(this.at + (2.2 + speed * 0.28) * (this.course.gatesAt ? 0.7 : 1));
    const turn = Math.atan2(y - body.y, x - body.x) - body.a;
    return {
      gas: speed > this.daring() ? -0.7 : 1,
      steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(turn), Math.cos(turn)) * 2.6)),
      handbrake: false,
    };
  }
}

/** Drives `course` from its grid in `model`, as it goes there. Ms to the flag, or null if they never got to it. */
export function tryOut(course: Course, model: CarModel, ground: DriveGround, slot = 0): number | null {
  const body: CarBody = { ...slotOf(course, slot), vx: 0, vy: 0, steer: 0 };
  const driver = new RaceDriver(course);
  const [gates, most] = [gatesIn(course), limitOf(course)];
  let passed = 0;
  for (let ms = 0; ms < most && !driver.isStuck; ms += FRAME_MS) {
    const from = { x: body.x, y: body.y };
    stepCar(body, driver.steer(body), FRAME_MS / 1000, model, ground);
    passed = advance(course, passed, from, body).passed;
    if (passed >= gates) return ms;
  }
  return null;
}
