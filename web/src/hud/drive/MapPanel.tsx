/**
 * M: the whole island on one sheet, its streets by name, your things and the people you work with on it, and the way
 * to wherever you point: walked at once on foot, shown in gold from a car. The list beside it does all of it from the
 * keyboard. What is where, and what a click is on, is `places.ts`.
 */
import { carModel, iconOf, onTwoWheels, PAINTS } from "@tokenmaxxing/core/cars.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { CAR_PARKS, HALL, TOWNHOUSES } from "@tokenmaxxing/core/old-town.ts";
import { mapOf, route, WALK_STEP_MS } from "@tokenmaxxing/core/world.ts";
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fleet } from "../../drive/fleet.ts";
import { live, myCar } from "../../drive/live.ts";
import { metresOf } from "../../drive/route.ts";
import { useDrive } from "../../drive/store.ts";
import { buildings, companyOnPlot, doorOf } from "../../game/houses.ts";
import { walkTo } from "../../game/input.ts";
import { drawPos, self, world } from "../../game/world.ts";
import { hud, useHud } from "../../store.ts";
import { Modal, useTicker } from "../ui.tsx";
import { Face } from "./Face.tsx";
import {
  find,
  type Label,
  type Lodge,
  layLabels,
  lineAt,
  PLACES,
  type Place,
  SIGHTS,
  type Somebody,
  targetAt,
  whereabouts,
} from "./places.ts";
import { roofsNow } from "./roofs.ts";
import { paintCar, paintPerson, paintWay, townPicture } from "./townmap.ts";
import { clearWay, showWay, useWay, wayBetween } from "./way.ts";

/** Pixels to a tile of the picture itself: sharp on a screen of twice as many. */
const PICTURE = 16;
/** Below this many pixels to a tile only the roads and the quarters are named. */
const NAMED_FROM = 5.4;

const time = (ms: number): string =>
  ms < 55_000 ? `${Math.max(5, Math.round(ms / 5000) * 5)} s` : `${Math.round(ms / 60_000)} min`;

/** Where one walks to for a place: in at its door, else the nearest ground to it. */
function wayIn(map: GameMap, to: Place): [number, number] | null {
  const [x, y] = [Math.floor(to.x), Math.floor(to.y)];
  const door = doorOf(map, x, y);
  if (door) return door;
  // The garage's own door is no way in, but E on it opens the garage.
  if (to.id === "garage" || map.walkable(x, y)) return [x, y];
  for (let r = 1; r <= 7; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && map.walkable(x + dx, y + dy))
          return [x + dx, y + dy];
  return null;
}

/** What stands for whatever is parked at a spot somebody asked to be shown. */
function iconAt(x: number, y: number): string {
  const model = carModel([...fleet.values()].find((c) => c.x === x && c.y === y)?.model);
  return model ? iconOf(model) : "🚗";
}

