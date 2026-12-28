/**
 * Street races: the courses on the map of the town, and beside it the slip: what one races for, who is in, and the bets on
 * them. Calling, entering, betting and going to practise are all done here; the driving is `RaceHud.tsx`. T opens it
 * from a car.
 */
import { carModel } from "@tokenmaxxing/core/cars.ts";
import { MAX_SIDE_BET, SPLITS, type Split } from "@tokenmaxxing/core/games/payouts.ts";
import { isPracticeOf, type Practice, runnerIn } from "@tokenmaxxing/core/practice.ts";
import { DRAWN_LAPS, type Drawing } from "@tokenmaxxing/core/race-draw.ts";
import {
  type Call,
  COURSES,
  type Course,
  courseIn,
  courseOf,
  DRAWN,
  fewest,
  gatesOf,
  LIMITS,
  layOf,
  type Race,
  type RaceTime,
  racerIn,
  raceTime,
  STAKES,
  standings,
  TUNES,
  type Tune,
  takesBets,
} from "@tokenmaxxing/core/races.ts";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { live } from "../../drive/live.ts";
import { toStart } from "../../drive/session.ts";
import { serverNow, world } from "../../game/world.ts";
import { conn, refreshWallet, town } from "../../net.ts";
import { hud, useHud } from "../../store.ts";
import { coins } from "../format.ts";
import { Balance, Modal, useLoad, useRun, useTicker } from "../ui.tsx";
import { CourseMap, lineOf, sheetOf } from "./CourseMap.tsx";
import { courseFrom, DrawCourse } from "./DrawCourse.tsx";
import { keepDrawing, savedDrawing } from "./drawing.ts";
import { Face } from "./Face.tsx";
import { doneSays, factsOf, oddsOf, placeOf, potOf, stageOf, takenBy, whoSays } from "./races.ts";

const BETS = [10, 25, 50, 100, MAX_SIDE_BET] as const;
const BOOK_ROWS = 5;

/**
 * What is looked at: a course by its id, a drawn one by the race on it (`race:<id>`) or who practises it
 * (`practice:<id>`), or the drawing board.
 */
type Picked = string;
const BOARD = "draw";
const keyOf = (race: Race): Picked => (race.course === DRAWN.id ? `race:${race.id}` : race.course);
const keyOfPractice = (p: Practice): Picked => (p.course === DRAWN.id ? `practice:${p.id}` : p.course);

