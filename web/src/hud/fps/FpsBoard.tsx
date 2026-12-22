/**
 * How everybody is doing: today's numbers, best first, and beside them what each has done in all. Held up with Tab, there
 * at the end of a round, and in the town behind the box at the side.
 */
import { type BoardRow, type FpsStats, ratioOf } from "@tokenmaxxing/core/fps/stats.ts";
import { type FighterInfo, TEAM_NAMES, TEAMS } from "@tokenmaxxing/core/fps/wire.ts";
import { type CSSProperties, useEffect, useState } from "react";
import { errorText } from "../../errors.ts";
import { readBoard } from "../../fps/session.ts";
import { useFps } from "../../fps/store.ts";
import { world } from "../../game/world.ts";
import { AvatarImage, Modal } from "../ui.tsx";
import { nameOf, TEAM_COLOR } from "./teams.ts";

/** While it is up it is read again this often: people go on shooting. */
const EVERY_MS = 2000;

/** The board, and what there was of it before while the next is on its way. */
let known: BoardRow[] | null = null;
function useBoard(): { rows: BoardRow[] | null; failed: string | null } {
  const [rows, setRows] = useState(known);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let isUp = true;
    const read = () =>
      readBoard().then(
        (r) => {
          known = r;
          if (isUp) setRows(r);
        },
        (e) => isUp && setFailed(errorText(e)),
      );
    void read();
    const id = setInterval(read, EVERY_MS);
    return () => {
      isUp = false;
      clearInterval(id);
    };
  }, []);
  return { rows, failed };
}

const share = (part: number, of: number): string => (of === 0 ? "–" : `${Math.round((part / of) * 100)}%`);
const ratio = (s: FpsStats): string => (s.kills + s.deaths === 0 ? "–" : ratioOf(s).toFixed(1));

/** Kills, deaths, how many to the head, and what was won. */
function Cells({ s, strong = false }: { s: FpsStats; strong?: boolean }) {
  return (
    <>
      <td className={strong ? "first strong" : "first"}>{s.kills}</td>
      <td>{s.deaths}</td>
      <td>{ratio(s)}</td>
      <td>{share(s.heads, s.kills)}</td>
      <td>{s.wins}</td>
      <td>{s.royales}</td>
      <td>{s.bosses}</td>
    </>
  );
}

const HEADS: [string, string][] = [
  ["K", "Kills"],
  ["D", "Deaths"],
  ["K/D", "Kills to a death"],
  ["HS", "Kills that were headshots"],
  ["W", "Rounds won"],
  ["👑", "Battle Royales won"],
  ["💀", "Raid bosses brought down"],
];

function Table() {
  const { rows, failed } = useBoard();
  const roster = useFps((s) => s.roster);
  if (!rows) return <p className="muted">{failed ?? "Counting…"}</p>;
  if (rows.length === 0) return <p className="muted">Nobody has fired a shot today. It could be you.</p>;
  const playing = new Map<number, FighterInfo>(roster.map((f) => [f.id, f]));
  return (
    <>
      <BoardTable rows={rows} playing={playing} />
      <p className="muted small">What people do to people. Bots are practice, and count for nothing here.</p>
    </>
  );
}

function BoardTable({ rows, playing }: { rows: BoardRow[]; playing: ReadonlyMap<number, FighterInfo> }) {
  return (
    <table>
      <thead>
        <tr>
          <th />
          <th />
          <th colSpan={HEADS.length} scope="colgroup">
            Today
          </th>
          <th colSpan={HEADS.length} scope="colgroup">
            All time
          </th>
        </tr>
        <tr>
          <th>#</th>
          <th>Player</th>
          {["today", "ever"].map((when) =>
            HEADS.map(([short, long], i) => (
              <th key={when + short} title={long} className={i === 0 ? "first" : ""}>
                {short}
              </th>
            )),
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const now = playing.get(r.id);
          return (
            <tr
              key={r.id}
              className={r.id === world.selfId ? "me" : ""}
              style={{ "--team": now ? TEAM_COLOR[now.team] : "transparent" } as CSSProperties}
            >
              <td>{i + 1}</td>
              <td title={now ? `Playing for ${TEAM_NAMES[now.team]}` : "Not playing right now"}>
                <AvatarImage look={r.look} scale={1} /> {r.name}
              </td>
              <Cells s={r.today} strong />
              <Cells s={r.ever} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Over the picture: this round's sides first, then everybody. */
export function FpsBoard() {
  const roster = useFps((s) => s.roster);
  const score = useFps((s) => s.score);
  return (
    <section className="fps-board" aria-label="Scoreboard">
      <div className="fps-board-round">
        {TEAMS.map((team) => (
          <div key={team} style={{ "--team": TEAM_COLOR[team] } as CSSProperties}>
            <b>
              {TEAM_NAMES[team]} {score?.[team] ?? 0}
            </b>
            <ul>
              {roster
                .filter((f) => f.team === team)
                .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
                .map((f) => (
                  <li key={f.id} className={f.alive ? "" : "dead"}>
                    {nameOf(f)} <span>{`${f.kills} / ${f.deaths}`}</span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
      <Table />
    </section>
  );
}

/** The same board in the town. */
export function FpsBoardPanel() {
  return (
    <Modal title="🎯 FPS scoreboard" wide>
      <div className="fps-board-page">
        <Table />
      </div>
    </Modal>
  );
}