export function MapPanel({ at }: { at?: { name: string; x: number; y: number } }) {
  const map = mapOf("town");
  const companies = useHud((s) => s.companies);
  const mine = useHud((s) => s.me?.company);
  const isDriving = useDrive((s) => s.mode !== "none");
  const guide = useWay();
  const [picked, setPicked] = useState<Place | null>(
    at ? { id: "car", icon: iconAt(at.x, at.y), line: lineAt(at.x, at.y), ...at } : null,
  );
  const [asked, setAsked] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  useTicker(700);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the town grows with its companies
  const houses = useMemo(
    () =>
      buildings(map).flatMap((b): Lodge[] => {
        const co = b.plot === null ? null : companyOnPlot(b.plot);
        return co ? [{ id: co.id, name: co.name, x: b.x, y: b.y, w: b.w, h: b.h }] : [];
      }),
    [map, companies],
  );
  const now = performance.now();
  const inTown = world.room === "town";
  const people: Somebody[] = inTown
    ? [...world.avatars.values()]
        .filter((a) => a.info.id !== world.selfId && a.state !== "drive")
        .map((a) => {
          const p = drawPos(a, now);
          return { id: a.info.id, name: a.info.name, x: p.x + 0.5, y: p.y + 0.5 };
        })
    : [];
  const mates = people.filter((p) => mine?.members.some((m) => m.userId === p.id));
  const home = houses.find((h) => h.id === mine?.id);
  const car = [...fleet.values()].find((c) => c.kind === "own" && c.owner === world.selfId);
  const model = carModel(car?.model);
  const icon = model ? iconOf(model) : "🚗";
  const me = isDriving ? myCar() : inTown ? self() : undefined;
  const here = me ? { x: me.x + (isDriving ? 0 : 0.5), y: me.y + (isDriving ? 0 : 0.5) } : null;

  const go = (to: Place) => {
    setProblem(null);
    if (isDriving) {
      if (showWay(to)) return hud.set({ panel: null });
      const isThin = onTwoWheels(myCar()?.model ?? { build: "sedan" });
      return setProblem(
        isThin
          ? "No road goes there. You'll fit through the lanes, but you're on your own."
          : "No road goes there. That one is for feet.",
      );
    }
    const tile = wayIn(map, to);
    if (!tile) return setProblem("There is no way to walk there.");
    hud.set({ panel: null });
    walkTo(...tile);
  };
  const found = asked.trim() ? find(asked, people) : null;
  const choose = (p: Place) => {
    setPicked(p);
    setProblem(null);
  };
  const row = (p: Place, says?: string) => (
    <li key={p.id}>
      <button
        type="button"
        aria-pressed={p.id === picked?.id}
        onClick={() => choose(p)}
        onDoubleClick={() => go(p)}
      >
        {p.id.startsWith("person:") ? (
          <Face userId={Number(p.id.slice(7))} size={20} />
        ) : (
          <span aria-hidden="true">{p.icon}</span>
        )}{" "}
        {p.name}
        <small>{says ?? (here ? `${metresOf(Math.hypot(p.x - here.x, p.y - here.y))} m` : "")}</small>
      </button>
    </li>
  );
  const personAt = (p: Somebody): Place => targetAt(p.x, p.y, { people: [p] });

  return (
    <Modal
      title="🗺 The town and what is round it"
      className="town-map"
      aside={
        <span className="small muted">Click a place to {isDriving ? "be shown the way" : "walk there"}</span>
      }
    >
      <div className="town-map-body">
        <Sheet
          map={map}
          houses={houses}
          people={people}
          mates={mates}
          home={home}
          car={car && !isDriving ? { x: car.x, y: car.y, paint: car.paint, icon } : null}
          here={here ? { ...here, a: isDriving ? myCar()!.a : null } : null}
          way={isDriving ? (guide?.rest.points ?? []) : []}
          picked={picked}
          onPick={(x, y, reach) => choose(targetAt(x, y, { people, houses }, reach))}
        >
          {picked && (
            <Card
              to={picked}
              map={map}
              from={here}
              isDriving={isDriving}
              problem={problem}
              onGo={() => go(picked)}
            />
          )}
        </Sheet>
        <nav className="map-side" aria-label="Places">
          <input
            type="search"
            placeholder="Find a street or a name"
            aria-label="Find a street or a name"
            value={asked}
            onChange={(e) => setAsked(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !found?.[0]) return;
              e.preventDefault();
              choose(found[0]);
            }}
          />
          {found ? (
            <>
              <h3>{found.length > 0 ? "Found" : "Nothing by that name"}</h3>
              <ul>{found.map((p) => row(p))}</ul>
            </>
          ) : (
            <>
              {guide && isDriving && (
                <>
                  <h3>On your way</h3>
                  <ul>
                    {row(guide.to, `${metresOf(guide.rest.length)} m`)}
                    <li>
                      <button type="button" onClick={clearWay}>
                        <span aria-hidden="true">✕</span> Never mind
                      </button>
                    </li>
                  </ul>
                </>
              )}
              <h3>Where to?</h3>
              <ul>{PLACES.map((p) => row(p))}</ul>
              {(home || (car && !isDriving)) && (
                <>
                  <h3>Yours</h3>
                  <ul>
                    {home && row(targetAt(home.x + home.w / 2, home.y + home.h / 2, { houses, pins: [] }))}
                    {car &&
                      !isDriving &&
                      row({
                        id: "car",
                        icon,
                        name: model?.name ?? "My car",
                        x: car.x,
                        y: car.y,
                        line: lineAt(car.x, car.y),
                      })}
                  </ul>
                </>
              )}
              {mates.length > 0 && (
                <>
                  <h3>People you work with</h3>
                  <ul>{mates.map((p) => row(personAt(p), whereabouts(p.x, p.y)))}</ul>
                </>
              )}
              <dl className="map-key">
                <div>
                  <dt>
                    <i className="mine" />
                  </dt>
                  <dd>your company</dd>
                </div>
                <div>
                  <dt>
                    <i />
                  </dt>
                  <dd>everybody else's</dd>
                </div>
                <div>
                  <dt>
                    <i className="p">P</i>
                  </dt>
                  <dd>room to park</dd>
                </div>
              </dl>
            </>
          )}
        </nav>
      </div>
    </Modal>
  );
}