export function Races({ race: first }: { race?: number }) {
  const races = useHud((s) => s.races);
  const wallet = useHud((s) => s.wallet);
  const practices = useHud((s) => s.practices);
  const mine = races.find((r) => r.phase !== "over" && racerIn(r, world.selfId));
  const [picked, setPicked] = useState<Picked>(() => {
    const at = races.find((r) => r.id === first) ?? mine;
    const practised = practices.find((p) => runnerIn(p, world.selfId));
    if (!at && practised) return keyOfPractice(practised);
    const on = at ?? races[0];
    return on ? keyOf(on) : "ring";
  });
  const [call, setCall] = useState<Omit<Call, "course">>({ stake: 0, split: "all", tune: "level" });
  const [drawing, setDrawing] = useState(savedDrawing);
  /** A race that is over makes way for the next one's slip. */
  const [done, setDone] = useState<number | null>(null);
  const { error, busy, run } = useRun();
  useTicker(500);
  // The one that grows is the server's to say, and another once somebody has built.
  const companies = useHud((s) => s.companies);
  const { data: route } = useLoad(() => conn.raceRoute(), [companies]);
  const limits = courseOf(LIMITS.id, route);
  const drawn = races.filter((r) => r.course === DRAWN.id && r.id !== done);
  const shelf: Shelved[] = [
    ...[...COURSES, ...(limits ? [limits] : [])].map((course) => ({ key: course.id, course })),
    ...drawn.map((race) => ({ key: keyOf(race), course: courseIn(race) })),
    // Raced on as well, it is there already.
    ...practices
      .filter((p) => p.course === DRAWN.id && !drawn.some((r) => layOf(courseIn(r)) === layOf(courseIn(p))))
      .map((p) => ({ key: keyOfPractice(p), course: courseIn(p) })),
  ];

  // biome-ignore lint/correctness/useExhaustiveDependencies: the town grows with its companies
  const own = useMemo(() => courseFrom(drawing), [drawing, companies]);
  const isDrawing = picked === BOARD;
  const race = isDrawing ? undefined : races.findLast((r) => keyOf(r) === picked && r.id !== done);
  const ownCourse = own && "course" in own ? own.course : null;
  const course = isDrawing
    ? ownCourse
    : race
      ? courseIn(race)
      : (shelf.find((c) => c.key === picked)?.course ?? COURSES[0]!);

  const lays = [...new Set([...(course ? [course] : []), ...shelf.map((c) => c.course)].map(layOf))];
  const paid = races.filter((r) => r.isPaid).map((r) => r.id);
  const { data: times } = useLoad(() => town.raceTimes(lays), [lays.join(), paid.join()]);

  // My drawing is raced on: from the board to its race.
  const isMineDrawn = mine?.course === DRAWN.id && mine.by === world.selfId;
  const mineKey = mine && isMineDrawn ? keyOf(mine) : null;
  useEffect(() => {
    if (mineKey) setPicked((p) => (p === BOARD ? mineKey : p));
  }, [mineKey]);

  const draw = (d: Drawing) => {
    setDrawing(d);
    keepDrawing(d);
  };
  const act = (what: () => Promise<unknown>) =>
    run(async () => {
      await what();
      await refreshWallet();
    });
  const again = (terms: Omit<Call, "course">, on: Drawing | null) =>
    act(() => conn.raceCall({ ...terms, ...(on && { drawing: on }), course: (course ?? DRAWN).id }));
  /** What was drawn for a race, or by somebody practising, to race on it again or draw on from there. */
  const drawingOf = (r: Pick<Race, "route">): Drawing | null =>
    r.route?.points ? { points: r.route.points, laps: r.route.laps ?? null } : null;
  const practised = practices.find((p) => p.course === DRAWN.id && keyOfPractice(p) === picked);
  /** The points of what is looked at, if it was drawn. */
  const points = isDrawing ? drawing : drawingOf(race ?? practised ?? { route: null });
  const tune = race?.tune ?? call.tune;
  return (
    <Modal
      title="🏁 Street races"
      className="race-room"
      aside={wallet && <Balance balance={wallet.balance} />}
    >
      <div className="race-floor">
        <div className="race-stage">
          <h3>{isDrawing ? "Draw your own" : course!.name}</h3>
          <p>
            {isDrawing
              ? "The line goes where a car can. Turn as often as you like: they all have to follow."
              : course!.blurb}
          </p>
          {isDrawing ? (
            <DrawCourse
              drawing={drawing}
              course={ownCourse}
              refused={own && "refused" in own ? own.refused : null}
              onDraw={draw}
            />
          ) : (
            <>
              <CourseMap course={course!} race={race} />
              <p className="race-facts">{factsOf(course!)}</p>
            </>
          )}
        </div>
        <div className="race-side">
          {race ? (
            <RaceSlip
              key={race.id}
              race={race}
              isElsewhere={mine !== undefined && mine !== race}
              busy={busy}
              act={act}
              onAgain={again(race, drawingOf(race))}
              onDone={() => {
                setDone(race.id);
                const was = drawingOf(race);
                if (!was) return;
                draw(was);
                setPicked(BOARD);
              }}
            />
          ) : (
            <CallSlip
              call={call}
              onChange={(c) => setCall({ ...call, ...c })}
              laps={
                isDrawing ? { value: drawing.laps, onChange: (laps) => draw({ ...drawing, laps }) } : null
              }
              busy={busy}
              isTaken={mine !== undefined}
              isReady={course !== null}
              onCall={again(call, points)}
            />
          )}
          {course && (!race || race.phase === "open") && (
            <Practise
              course={course}
              tune={tune}
              busy={busy}
              onGo={run(async () => {
                await toStart(() =>
                  conn.practise({ course: course.id, tune, ...(points && { drawing: points }) }),
                );
                hud.set({ panel: null });
              })}
              onStop={run(() => conn.practiseStop())}
            />
          )}
          {error && <p className="error">{error}</p>}
          {course && <Book times={times} lay={layOf(course)} tune={tune} />}
        </div>
      </div>
      <Shelf
        shelf={shelf}
        races={races}
        own={ownCourse}
        picked={picked}
        onPick={(key) => {
          setPicked(key);
          // Beside them is in their tune.
          const at = practices.find((p) => keyOfPractice(p) === key && p.course === DRAWN.id);
          if (at) setCall({ ...call, tune: at.tune });
        }}
      />
    </Modal>
  );
}

