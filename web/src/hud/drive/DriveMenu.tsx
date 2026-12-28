/** Esc in a car: the town goes on, the car rolls to a stop. After the shooter's pause menu, which people know. */
import { type CarKind, iconOf, onTwoWheels } from "@tokenmaxxing/core/cars.ts";
import { useEffect, useRef, useState } from "react";
import { hintsOf } from "../../drive/keys.ts";
import { live, myCar } from "../../drive/live.ts";
import { getInOrOut, setCamera } from "../../drive/session.ts";
import { useDrive } from "../../drive/store.ts";
import { setSettings } from "../../game/jukebox.ts";
import { world } from "../../game/world.ts";
import { hud, useHud } from "../../store.ts";
import { Pills } from "../ui.tsx";
import { CarPicture } from "./CarPicture.tsx";
import { keysAlways } from "./settings.ts";

const CAMERAS = [
  ["0", "Behind"],
  ["1", "Further"],
  ["2", "Bonnet"],
  ["above", "From above"],
] as const;
/** On two wheels the same camera is the rider's own eyes. */
const RIDDEN_CAMERAS = CAMERAS.map(([key, name]) => [key, key === "2" ? "Your eyes" : name] as const);
const GOES: Record<CarKind, string> = {
  town: "back to its bay",
  own: "back to the garage",
  company: "home to the company",
};

export function DriveMenu() {
  const mode = useDrive((s) => s.mode);
  const isAlways = keysAlways.use();
  const juke = useHud((s) => s.jukeSettings);
  const [view, setView] = useState<(typeof CAMERAS)[number][0]>(
    live.view === "above" ? "above" : (String(live.distance) as "0" | "1" | "2"),
  );
  const on = useRef<HTMLButtonElement>(null);
  useEffect(() => on.current?.focus(), []);
  const car = myCar();
  if (!car) return null;
  const { model } = car;
  const isBike = onTwoWheels(model);
  const isPedalled = model.build === "bicycle";
  const it = isBike ? "on it" : "in it";
  const { kind, owner, paint, seats } = car.car;
  const others = seats.filter((s): s is number => s !== null && s !== world.selfId);
  const shut = () => hud.set({ panel: null });
  const nameOf = (id: number) => world.avatars.get(id)?.info.name ?? "somebody";
  const whose = {
    town: "The town's own, and free to borrow.",
    own: owner === world.selfId ? "Yours." : `${nameOf(owner)}'s. You are along for the ride.`,
    company: `${world.companies.get(owner)?.name ?? "The company"}'s, for everybody who works there.`,
  }[kind];
  return (
    <div className="fps-menu drive-menu" role="dialog" aria-modal="true" aria-label="Paused">
      <div className="fps-menu-main">
        <h2>{isPedalled ? "Feet off the pedals" : "Engine running"}</h2>
        <p className="muted small">
          {mode === "driver"
            ? `The town doesn't wait. The ${model.name} rolls to a stop by itself.`
            : `The town doesn't wait, and neither does whoever is ${isPedalled ? "pedalling" : "driving"}.`}
        </p>
        <button ref={on} type="button" className="primary big" onClick={shut}>
          ▶ {mode === "driver" && !isBike ? "Drive on" : "Ride on"}
        </button>
        <button type="button" onClick={() => hud.set({ panel: { kind: "map" } })}>
          🗺 Map
        </button>
        <button type="button" onClick={() => hud.set({ panel: { kind: "races" } })}>
          🏁 Street races
        </button>
        <button
          type="button"
          onClick={() => {
            shut();
            getInOrOut();
          }}
        >
          {isBike ? `${iconOf(model)} Get off here` : "🚪 Get out here"}
        </button>
        <button type="button" onClick={() => hud.set({ panel: { kind: "menu", isTown: true } })}>
          ☰ The town's menu
        </button>
        <dl>
          {hintsOf(mode === "driver", model).map(([keys, does]) => (
            <div key={does}>
              <dt>{keys}</dt>
              <dd>{does.charAt(0).toUpperCase() + does.slice(1)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="fps-menu-side">
        <section>
          <h3>How it looks and sounds</h3>
          <div className="fps-settings">
            <div className="drive-setting">
              Camera
              <Pills
                value={view}
                options={isBike ? RIDDEN_CAMERAS : CAMERAS}
                onChange={(v) => {
                  setView(v);
                  if (v === "above") setCamera("above", 0);
                  else setCamera("behind", Number(v) as 0 | 1 | 2);
                }}
              />
            </div>
            <label>
              Sound
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={juke.muted ? 0 : juke.volume}
                onChange={(e) => setSettings({ muted: false, volume: Number(e.target.value) })}
              />
              <output>{juke.muted ? "off" : `${Math.round(juke.volume * 100)}%`}</output>
            </label>
            <div className="drive-setting">
              Keys
              <Pills
                value={isAlways ? "always" : "moment"}
                options={[
                  ["moment", "For a moment"],
                  ["always", "Always"],
                ]}
                onChange={(v) => keysAlways.set(v === "always")}
              />
            </div>
          </div>
        </section>
        <section>
          <h3>This one</h3>
          <div className="drive-this">
            <CarPicture model={model} paint={paint} width={168} height={104} />
            <div>
              <strong>{model.name}</strong>
              <p>
                {whose}
                {others.length > 0 && ` ${others.map(nameOf).join(", ")} ${it} with you.`}
              </p>
              <p className="muted small">
                Leave it anywhere. With nobody {it} for a while, it goes{" "}
                {isPedalled ? "back to its rack" : GOES[kind]}.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
