/**
 * Who the bots are: famous entrepreneurs, dressed as near as the town's wardrobe gets. They only fight. Nobody puts
 * words in their mouths.
 */
import { type Look, lookWith } from "../world.ts";
import type { GunId } from "./guns.ts";

/** What a bot may carry. No sniper rifle: one shot from across the town, by nobody, is no fun to die of. */
export type BotGun = Exclude<GunId, "knife" | "sniper">;

export interface CastMember {
  name: string;
  look: Look;
  gun: BotGun;
  /** How good they are at it, 0 to 1 (`skillOf` in `bots.ts`). */
  skill: number;
}

// A cast reads best one to a line.
// prettier-ignore
export const CAST: readonly CastMember[] = [
  { name: "Steve Jobs", gun: "pistol", skill: 0.8, look: lookWith({ style: 0, skin: 0, hair: 4, outfit: 5, glasses: 1 }) },
  { name: "Bill Gates", gun: "smg", skill: 0.45, look: lookWith({ style: 0, skin: 0, hair: 1, outfit: 1, glasses: 1 }) },
  { name: "Elon Musk", gun: "m4", skill: 0.4, look: lookWith({ style: 0, skin: 0, hair: 0, outfit: 20, back: 2 }) },
  { name: "Jeff Bezos", gun: "shotgun", skill: 0.6, look: lookWith({ style: 0, skin: 0, hair: 1, outfit: 17, hat: 15 }) },
  { name: "Mark Zuckerberg", gun: "smg", skill: 0.65, look: lookWith({ style: 0, skin: 0, hair: 1, outfit: 13, glasses: 17 }) },
  { name: "Jensen Huang", gun: "m4", skill: 0.7, look: lookWith({ style: 0, skin: 1, hair: 4, outfit: 5, glasses: 1, hat: 24 }) },
  { name: "Oprah Winfrey", gun: "smg", skill: 0.5, look: lookWith({ style: 3, skin: 3, hair: 0, outfit: 4 }) },
  { name: "Richard Branson", gun: "revolver", skill: 0.35, look: lookWith({ style: 3, skin: 0, hair: 3, outfit: 7, glasses: 14 }) },
  { name: "Walt Disney", gun: "pistol", skill: 0.35, look: lookWith({ style: 0, skin: 0, hair: 0, outfit: 9, glasses: 6 }) },
  { name: "Henry Ford", gun: "shotgun", skill: 0.4, look: lookWith({ style: 0, skin: 0, hair: 1, outfit: 9, hat: 4 }) },
  { name: "Coco Chanel", gun: "revolver", skill: 0.6, look: lookWith({ style: 0, skin: 0, hair: 4, outfit: 19 }) },
  { name: "Estée Lauder", gun: "pistol", skill: 0.5, look: lookWith({ style: 2, skin: 0, hair: 2, outfit: 6 }) },
  { name: "Madam C. J. Walker", gun: "revolver", skill: 0.5, look: lookWith({ style: 2, skin: 3, hair: 0, outfit: 7 }) },
  { name: "Thomas Edison", gun: "pistol", skill: 0.25, look: lookWith({ style: 0, skin: 0, hair: 4, outfit: 15 }) },
  { name: "Enzo Ferrari", gun: "smg", skill: 0.6, look: lookWith({ style: 0, skin: 0, hair: 4, outfit: 0, glasses: 2 }) },
  { name: "Soichiro Honda", gun: "pistol", skill: 0.55, look: lookWith({ style: 1, skin: 1, hair: 4, outfit: 22 }) },
  { name: "Sara Blakely", gun: "smg", skill: 0.55, look: lookWith({ style: 3, skin: 0, hair: 3, outfit: 0 }) },
  { name: "Ingvar Kamprad", gun: "pistol", skill: 0.4, look: lookWith({ style: 0, skin: 0, hair: 3, outfit: 3, glasses: 1 }) },
  { name: "Ole Kirk Christiansen", gun: "shotgun", skill: 0.45, look: lookWith({ style: 0, skin: 0, hair: 1, outfit: 0, hat: 26 }) },
  { name: "A.P. Møller", gun: "m4", skill: 0.5, look: lookWith({ style: 0, skin: 0, hair: 3, outfit: 9, glasses: 6 }) },
];