interface Shelved {
  key: Picked;
  course: Course;
}

/** Every course along the foot, with what is going on there, and the drawing board at the end. */
function Shelf({
  shelf,
  races,
  own,
  picked,
  onPick,
}: {
  shelf: readonly Shelved[];
  races: readonly Race[];
  /** What is on the drawing board. */
  own: Course | null;
  picked: Picked;
  onPick: (key: Picked) => void;
}) {
  const now = serverNow();
  return (
    <div className="course-shelf" role="radiogroup" aria-label="Courses">
      {shelf.map(({ key, course }) => {
        const race = races.findLast((r) => keyOf(r) === key && r.phase !== "over");
        return (
          // biome-ignore lint/a11y/useSemanticElements: a card, not a dot
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={key === picked}
            onClick={() => onPick(key)}
          >
            <Thumb course={course} />
            <b>{course.name}</b>
            <small className={race ? "on" : undefined}>
              {race ? stageOf(race, now) : factsOf(course).split(" · ").at(-1)}
            </small>
          </button>
        );
      })}
      {/* biome-ignore lint/a11y/useSemanticElements: a card, not a dot */}
      <button
        type="button"
        role="radio"
        className="board"
        aria-checked={picked === BOARD}
        onClick={() => onPick(BOARD)}
      >
        {own ? <Thumb course={own} /> : <span aria-hidden="true">✏️</span>}
        <b>Draw your own</b>
        <small>{own ? factsOf(own).split(" · ").at(-1) : "or be surprised"}</small>
      </button>
    </div>
  );
}

/** A course's shape, and where on it one starts. */
function Thumb({ course }: { course: Course }) {
  const { viewBox, k, style } = sheetOf(course);
  const { x, y } = gatesOf(course)[0]!;
  return (
    <svg viewBox={viewBox} style={style} aria-hidden="true">
      <polyline points={lineOf(course)} />
      <circle cx={x} cy={y} r={4 * k} />
    </svg>
  );
}

// MARK: The slip

/** One of a few, on paper. */
function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, ReactNode])[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="slip-choice">
      <legend>{label}</legend>
      {options.map(([v, says]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {says}
        </button>
      ))}
    </fieldset>
  );
}

/** Stands for no laps among numbers. */
const ONE_WAY = 0;
const TUNE_CHOICES = (["level", "open"] as const).map((t) => [t, TUNES[t].name] as const);
const SPLIT_CHOICES = Object.entries(SPLITS) as [Split, string][];

/** Nobody races here: call one. */
function CallSlip({
  call,
  onChange,
  laps,
  busy,
  isTaken,
  isReady,
  onCall,
}: {
  call: Omit<Call, "course">;
  onChange: (c: Partial<Call>) => void;
  /** How often round, for a course of one's own. */
  laps: { value: number | null; onChange: (laps: number | null) => void } | null;
  busy: boolean;
  isTaken: boolean;
  /** There is a course to race on. */
  isReady: boolean;
  onCall: () => void;
}) {
  const { stake, split, tune } = call;
  return (
    <>
      <section className="sticker race-slip">
        <p className="sticker-head">
          <strong>Your race</strong>
          <span>anybody may enter</span>
        </p>
        {laps && (
          <Choice
            label="How often"
            value={laps.value ?? ONE_WAY}
            options={DRAWN_LAPS.map(
              (n) => [n ?? ONE_WAY, n === null ? "One way" : n === 1 ? "1 lap" : String(n)] as const,
            )}
            onChange={(v) => laps.onChange(v === ONE_WAY ? null : v)}
          />
        )}
        <Choice
          label="To enter"
          value={stake}
          options={STAKES.map((n) => [n, n === 0 ? "Free" : n] as const)}
          onChange={(v) => onChange({ stake: v })}
        />
        {stake > 0 && (
          <Choice
            label="The pot"
            value={split}
            options={SPLIT_CHOICES}
            onChange={(v) => onChange({ split: v })}
          />
        )}
        <Choice
          label="The tune"
          value={tune}
          options={TUNE_CHOICES}
          onChange={(v) => onChange({ tune: v })}
        />
        <p className="slip-says">{TUNES[tune].says}</p>
        <p className="sticker-price">
          {stake > 0 ? coins(stake) : "Free"}{" "}
          <small>{stake > 0 ? "from each, into the pot" : "just for the time"}</small>
        </p>
      </section>
      <button type="button" className="primary big" disabled={busy || isTaken || !isReady} onClick={onCall}>
        {isTaken ? "You're in another race" : isReady ? "Call the race" : "Draw a course first"}
      </button>
    </>
  );
}

