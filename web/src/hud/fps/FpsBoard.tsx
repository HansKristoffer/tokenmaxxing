/** Who is doing how: held up with Tab, and at the end of a round. */
import { type FighterInfo, TEAM_NAMES, TEAMS } from "@tokenmaxxing/core/fps/wire.ts";
import type { CSSProperties } from "react";
import { useFps } from "../../fps/store.ts";
import { world } from "../../game/world.ts";
import { AvatarImage } from "../ui.tsx";
import { TEAM_COLOR } from "./teams.ts";

const byKills = (a: FighterInfo, b: FighterInfo): number => b.kills - a.kills || a.deaths - b.deaths;

export function FpsBoard() {
  const roster = useFps((s) => s.roster);
  const score = useFps((s) => s.score);
  return (
    <section className="fps-board" aria-label="Scoreboard">
      {TEAMS.map((team) => {
        const side = roster.filter((f) => f.team === team).sort(byKills);
        return (
          <table key={team} style={{ "--team": TEAM_COLOR[team] } as CSSProperties}>
            <caption>
              {TEAM_NAMES[team]} <strong>{score?.[team] ?? 0}</strong>
            </caption>
            <thead>
              <tr>
                <th>Player</th>
                <th>K</th>
                <th>D</th>
              </tr>
            </thead>
            <tbody>
              {side.map((f) => (
                <tr key={f.id} className={`${f.id === world.selfId ? "me" : ""}${f.alive ? "" : " dead"}`}>
                  <td>
                    <AvatarImage look={f.look} scale={1} /> {f.name}
                  </td>
                  <td>{f.kills}</td>
                  <td>{f.deaths}</td>
                </tr>
              ))}
              {side.length === 0 && (
                <tr>
                  <td colSpan={3} className="muted">
                    Nobody yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        );
      })}
    </section>
  );
}