/** What was picked, and how far it is. */
function Card({
  to,
  map,
  from,
  isDriving,
  problem,
  onGo,
}: {
  to: Place;
  map: GameMap;
  from: { x: number; y: number } | null;
  isDriving: boolean;
  problem: string | null;
  onGo: () => void;
}) {
  // Worked out as it is picked, not as I walk on behind the panel.
  // biome-ignore lint/correctness/useExhaustiveDependencies: from where I stood when I picked it
  const far = useMemo(() => {
    if (!from) return null;
    if (isDriving) {
      const way = wayBetween([from.x, from.y], [to.x, to.y]);
      return way && `${metresOf(way.length)} m`;
    }
    const tile = wayIn(map, to);
    const steps =
      tile && route(map, [Math.floor(from.x), Math.floor(from.y)], tile, undefined, { diagonals: true });
    return steps && time(steps.length * WALK_STEP_MS);
  }, [to, map, isDriving]);
  // On whichever side of the place there is more of the sheet.
  const [u, v] = [(to.x - map.x0) / map.width, (to.y - map.y0) / map.height];
  const place: CSSProperties = {
    ...(u > 0.5 ? { right: `calc(${(1 - u) * 100}% + 26px)` } : { left: `calc(${u * 100}% + 26px)` }),
    ...(v > 0.8 ? { bottom: `calc(${(1 - v) * 100}% - 20px)` } : { top: `calc(${v * 100}% - 20px)` }),
  };
  return (
    <div className="map-card" style={place} role="status">
      <b>
        {to.icon} {to.name}
      </b>
      {to.line && <p>{to.line}</p>}
      {from ? (
        <button type="button" className="primary" disabled={!far} onClick={onGo}>
          {isDriving ? "Show me the way" : "Walk there"}
          {far && ` · ${far}`}
        </button>
      ) : (
        <p className="small">You're indoors. Go out into the town, and it will show you the way.</p>
      )}
      {(problem ?? (from && !far)) && (
        <p className="small">
          {problem ?? (isDriving ? "No road goes there from here." : "There is no way to walk there.")}
        </p>
      )}
    </div>
  );
}