/** To the start of it at once: alone, or with whoever is at it already. */
function Practise({
  course,
  tune,
  busy,
  onGo,
  onStop,
}: {
  course: Course;
  tune: Tune;
  busy: boolean;
  onGo: () => void;
  onStop: () => void;
}) {
  const here = useHud((s) => s.practices.find((p) => isPracticeOf(p, course, tune)));
  const isOut = useHud((s) => s.room === "town");
  const others = here?.runners.filter((r) => r.id !== world.selfId).map((r) => r.name) ?? [];
  const isAt = here !== undefined && runnerIn(here, world.selfId) !== undefined;
  const isWithOthers = others.length > 0;
  return (
    <div className="slip-do">
      <button
        type="button"
        className="big"
        disabled={busy || !(isAt || isOut)}
        onClick={isAt ? onStop : onGo}
      >
        {isAt ? "Stop practising" : isWithOthers ? `Practise with ${whoSays(others)}` : "Practise"}
      </button>
      <p className="muted small">
        {isAt
          ? `You're at it now${isWithOthers ? `, with ${whoSays(others)}` : ""}. Anybody may join you.`
          : isOut
            ? "Straight to the start, on a clock of your own, as often as you like. No coins, and nobody waits."
            : "Go out into the town first: it is a drive."}
      </p>
    </div>
  );
}

