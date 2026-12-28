/**
 * Practising a course from behind the wheel: my clock, my best and the one in the book down the left, and under them
 * whoever else is at it. How a go went stands over the road for a while; Backspace is another.
 */
import { byBest, type Practice, runnerIn } from "@tokenmaxxing/core/practice.ts";
import { courseIn, layOf, raceTime } from "@tokenmaxxing/core/races.ts";
import { useEffect, useRef } from "react";
import { practiceClock, usePractice } from "../../drive/practice.ts";
import { startAgain } from "../../drive/session.ts";
import { world } from "../../game/world.ts";
import { town } from "../../net.ts";
import { useHud } from "../../store.ts";
import { useLoad } from "../ui.tsx";
import { Face } from "./Face.tsx";
import { goSays } from "./races.ts";

/** As many of the others as there is room for. */
const SHOWN = 8;

export function PracticeHud() {
  const id = usePractice((s) => s.id);
  const practice = useHud((s) => s.practices.find((p) => p.id === id) ?? null);
  return practice && <At practice={practice} />;
}

function At({ practice }: { practice: Practice }) {
  const course = courseIn(practice);
  const lay = layOf(course);
  const lap = usePractice((s) => s.lap);
  const isLost = usePractice((s) => s.isLost);
  const { data: times } = useLoad(() => town.raceTimes([lay]), [lay]);
  const book = times?.find((t) => t.lay === lay && t.tune === practice.tune) ?? null;
  const best = runnerIn(practice, world.selfId)?.best ?? null;
  return (
    <>
      <section className="race-tower practice" aria-label={`Practising ${course.name}`}>
        <header>
          <strong>{course.name}</strong>
          <span>{course.laps !== null && course.laps > 1 ? `Lap ${lap}/${course.laps}` : "Practice"}</span>
        </header>
        <Clock practice={practice} />
        <dl>
          <dt>Your best</dt>
          <dd>{best === null ? "–" : raceTime(best)}</dd>
          {book && (
            <>
              <dt>{book.userId === world.selfId ? "Best race, yours" : "Best race"}</dt>
              <dd>{raceTime(book.ms)}</dd>
            </>
          )}
        </dl>
        {practice.runners.length > 1 && (
          <ol>
            {byBest(practice.runners)
              .slice(0, SHOWN)
              .map((r, i) => (
                <li key={r.id} className={r.id === world.selfId ? "me" : undefined}>
                  <b>{i + 1}</b>
                  <Face userId={r.id} size={22} />
                  <span>{r.name}</span>
                  <small>{r.best === null ? "–" : raceTime(r.best)}</small>
                </li>
              ))}
          </ol>
        )}
        <Again>From the start</Again>
      </section>
      {isLost && (
        <p className="race-lost" role="status">
          ↩ The gate is behind you
        </p>
      )}
      <Went book={book} />
    </>
  );
}

const Again = ({ children }: { children: string }) => (
  <button type="button" onClick={startAgain}>
    <kbd aria-label="Backspace">⌫</kbd> {children}
  </button>
);

/** Written as it goes and not by React. */
function Clock({ practice }: { practice: Practice }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (ref.current) ref.current.textContent = raceTime(practiceClock(practice));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [practice]);
  return <span ref={ref} className="race-clock" />;
}

/** How the go just done went. */
function Went({ book }: { book: { ms: number; name: string } | null }) {
  const ms = usePractice((s) => s.done);
  const before = usePractice((s) => s.before);
  if (ms === null) return null;
  return (
    <div className="race-verdict" role="status">
      <strong>{raceTime(ms)}</strong>
      <p>{goSays(ms, before, book)}</p>
      <Again>Again</Again>
    </div>
  );
}
