import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { buildings, companyOnPlot } from "../../game/houses.ts";
import { world } from "../../game/world.ts";
import { hud } from "../../store.ts";
import type { Roof } from "./townmap.ts";

let made: {
  map: GameMap;
  companies: typeof world.companies;
  mine: number | undefined;
  roofs: Roof[];
} | null = null;

/** The houses that come and go, for the map: the companies', mine among them, and the Tavern. */
export function roofsNow(map: GameMap): readonly Roof[] {
  const mine = hud.get().me?.company?.id;
  if (made?.map === map && made.companies === world.companies && made.mine === mine) return made.roofs;
  const roofs = buildings(map).map(({ x, y, w, h, plot }): Roof => {
    const isMine = plot !== null && mine !== undefined && companyOnPlot(plot)?.id === mine;
    return { x, y, w, h, is: plot === null ? "inn" : isMine ? "mine" : "company" };
  });
  made = { map, companies: world.companies, mine, roofs };
  return roofs;
}