/** A race on this course: who is in it, what is on them, and what there is to do about it. */
function RaceSlip({
  race,
  isElsewhere,
  busy,
  act,
  onAgain,
  onDone,
}: {
  race: Race;
  /** I'm in another. */
  isElsewhere: boolean;
  busy: boolean;
  act: (what: () => Promise<unknown>) => () => void;
  onAgain: () => void;
  onDone: () => void;
}) {
  const now = serverNow();
  const me = racerIn(race, world.selfId);
  const isOver = race.phase === "over";
  const bet = race.bets.find((b) => b.userId === world.selfId);
  const canBet = !me && !bet && takesBets(race, now);
  const [on, setOn] = useState<number | null>(null);
  const [amount, setAmount] = useState<number>(BETS[1]);
  const backed = race.racers.find((r) => r.id === on);
  const places = isOver ? (race.result?.places.flat() ?? []) : [];
  const where = (id: number) => [...live.cars.values()].find((c) => c.car.seats[0] === id);
  const lying = places.length > 0 ? places : standings(race, where).map((r) => r.id);
  const pot = potOf(race);
  const host = racerIn(race, race.by)?.name;
  return (
    <>
      <section className="sticker race-slip">
        <p className="sticker-head">
          <strong>{host ? `${host}'s race` : "A race"}</strong>
          <span>{stageOf(race, now)}</span>
        </p>
        {race.result?.calledOff && (
          <p className="slip-says">{race.result.calledOff} Everybody has their coins back.</p>
        )}
        <ol className="slip-racers">
          {lying.map((id, i) => {
            const r = racerIn(race, id)!;
            const won = takenBy(race, id);
            const says = (
              <>
                <b>{placeOf(race, id) ?? i + 1}</b>
                <Face userId={id} size={24} />
                <span>
                  {r.name}
                  {r.car && <small>{carModel(r.car)?.name}</small>}
                </span>
                <em>
                  {doneSays(r, isOver) ?? oddsOf(race, id)}
                  {won > 0 && <small>+{coins(won)}</small>}
                </em>
              </>
            );
            return (
              <li key={id}>
                {canBet ? (
                  <button type="button" aria-pressed={id === on} onClick={() => setOn(id === on ? null : id)}>
                    {says}
                  </button>
                ) : (
                  <div>{says}</div>
                )}
              </li>
            );
          })}
        </ol>
        {canBet && !backed && <p className="slip-says">Not driving? Pick whoever you'd put your coins on.</p>}
        {canBet && backed && (
          <Choice
            label={`On ${backed.name}`}
            value={amount}
            options={BETS.map((n) => [n, n] as const)}
            onChange={setAmount}
          />
        )}
        {bet && !isOver && (
          <p className="slip-says">
            You have {coins(bet.amount)} on {racerIn(race, bet.on)?.name}
            {oddsOf(race, bet.on) && `, at ${oddsOf(race, bet.on)} as it stands`}.
          </p>
        )}
        <p className="sticker-price">
          {pot > 0 ? coins(pot) : "Free"}{" "}
          <small>
            {pot > 0 ? SPLITS[race.split].toLowerCase() : "just for the time"} ·{" "}
            {TUNES[race.tune].name.toLowerCase()}
          </small>
        </p>
      </section>
      <div className="slip-do">
        {canBet && backed && (
          <button
            type="button"
            className="primary big"
            disabled={busy}
            onClick={act(() => conn.raceBet(race.id, backed.id, amount))}
          >
            Bet {coins(amount)} on {backed.name}
          </button>
        )}
        {race.phase === "open" && !me && !bet && !backed && (
          <button
            type="button"
            className="primary big"
            disabled={busy || isElsewhere}
            onClick={act(() => conn.raceEnter(race.id))}
          >
            {isElsewhere
              ? "You're in another race"
              : race.stake > 0
                ? `Enter for ${coins(race.stake)}`
                : "Enter"}
          </button>
        )}
        {race.phase === "open" && me && (
          <>
            {race.by === me.id && (
              <button
                type="button"
                className="primary big"
                disabled={busy || race.racers.length < fewest(race)}
                onClick={act(() => conn.raceStart(race.id))}
              >
                {race.racers.length < fewest(race) ? "Waiting for somebody to beat" : "To the grid"}
              </button>
            )}
            <button type="button" disabled={busy} onClick={act(() => conn.raceLeave(race.id))}>
              Pull out{race.stake > 0 && ", coins back"}
            </button>
          </>
        )}
        {isOver && (
          <>
            <button type="button" className="primary big" disabled={busy || isElsewhere} onClick={onAgain}>
              Same again{race.stake > 0 && ` for ${coins(race.stake)}`}
            </button>
            <button type="button" onClick={onDone}>
              On other terms
            </button>
          </>
        )}
      </div>
      {race.phase === "open" && me && (
        <p className="muted small">
          Be out in town when it goes. You race what you're in or on, a bycykel too, or your own if it is out;
          else there is a loaner.
        </p>
      )}
    </>
  );
}

/** The course's best times in such cars; mine too, if it is among them. */
function Book({ times, lay, tune }: { times: readonly RaceTime[] | null; lay: string; tune: Tune }) {
  const best = times?.filter((t) => t.lay === lay && t.tune === tune).slice(0, BOOK_ROWS);
  return (
    <section className="race-book">
      <h4>
        Best times <small>{TUNES[tune].name.toLowerCase()}</small>
      </h4>
      {best?.length === 0 && <p className="muted small">Nobody has been round yet. The first time stands.</p>}
      <ol>
        {best?.map((t, i) => (
          <li key={t.userId} className={t.userId === world.selfId ? "me" : undefined}>
            <b>{i + 1}</b>
            <span>
              {t.name} <small>{carModel(t.car)?.name}</small>
            </span>
            <em>{raceTime(t.ms)}</em>
          </li>
        ))}
      </ol>
    </section>
  );
}
