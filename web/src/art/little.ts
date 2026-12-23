import { C } from "./palette.ts";
import { bake, cached, once, textRise, textWidth } from "./pixels.ts";

/**
 * The little things a use sets loose in town (`game/thing-shows.ts`): notes, hearts, hens and ducks, a ball, a kite,
 * and what comes up a well.
 */

/** A note in `color`, one flag or two. */
export const noteSprite = cached(
  (color: string, two: boolean) => `${color}${two}`,
  (color: string, two: boolean) =>
    bake(9, 9, (p) => {
      const at = (x: number, y: number, w: number, h: number) => {
        p.rect(x - 1, y - 1, w + 2, h + 2, C.ink);
      };
      const heads = two ? [1, 5] : [2];
      for (const x of heads) {
        at(x, 5, 2, 2);
        at(x + 1, 1, 1, 5);
      }
      if (two) at(2, 1, 5, 1);
      else at(3, 1, 3, 1);
      for (const x of heads) {
        p.rect(x, 5, 2, 2, color);
        p.rect(x + 1, 1, 1, 5, color);
      }
      if (two) p.rect(2, 1, 5, 1, color);
      else {
        p.rect(3, 1, 2, 1, color);
        p.px(5, 2, color);
      }
    }),
);

export const heartSprite = once(() =>
  bake(9, 8, (p) => {
    p.grid(
      [".II.II.", "IrrIrrI", "IrwrrrI", "IrrrrrI", ".IrrrI.", "..IrI..", "...I..."],
      { I: C.ink, r: "#e8586f", w: "#ffc2cb" },
      1,
      0,
    );
  }),
);

/** A hen, pecking or not; `white` or brown. */
export const hen = cached(
  (white: boolean, pecks: boolean) => `${white}${pecks}`,
  (white: boolean, pecks: boolean) =>
    bake(12, 10, (p) => {
      const [body, dark] = white ? [C.white, "#d6cfc0"] : ["#b5673a", "#8a4a28"];
      p.rect(1, 9, 7, 1, C.shadow);
      p.rect(1, 3, 7, 5, C.ink);
      p.rect(0, 2, 3, 4, C.ink);
      p.rect(2, 4, 5, 3, body);
      p.rect(1, 3, 1, 2, body);
      p.rect(3, 5, 3, 1, dark);
      const [hx, hy] = pecks ? [8, 4] : [6, 0];
      p.rect(hx - 1, hy, 4, 5, C.ink);
      p.rect(hx, hy + 1, 2, 3, body);
      p.rect(hx, hy, 2, 1, "#d8392f");
      p.px(hx + 2, hy + 2, "#f0b53c");
      p.rect(3, 8, 1, 1, "#f0b53c");
      p.rect(5, 8, 1, 1, "#f0b53c");
    }),
);

/** A duck on the water, looking right: a drake, a duck, a duckling, or a yellow one of rubber. */
export const duck = cached(
  (kind: "drake" | "duck" | "duckling" | "rubber") => kind,
  (kind) =>
    bake(12, 9, (p) => {
      const small = kind === "duckling";
      const [body, wing, head] = {
        drake: ["#cfc9bd", "#8a93a1", "#2f7a52"],
        duck: ["#a87c50", "#7d5836", "#a87c50"],
        duckling: ["#e8c65a", "#c9a23a", "#e8c65a"],
        rubber: ["#f5d14a", "#dcae2a", "#f5d14a"],
      }[kind] as [string, string, string];
      if (small) {
        p.rect(3, 4, 6, 4, C.ink);
        p.rect(4, 5, 4, 2, body);
        p.rect(6, 2, 4, 4, C.ink);
        p.rect(7, 3, 2, 2, head);
        p.px(9, 4, "#e2743a");
        return;
      }
      p.rect(0, 4, 10, 4, C.ink);
      p.rect(1, 3, 2, 2, C.ink);
      p.rect(1, 5, 8, 2, body);
      p.rect(1, 4, 1, 1, body);
      p.rect(3, 5, 4, 1, wing);
      p.rect(6, 0, 5, 6, C.ink);
      p.rect(7, 1, 3, 4, head);
      if (kind === "drake") p.rect(7, 4, 3, 1, C.white);
      p.rect(10, 2, 2, 1, "#e2743a");
      p.px(8, 2, C.ink);
    }),
);

