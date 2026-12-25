/** What more than one of the shooter's test files needs. */
import { defaultLook } from "../../src/world.ts";

/** Someone to join a fight. */
export const who = (id: number) => ({
  id,
  name: `p${id}`,
  look: defaultLook(id),
  level: 3,
  companyId: null,
  skins: {},
});

/** Repeatable randomness. Another generator would play out other fights than the tests were written for. */
export const seeded = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};
