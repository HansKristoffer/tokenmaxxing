/** At the side, over the games: the races being called and driven, and the way in. */
import { courseIn, type Race, racerIn, takesBets } from "@tokenmaxxing/core/races.ts";
import { serverNow, world } from "../../game/world.ts";
import { conn, refreshWallet } from "../../net.ts";
import { hud, useHud } from "../../store.ts";
import { CornerCard } from "../CornerCard.tsx";
import { coins } from "../format.ts";
import { useRun, useTicker } from "../ui.tsx";
import { ordinal, placeOf, stageOf, takenBy } from "./races.ts";

export function RaceBox() {
  const races = useHud((s) => s.races);
  const { error, busy, run } = useRun();
  const now = serverNow();
  useTicker(500, races.length > 0);
  const isCalling = races.some((r) => r.phase === "open" || r.phase === "grid");
  const mine = races.find((r) => r.phase !== "over" && racerIn(r, world.selfId));
  return (
    <CornerCard
      id="races"
      className={isCalling ? "games-box race-box calling" : "games-box race-box"}
      label="Street races"
      title="🏁 Races"
      note={<small>{races.length === 0 ? "nobody yet" : isCalling ? "calling" : "on now"}</small>}
      page={{ name: "Courses and times", panel: { kind: "races" } }}
      live={isCalling}
    >
      {races.length === 0 && <p className="muted small">Pick a course, name a stake, and see who comes.</p>}
      <ul>
        {races.map((race) => (
          <li key={race.id}>
            <strong>{courseIn(race).name}</strong>
            <small className="muted">{lineOf(race, now)}</small>
            {race.phase === "open" && !mine && (
              <button
                type="button"
                className="primary wide"
                disabled={busy}
                onClick={run(async () => {
                  await conn.raceEnter(race.id);
                  await refreshWallet();
                })}
              >
                {race.stake > 0 ? `Join · ${coins(race.stake)}` : "Join"}
              </button>
            )}
            {(race.phase !== "open" || mine) && (
              <button
                type="button"
                className="wide"
                onClick={() => hud.set({ panel: { kind: "races", race: race.id } })}
              >
                {!mine && takesBets(race, now) ? "Bet" : "Look"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {mine?.phase === "open" && (
        <p className="small">
          You're in. Be out in town when it goes, in whatever you like; without, there is a loaner.
        </p>
      )}
      {!mine && (
        <button type="button" className="row" onClick={() => hud.set({ panel: { kind: "races" } })}>
          ＋ Call a race
        </button>
      )}
      {error && <p className="error small">{error}</p>}
    </CornerCard>
  );
}

/** What there is to say of a race in one line. */
function lineOf(race: Race, now: number): string {
  const first = race.result?.places[0]?.map((id) => racerIn(race, id)?.name).join(" & ");
  if (first) {
    const me = placeOf(race, world.selfId);
    const won = takenBy(race, world.selfId);
    const mine = me && me > 1 ? ` · you ${ordinal(me)}` : "";
    return `${first} won${mine}${won > 0 ? ` · +${coins(won)}` : ""}`;
  }
  return `${race.racers.length} in · ${stageOf(race, now)}`;
}
