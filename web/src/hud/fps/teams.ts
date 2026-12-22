import { isBot } from "@tokenmaxxing/core/bots.ts";
import type { FighterInfo, Team } from "@tokenmaxxing/core/fps/wire.ts";

/** The two sides' colours, on their bibs (`render3d/fps/fighters3d.ts`) and everywhere in the HUD. */
export const TEAM_COLOR: Record<Team, string> = { tabs: "#3d8bff", spaces: "#ff8a2b" };

/** What somebody in the shooter is called on the screen: a bot says that it is one. */
export const nameOf = (f: Pick<FighterInfo, "id" | "name">): string =>
  isBot(f.id) ? `🤖 ${f.name}` : f.name;
