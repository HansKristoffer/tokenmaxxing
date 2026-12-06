/**
 * Furniture for personal offices only: plants, a keyboard in a glass case, a whiteboard and the like.
 * Bought from the shop with coins like the rest of `FURNITURE`, but only ever put down in your own
 * office (`canDropIn`), never in the company building, and purely cosmetic: nothing here earns, buffs
 * or rewards anything. Each is one map character, unique across the pieces, `art` its
 * sprite in `web/src/art/furniture-home.ts`, `text` the line E shows. The ones flagged `wall` hang on
 * the office's top wall (`canHang`), like posters do in the building.
 */
import type { Piece } from "./office.ts";

export type HomePiece = Piece & {
  art: string;
  text: string;
  home: true;
  /** Sold only at this Julemarked stall (`julemarked-shop.ts`), not in Møbelhuset. */
  stall?: "pynt";
};

/** A piece with its sprite and the line E shows; `extra` says where it goes and how it is used. */
export const homePiece = (
  ch: string,
  art: string,
  name: string,
  price: number,
  w: number,
  text: string,
  extra: Partial<Pick<HomePiece, "wall" | "seat" | "flat" | "stall">> = {},
): HomePiece => ({ ch, art, name, price, w, text, home: true, ...extra });

/** Møbelhuset's, cheapest first. */
export const SHOP_HOME_PIECES: readonly HomePiece[] = [
  homePiece("ø", "cactus", "Cactus", 60, 1, "A cactus. It has survived every sprint review so far."),
  homePiece(
    "ê",
    "certificate",
    "Framed certificate",
    70,
    1,
    "Certified Prompt Engineer, with honours. The exam was one question.",
    { wall: true },
  ),
  homePiece("é", "bean-bag", "Bean bag", 90, 1, "A bean bag. Getting up is a two-step process.", {
    seat: "sofa",
  }),
  homePiece(
    "Æ",
    "hanging-plant",
    "Hanging plant",
    105,
    1,
    "A pothos on a macrame hanger. It trails further every week.",
    { wall: true },
  ),
  homePiece("ç", "wool-rug", "Wool rug", 105, 2, "", { flat: true }),
  homePiece("ß", "floor-lamp", "Floor lamp", 120, 1, "A floor lamp with a warm bulb. Hygge, on a dimmer."),
  homePiece(
    "æ",
    "fiddle-fig",
    "Fiddle-leaf fig",
    135,
    1,
    "A fiddle-leaf fig. It is dramatic about draughts, and so are you.",
  ),
  homePiece(
    "ö",
    "duck-shelf",
    "Rubber-duck shelf",
    150,
    1,
    "Three ducks, ready to hear the bug. One is a pirate.",
  ),
  homePiece(
    "Å",
    "wall-whiteboard",
    "Office whiteboard",
    165,
    2,
    "A diagram with seven boxes, eleven arrows and a cloud labelled 'the cloud'.",
    { wall: true },
  ),
  homePiece("ä", "home-fridge", "Mini fridge", 180, 1, "Oat milk, Club-Mate and a lone birthday cake slice."),
  homePiece(
    "å",
    "bonsai-stand",
    "Bonsai on a stand",
    195,
    1,
    "A bonsai on a teak stand. Trimmed one commit at a time.",
  ),
  homePiece(
    "ü",
    "bookcase",
    "Bookcase",
    225,
    2,
    "Books about type systems, one about sourdough, and a very old manual.",
  ),
  homePiece("ñ", "wall-neon", "Pink neon sign", 300, 2, "SHIP IT, in pink. It hums a little.", {
    wall: true,
  }),
  homePiece(
    "Ø",
    "keyboard-case",
    "Mechanical keyboard display",
    390,
    2,
    "A glass case for a keyboard that clacks like rain. Not for typing. Look, don't touch.",
  ),
];

/**
 * Julepynt's furniture: `HOME_PIECES` ends with these (own office only, cosmetic, one tile wide). One map
 * character each from the Cyrillic block (none has a Latin lookalike or a decomposed form).
 */
export const JULEPYNT_PIECES: readonly HomePiece[] = [
  homePiece(
    "Ѫ",
    "jst-star",
    "Adventsstjerne",
    120,
    1,
    "A paper star in the window, lit from inside. It is always on, and nobody remembers switching it on.",
    { stall: "pynt", wall: true },
  ),
  homePiece(
    "Ѧ",
    "jst-kalender",
    "Julekalender",
    180,
    1,
    "Twenty-four little doors. Someone has already opened tomorrow's. It was you.",
    { stall: "pynt", wall: true },
  ),
  homePiece(
    "Ѱ",
    "jst-nissedoer",
    "Nissedør",
    140,
    1,
    "A very small door at the foot of the wall. Leave porridge, and do not ask what for.",
    { stall: "pynt", wall: true },
  ),
  homePiece(
    "Ѯ",
    "jst-bordtree",
    "Bordjuletræ",
    240,
    1,
    "A tabletop tree with a string of lights and four paper hearts. Hygge, at desk height.",
    { stall: "pynt" },
  ),
  homePiece(
    "Ѭ",
    "jst-gaver",
    "Gavestabel",
    160,
    1,
    "A neat stack of wrapped gifts. All of them are for you, and one is socks.",
    { stall: "pynt" },
  ),
];

/** Møbelhuset's pieces, then Julepynt's (the Julemarked stall, `julemarked-shop.ts`). */
export const HOME_PIECES: readonly HomePiece[] = [...SHOP_HOME_PIECES, ...JULEPYNT_PIECES];
