/**
 * The ten parody game posters for the company house, as wall pieces. The pictures are the 2D art's own
 * drawing code (`web/src/art/furniture-posters.ts`, `core/src/posters.ts` for ids, prices and jokes),
 * painted pixel for pixel onto a `panel()`: the same 16 texels a tile, the title in the 3x5 font on its band.
 * Each hangs on a wall, so `room.hang(model, x, y)` places it; the model stands on y = 0, facing +z.
 */
import { POSTERS } from "@tokenmaxxing/core/posters.ts";
import { POSTER_ART, type PosterArt } from "../../art/furniture-posters.ts";
import { C } from "../../art/palette.ts";
import { Pen } from "../../art/pixels.ts";
import { panel } from "../kit/panel.ts";
import type { Asset } from "./furniture.ts";

/** The title band starts on this row of the 2D sprite. */
const BAND = 15;

function poster(a: PosterArt): () => ReturnType<typeof panel> {
  return () => {
    const inner = a.w * 16 - 4;
    // The picture and its band: 2D rows 2 to 21, so the canvas starts at (2, 2).
    return panel(
      inner / 16,
      20 / 16,
      (g) => {
        g.translate(-2, -2);
        const p = new Pen(g);
        p.rect(2, 2, inner, 20, a.bg);
        a.draw(p, a.w * 16);
        p.rect(2, BAND, inner, 7, C.ink);
        p.rect(2, BAND, inner, 1, a.frame);
        // Letters of the 3x5 font take four pixels each, the last one without its gap.
        const tw = a.title.length * 4 - 1;
        p.text(a.title, Math.floor((a.w * 16 - tw) / 2), BAND + 1, a.titleInk);
      },
      { frame: a.frame, px: 16 },
    );
  };
}

/** The ten posters, wall pieces: hang them with `room.hang`. A tile wide for the small ones, two for the big prints. */
export const POSTER_ASSETS: readonly Asset[] = POSTER_ART.map((a) => {
  const info = POSTERS.find((p) => p.art === a.id)!;
  return { id: a.id, name: info.name, price: info.price, w: a.w, d: 1, build: poster(a) };
});
