/**
 * A race from behind the wheel: who lies where down the left as on a timing screen, the lights at the start, the gate one
 * has missed, and how it went. In no race, a line about the one somebody calls.
 */
import { onTwoWheels } from "@tokenmaxxing/core/cars.ts";
import { courseIn, type Race, racerIn, raceTime } from "@tokenmaxxing/core/races.ts";
import { useEffect, useRef } from "react";
import { myCar } from "../../drive/live.ts";
import { usePractice } from "../../drive/practice.ts";
import { clockOf, raceNow, useRace } from "../../drive/race.ts";
import { serverNow, world } from "../../game/world.ts";
import { hud, useHud } from "../../store.ts";
import { coins } from "../format.ts";
import { useTicker } from "../ui.tsx";
import { Face } from "./Face.tsx";
import { PracticeHud } from "./PracticeHud.tsx";
import { doneSays, ordinal, potOf, secondsTo, takenBy, verdictOf } from "./races.ts";

/** The race I'm driving in, or just did. */
function useDriven(): Race | null {
  const id = useRace((s) => s.id);
  return useHud((s) => s.races.find((r) => r.id === id) ?? null);
}

export function RaceHud() {
  const race = useDriven();
  const practising = usePractice((s) => s.id);
  // Somebody calling a race is worth knowing, practising or not.
  if (practising !== null)
    return (
      <>
        <PracticeHud />
        <Call />
      </>
    );
  if (!race) return <Call />;
  return (
    <>
      <Tower race={race} />
      <Lamps race={race} />
      <Verdict race={race} />
      <Warning stake={race.stake} />
    </>
  );
}

/** The time so far, written as it goes and not by React. */
function Clock({ race }: { race: Race }) {
  const ref = useRef<HTMLSpanElement>(null);
  const done = racerIn(race, world.selfId)?.ms ?? null;
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (ref.current) ref.current.textContent = raceTime(done ?? Math.max(0, clockOf(race)));
      if (done === null && race.phase !== "over") raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [race, done]);
  return <span ref={ref} className="race-clock" />;
}

function Tower({ race }: { race: Race }) {
  const order = useRace((s) => s.order);
  const lap = useRace((s) => s.lap);
  const course = courseIn(race);
  const isOver = race.phase === "over";
  const ids = isOver && race.result?.places.length ? race.result.places.flat() : order;
  const pot = potOf(race);
  return (
    <section className="race-tower" aria-label={course.name}>
      <header>
        <strong>{course.name}</strong>
        {course.laps !== null && course.laps > 1 && (
          <span>
            Lap {lap}/{course.laps}
          </span>
        )}
      </header>
      <Clock race={race} />
      {race.racers.length > 1 && (
        <ol>
          {ids.map((id, i) => {
            const r = racerIn(race, id);
            if (!r) return null;
            const won = takenBy(race, id);
            return (
              <li key={id} className={`${id === world.selfId ? "me" : ""}${r.isOut ? " out" : ""}`}>
                <b>{i + 1}</b>
                <Face userId={id} size={22} />
                <span>{r.name}</span>
                <small>
                  {doneSays(r, isOver)}
                  {won > 0 && <i>+{coins(won)}</i>}
                </small>
              </li>
            );
          })}
        </ol>
      )}
      {pot > 0 && !isOver && <footer>{coins(pot)} in the pot</footer>}
    </section>
  );
}

/** My place, big, by the speed: what one looks for in the corner of an eye. */
export function RacePlace() {
  const race = useDriven();
  const at = useRace((s) => s.order.indexOf(world.selfId));
  if (!race || race.racers.length < 2 || race.phase !== "racing" || at < 0) return null;
  const place = ordinal(at + 1);
  return (
    <p className="race-place" key={at}>
      <strong>{at + 1}</strong>
      <sup>{place.slice(-2)}</sup>
      <span>of {race.racers.length}</span>
    </p>
  );
}

/** Three lamps, one a second, and then none. */
function Lamps({ race }: { race: Race }) {
  const lamps = useRace((s) => s.lamps);
  useTicker(250, lamps === 0);
  if (lamps === null) return null;
  const onBets = race.bets.reduce((n, b) => n + b.amount, 0);
  return (
    <div className={lamps === "go" ? "race-start go" : "race-start"} role="status">
      <div aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <i key={n} className={typeof lamps === "number" && lamps >= n ? "on" : ""} />
        ))}
      </div>
      {lamps === "go" && <strong>Go!</strong>}
      {lamps === 0 && (
        <p>
          Lights in <b>{secondsTo(race.goAt!, serverNow())}</b>
          {onBets > 0 && ` · ${coins(onBets)} in bets`}
        </p>
      )}
    </div>
  );
}

/** What one had better know at once: getting out costs, or the gate was missed. */
function Warning({ stake }: { stake: number }) {
  const isLost = useRace((s) => s.isLost);
  const isQuitting = useRace((s) => s.isQuitting);
  if (!isLost && !isQuitting) return null;
  const mine = myCar();
  const isThin = mine !== null && onTwoWheels(mine.model);
  return (
    <p className="race-lost" role="status">
      {isQuitting
        ? `${isThin ? "Off it" : "Out of the car"} is out of the race${stake > 0 ? `, and your ${coins(stake)} stays` : ""}. Again to get ${isThin ? "off" : "out"}.`
        : "↩ The gate is behind you"}
    </p>
  );
}

function Verdict({ race }: { race: Race }) {
  const said = verdictOf(race, world.selfId);
  if (!said || raceNow().lamps !== null) return null;
  return (
    <div className="race-verdict" role="status" key={said.title}>
      <strong>{said.title}</strong>
      <p>{said.line}</p>
      {race.phase === "over" && (
        <button type="button" onClick={() => hud.set({ panel: { kind: "races", race: race.id } })}>
          <kbd>T</kbd> Race again
        </button>
      )}
    </div>
  );
}

/** Somebody calls a race, or the one I'm in is about to go. */
function Call() {
  const race = useHud((s) => {
    const open = s.races.filter((r) => r.phase === "open");
    return open.find((r) => racerIn(r, world.selfId)) ?? open[0] ?? null;
  });
  useTicker(500, race !== null);
  if (!race) return null;
  const { name } = courseIn(race);
  const isMine = racerIn(race, world.selfId) !== undefined;
  const s = secondsTo(race.until, serverNow());
  return (
    <button
      type="button"
      className="race-call"
      onClick={() => hud.set({ panel: { kind: "races", race: race.id } })}
    >
      <span>
        🏁 <b>{name}</b>{" "}
        {isMine
          ? `is off in ${s} s, ${race.racers.length} in`
          : `· ${race.stake ? coins(race.stake) : "free"} · ${s} s`}
      </span>
      <span>
        <kbd>T</kbd> {isMine ? "Who's in" : "Join or bet"}
      </span>
    </button>
  );
}