/** The sheet itself: the picture, the names on it, and on top what moves. */
function Sheet({
  map,
  houses,
  people,
  mates,
  home,
  car,
  here,
  way,
  picked,
  onPick,
  children,
}: {
  map: GameMap;
  houses: readonly Lodge[];
  people: readonly Somebody[];
  mates: readonly Somebody[];
  home: Lodge | undefined;
  car: { x: number; y: number; paint: number; icon: string } | null;
  here: { x: number; y: number; a: number | null } | null;
  way: readonly (readonly [number, number])[];
  picked: Place | null;
  onPick: (x: number, y: number, reach: number) => void;
  children?: React.ReactNode;
}) {
  const under = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(7.7);
  const roofs = roofsNow(map);
  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => el.clientWidth > 0 && setScale(el.clientWidth / map.width));
    watch.observe(el);
    return () => watch.disconnect();
  }, [map]);
  // A phone sees a piece of it at a time: the piece I am in first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: as it opens, and not again as I move
  useLayoutEffect(() => {
    const box = sheet.current?.parentElement;
    const at = picked ?? here;
    if (!box || !sheet.current || !at) return;
    const k = sheet.current.clientWidth / map.width;
    box.scrollTo((at.x - map.x0) * k - box.clientWidth / 2, (at.y - map.y0) * k - box.clientHeight / 2);
  }, []);
  useEffect(() => {
    const c = under.current;
    if (!c) return;
    const picture = townPicture(map, roofs, PICTURE);
    Object.assign(c, { width: picture.width, height: picture.height });
    c.getContext("2d")?.drawImage(picture, 0, 0);
  }, [map, roofs]);
  useEffect(() => {
    const c = over.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const k = scale * Math.min(2, window.devicePixelRatio || 1);
    Object.assign(c, { width: map.width * k, height: map.height * k });
    g.scale(k, k);
    g.translate(-map.x0, -map.y0);
    paintWay(g, way, 0.95);
    for (const o of live.cars.values())
      if (!o.mine)
        paintCar(g, o.x, o.y, o.a, (PAINTS[o.car.paint] ?? PAINTS[0]).colour, 0.75, onTwoWheels(o.model));
    for (const p of people) paintPerson(g, p.x, p.y, false, 0.75);
  });
  const labels = useMemo(() => {
    const pin = (p: Place) => ({
      x0: p.x - 11 / scale,
      y0: p.y - 11 / scale,
      x1: p.x + 11 / scale,
      y1: p.y + 11 / scale,
    });
    const box = (h: { x: number; y: number; w: number; h: number }) => ({
      x0: h.x,
      y0: h.y,
      x1: h.x + h.w,
      y1: h.y + h.h,
    });
    return layLabels(
      scale,
      [...TOWNHOUSES, HALL, ...houses].map(box),
      [...PLACES, ...SIGHTS].filter((p) => !isQuarter(p)).map(pin),
    ).filter((l) => scale >= NAMED_FROM || l.kind === "road" || l.kind === "quarter");
  }, [scale, houses]);
  const at = (x: number, y: number): CSSProperties => ({
    left: `${((x - map.x0) / map.width) * 100}%`,
    top: `${((y - map.y0) / map.height) * 100}%`,
  });
  return (
    <div className="sheet-scroll">
      <div ref={sheet} className="sheet" style={{ aspectRatio: `${map.width} / ${map.height}` }}>
        <canvas ref={under} />
        <canvas
          ref={over}
          aria-label="Map of the town"
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            onPick(
              map.x0 + ((e.clientX - box.left) / box.width) * map.width,
              map.y0 + ((e.clientY - box.top) / box.height) * map.height,
              14 / scale,
            );
          }}
        />
        {labels.map((l) => (
          <span key={l.name} className={labelClass(l)} style={at(l.x, l.y)}>
            {l.name}
          </span>
        ))}
        {CAR_PARKS.map(({ name, box }) => (
          <span
            key={name}
            className="map-label parking"
            style={at((box[0] + box[2] + 1) / 2, (box[1] + box[3] + 1) / 2)}
          >
            P
          </span>
        ))}
        {[...PLACES, ...SIGHTS]
          .filter((p) => !isQuarter(p))
          .map((p) => (
            <span key={p.id} className={p.id === picked?.id ? "map-pin on" : "map-pin"} style={at(p.x, p.y)}>
              {p.icon}
            </span>
          ))}
        {home && (
          <span className="map-flag" style={at(home.x + home.w / 2, home.y + home.h)}>
            {home.name}
          </span>
        )}
        {car && (
          <span
            className="map-car"
            style={
              { ...at(car.x, car.y), "--paint": (PAINTS[car.paint] ?? PAINTS[0]).colour } as CSSProperties
            }
          >
            {car.icon}
            <small>yours</small>
          </span>
        )}
        {mates.map((p) => (
          <span key={p.id} className="map-face" style={at(p.x, p.y)}>
            <Face userId={p.id} size={20} />
            <small>{p.name}</small>
          </span>
        ))}
        {picked && !PINNED.has(picked.id) && picked.id !== "car" && (
          <span className="map-spot" style={at(picked.x, picked.y)} />
        )}
        {here && <Here at={at(here.x, here.y)} a={here.a} />}
        <span className="compass" aria-hidden="true">
          <b>N</b>
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="21" />
            <path className="n" d="M24 5 29 24H19Z" />
            <path className="s" d="M24 43 19 24H29Z" />
          </svg>
        </span>
        {children}
      </div>
    </div>
  );
}

const PINNED = new Set([...PLACES, ...SIGHTS].map((p) => p.id));
/** The quarters are written across, not pinned. */
const isQuarter = (p: Place): boolean => p.id === "lille-by" || p.id === "nusantara-mini";
const labelClass = (l: Label): string => `map-label ${l.kind}${l.up ? " up" : ""}${l.tight ? " tight" : ""}`;

/** Me: an arrow the way the car points, or a dot on foot. */
function Here({ at, a }: { at: CSSProperties; a: number | null }) {
  return (
    <span className="map-me" style={at} role="img" aria-label="You">
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        style={{ rotate: a === null ? undefined : `${a + Math.PI / 2}rad` }}
      >
        {a === null ? <circle cx="12" cy="12" r="7" /> : <path d="M12 2 20 21 12 16.5 4 21Z" />}
      </svg>
    </span>
  );
}
