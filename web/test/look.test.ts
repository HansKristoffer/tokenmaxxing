import { describe, expect, test } from "bun:test";
import { type Hold, type HoldEvent, holdNext, isLoose, NOBODY } from "../src/game/mouse.ts";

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
  test("never without the player doing something; until then the free pointer turns the view", () => {
    const { hold, asked } = play(allowed);
    expect(asked).toEqual([]);
    expect(isLoose(hold)).toBe(true);
    expect(play(blocked, gesture).asked).toEqual([]);
    expect(isLoose(play(allowed, blocked).hold)).toBe(false);
  });

  test("a click or a step catches it", () => {
    const { hold, asked } = play(allowed, gesture, caught);
    expect(asked).toEqual(["catch"]);
    expect(hold.caught).toBe(true);
    expect(isLoose(hold)).toBe(false);
  });

  test("something opening lets go of it, and closing takes it back", () => {
    expect(play(allowed, gesture, caught, blocked, lost, allowed).asked).toEqual(["catch", "drop", "catch"]);
  });

  test("let go by the player it is a pointer and turns nothing, until they walk on", () => {
    const { hold, asked } = play(allowed, gesture, caught, lost, blocked, allowed);
    expect(asked).toEqual(["catch"]);
    expect(hold.freed).toBe(true);
    expect(isLoose(hold)).toBe(false);
    expect(play(allowed, gesture, caught, lost, gesture).asked).toEqual(["catch", "catch"]);
  });

  test("lost with the window it is wanted back with it", () => {
    const { hold, asked } = play(allowed, gesture, caught, { ...lost, left: true }, blocked, allowed);
    expect(asked).toEqual(["catch", "catch"]);
    expect(isLoose(hold)).toBe(true);
  });

  test("an answer that comes once something is open is given back", () => {
    expect(play(allowed, gesture, blocked, caught).asked).toEqual(["catch", "drop"]);
  });

  test("in a window that refuses the free pointer goes on turning the view", () => {
    const { hold } = play(allowed, gesture, { is: "refused" });
    expect(hold.refused).toBe(true);
    expect(isLoose(hold)).toBe(true);
  });
});