export const football = once(() =>
  bake(7, 7, (p) => {
    p.disc(3, 3, 3, C.ink);
    p.disc(3, 3, 2, C.white);
    p.px(3, 3, C.ink);
    p.px(1, 2, C.ink);
    p.px(5, 4, C.ink);
  }),
);

/** A kite: 1 the layangan's diamond, 2 the bebean fish, 3 the sawangan with its bow. */
export const kite = cached(
  (way: number) => String(way),
  (way: number) =>
    bake(25, 27, (p) => {
      if (way === 1)
        for (let j = 0; j < 17; j++) {
          const half = j < 6 ? j + 1 : Math.max(0, Math.round((16 - j) * 0.65));
          p.rect(12 - half - 1, j, half * 2 + 3, 1, C.ink);
          p.rect(12 - half, j, half, 1, "#d8392f");
          p.rect(12, j, half + 1, 1, C.white);
        }
      else if (way === 2) {
        for (let j = 0; j < 14; j++) {
          const half = Math.round(9 * Math.sin(((j + 1.5) / 15) * Math.PI));
          p.rect(12 - half - 1, j, half * 2 + 3, 1, C.ink);
          p.rect(12 - half, j, half * 2 + 1, 1, j < 4 ? "#2a2433" : j % 4 < 2 ? "#d8392f" : C.white);
        }
        p.rect(8, 4, 2, 2, C.white);
        p.rect(15, 4, 2, 2, C.white);
        for (const s of [-1, 1])
          for (let k = 0; k < 6; k++) p.rect(12 + s * k - 1, 13 + k, 3, 2, k % 2 ? "#d8392f" : C.ink);
        return;
      } else {
        for (let j = 0; j < 8; j++) {
          const half = 12 - Math.abs(j - 3) * 2;
          p.rect(12 - half, j + 3, half * 2 + 1, 1, C.ink);
          p.rect(12 - half + 1, j + 3, half * 2 - 1, 1, j < 4 ? "#3f78ad" : "#e8b84a");
        }
        for (let x = 2; x < 23; x++)
          p.px(x, 2 - Math.round(Math.sin(((x - 2) / 20) * Math.PI) * 2), "#d9b36a");
        p.rect(11, 8, 3, 8, C.ink);
        p.rect(12, 8, 1, 8, "#e8b84a");
      }
      // Its tail.
      for (let k = 0; k < 9; k++)
        p.px(12 + Math.round(Math.sin(k * 0.9) * 2), 17 + k, k % 3 ? "#d8392f" : C.white);
    }),
);

export const usbStick = once(() =>
  bake(11, 6, (p) => {
    p.rect(0, 0, 8, 6, C.ink);
    p.rect(1, 1, 6, 4, "#3f78ad");
    p.rect(1, 1, 6, 1, "#7fb0dc");
    p.rect(8, 1, 3, 4, C.ink);
    p.rect(8, 2, 2, 2, C.stoneLight);
  }),
);

/** Kaj's gnome: a red hat, a beard, and a laptop where there was a rod. */
export const gnome = once(() =>
  bake(12, 18, (p) => {
    p.rect(2, 16, 8, 2, C.shadow);
    for (let j = 0; j < 7; j++) {
      const half = Math.floor(j / 2) + 1;
      p.rect(6 - half - 1, j, half * 2 + 2, 1, C.ink);
      p.rect(6 - half, j, half * 2, 1, "#d8392f");
    }
    p.rect(2, 7, 8, 9, C.ink);
    p.rect(3, 7, 6, 3, "#f0c39c");
    p.px(4, 8, C.ink);
    p.px(7, 8, C.ink);
    p.rect(3, 9, 6, 3, C.white);
    p.rect(3, 12, 6, 3, "#3f78ad");
    p.rect(2, 12, 7, 3, C.ink);
    p.rect(3, 12, 5, 2, "#cfd6dd");
  }),
);

/** `text` in the signs' letters on a dark strip, for what pops up over a thing. */
export const wordSprite = cached(
  (text: string, color: string) => `${text}:${color}`,
  (text: string, color: string) => {
    const [w, up] = [textWidth(text) + 4, textRise(text)];
    return bake(w, up + 9, (p) => {
      p.rect(0, 0, w, up + 9, C.ink);
      p.text(text, 2, up + 2, color);
    });
  },
);
