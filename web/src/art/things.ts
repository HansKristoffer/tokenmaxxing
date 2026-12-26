import type { Thing } from "@tokenmaxxing/core/district.ts";
import type { Stuff } from "@tokenmaxxing/core/fps/solids.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { LILLE_BY_ART } from "./lilleby.ts";
import { NUSANTARA_ART } from "./nusantara-mini.ts";
import { OLD_TOWN_ART } from "./oldtown.ts";
import { C, shade } from "./palette.ts";
import { still, type ThingArt } from "./thing-art.ts";
import { boards, brick, cast, type Fill, fieldstone, leaves, plaster } from "./town-kit.ts";

/** Every thing in town that has a picture of its own, by its id. */
const ART: Readonly<Record<string, ThingArt>> = { ...OLD_TOWN_ART, ...LILLE_BY_ART, ...NUSANTARA_ART };

const FILLS: Partial<Record<Stuff, Fill>> = {
  stone: fieldstone("#a19b93"),
  plaster: plaster("#efe6d2"),
  metal: boards("#8a93a1", true, 5),
  dirt: brick("#8a6a48"),
};

/**
 * Something decent for a thing nobody has drawn yet: a block of what it is made of on all its ground and as high as it
 * stands, a clump of green if it grows, a mat if it is flat.
 */
function plain({ w, h, high, stuff, is }: Thing): ThingArt {
  const [wide, deep] = [w * TILE, h * TILE];
  if (high === 0 || is === "floor")
    return still(
      wide,
      deep,
      (p) => {
        p.rect(1, 1, wide - 2, deep - 2, C.ink);
        p.rect(2, 2, wide - 4, deep - 4, C.woodLight);
        p.rect(4, 4, wide - 8, deep - 8, C.wood);
      },
      { lies: true },
    );
  const up = Math.max(4, Math.round(high * TILE * 0.8));
  const tall = deep + up;
  return still(wide, tall, (p) => {
    cast(p, 1, tall - 2, wide - 2);
    if (stuff === "leaf") {
      for (let y = 6; y < tall - 5; y += 7)
        for (let x = 6; x < wide; x += 9) leaves(p, Math.min(x, wide - 7), y + 4, 6);
      return;
    }
    const color = stuff === "wood" ? C.wood : "#a19b93";
    p.rect(1, 0, wide - 2, tall - 1, C.ink);
    (FILLS[stuff] ?? boards(color))(p, 2, deep, wide - 4, up - 2);
    p.rect(2, 1, wide - 4, deep - 2, shade(color, 0.22));
    p.rect(2, 1, wide - 4, 1, shade(color, 0.45));
  });
}

const drawn = new Map<string, ThingArt>();
/** How `thing` is drawn. */
export function artOf(thing: Thing): ThingArt {
  let art = drawn.get(thing.id);
  if (!art) {
    art = ART[thing.id] ?? plain(thing);
    drawn.set(thing.id, art);
  }
  return art;
}

/** Whether `id` has a picture of its own. */
export const hasArt = (id: string): boolean => id in ART;
