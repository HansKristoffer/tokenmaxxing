import { expect, test } from "bun:test";
import { GREETINGS, SHOPKEEPERS } from "../src/shopkeepers.ts";
import { SHOP_ROOM } from "../src/shoprooms.ts";

test("Natmarked's keeper never talks about odds or money", () => {
  const mei = SHOPKEEPERS.find((k) => k.home?.room === SHOP_ROOM.natmarked)!;
  for (const line of [...mei.lines, ...GREETINGS.natmarked])
    expect(line).not.toMatch(/odds|chance|percent|%|dollar|euro|real money|\$|€/i);
});
