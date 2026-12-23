import { describe, expect, test } from "bun:test";
import { type Hold, type HoldEvent, holdNext, lineOf, NOBODY } from "../src/game/mouse.ts";

/** Plays `events` from nobody holding; returns the end and what was asked of the browser along the way. */
function play(...events: HoldEvent[]) {
  let hold: Hold = NOBODY;
  const asked: (string | null)[] = [];
  for (const e of events) {
    const [next, ask] = holdNext(hold, e);
    hold = next;
    asked.push(ask);
  }
  return { hold, asked: asked.filter((a) => a !== null) };
}

const allowed = { is: "allowed", allowed: true } as const;
const blocked = { is: "allowed", allowed: false } as const;
const gesture = { is: "gesture" } as const;
const caught = { is: "lock", caught: true } as const;
const lost = { is: "lock", caught: false } as const;

describe("who holds the mouse", () => {
  test("never without the player doing something", () => {
    const { hold, asked } = play(allowed);
    expect(asked).toEqual([]);
    expect(lineOf(hold)).toBe("click");
    expect(play(blocked, gesture).asked).toEqual([]);
  });

  test("a click catches it", () => {
    const { hold, asked } = play(allowed, gesture, caught);
    expect(asked).toEqual(["catch"]);
    expect(lineOf(hold)).toBeNull();
  });

  test("something opening lets go of it, and closing takes it back", () => {
    expect(play(allowed, gesture, caught, blocked, lost, allowed).asked).toEqual(["catch", "drop", "catch"]);
  });

  test("let go by the player (Escape, another window), it stays free until a click", () => {
    const { hold, asked } = play(allowed, gesture, caught, lost, blocked, allowed);
    expect(asked).toEqual(["catch"]);
    expect(lineOf(hold)).toBe("click");
  });

  test("an answer that comes once something is open is given back", () => {
    expect(play(allowed, gesture, blocked, caught).asked).toEqual(["catch", "drop"]);
  });

  test("a window that refuses is said to", () => {
    expect(lineOf(play(allowed, gesture, { is: "refused" }).hold)).toBe("hold");
  });
});
