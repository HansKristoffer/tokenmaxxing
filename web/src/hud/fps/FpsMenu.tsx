/** The pause menu: back in, what you carry, how it handles, and the way out. */
import { GUN_IDS, GUNS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { carry, leave, resume } from "../../fps/session.ts";
import { CROSSHAIRS, FOV, fps, useFps } from "../../fps/store.ts";
import { useGunPictures } from "./pictures.ts";

const KEYS: [string, string][] = [
  ["W A S D", "Move"],
  ["Mouse", "Look, shoot"],
  ["Right button", "Aim"],
  ["Shift", "Sprint"],
  ["Space", "Jump"],
  ["C", "Duck"],
  ["R", "Reload"],
  ["1 2 3, wheel", "Switch gun"],
  ["Q", "The last one"],
  ["Tab", "Scoreboard"],
  ["Enter", "Chat"],
  ["Esc", "This menu"],
];

export function FpsMenu() {
  return (
    <div className="fps-menu" role="dialog" aria-label="Paused">
      <div className="fps-menu-main">
        <h2>Paused</h2>
        <p className="muted small">The others are not. Find a bush first next time.</p>
        <button type="button" className="primary big" onClick={() => void resume()}>
          ▶ Back in
        </button>
        <button type="button" onClick={leave}>
          Leave the fight
        </button>
        <dl>
          {KEYS.map(([key, what]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="fps-menu-side">
        <Guns />
        <Settings />
      </div>
    </div>
  );
}

/** One of each kind to carry: the long gun and the sidearm. */
function Guns() {
  const owned = useFps((s) => s.owned);
  const slots = useFps((s) => s.slots);
  const pictures = useGunPictures();
  const pick = (id: GunId) => {
    const { slot } = GUNS[id];
    const others = slots.filter((g): g is GunId => g !== null && GUNS[g].slot !== slot);
    void carry([id, ...others]);
  };
  return (
    <section>
      <h3>What you carry</h3>
      <div className="fps-guns">
        {GUN_IDS.filter((id) => GUNS[id].slot !== 2).map((id) => {
          const isMine = owned.includes(id);
          const isOn = slots.includes(id);
          return (
            <button
              key={id}
              type="button"
              className={isOn ? "on" : ""}
              aria-pressed={isOn}
              disabled={!isMine}
              title={GUNS[id].blurb}
              onClick={() => pick(id)}
            >
              {pictures && <img src={pictures[id].color} alt="" />}
              <span>{GUNS[id].name}</span>
              <small className="muted">{GUNS[id].nick}</small>
            </button>
          );
        })}
      </div>
      <p className="muted small">You get the new one when you next come back.</p>
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  show,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  show: string;
  onChange: (n: number) => void;
}) {
  return (
    <label>
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output>{show}</output>
    </label>
  );
}

function Settings() {
  const s = useFps((f) => f.settings);
  return (
    <section className="fps-settings">
      <h3>How it handles</h3>
      <Slider
        label="Mouse"
        value={s.sensitivity}
        min={0.1}
        max={4}
        step={0.05}
        show={s.sensitivity.toFixed(2)}
        onChange={(sensitivity) => fps.settings({ sensitivity })}
      />
      <Slider
        label="Field of view"
        value={s.fov}
        min={FOV.min}
        max={FOV.max}
        step={1}
        show={`${s.fov}°`}
        onChange={(fov) => fps.settings({ fov })}
      />
      <Slider
        label="Sound"
        value={s.volume}
        min={0}
        max={1}
        step={0.05}
        show={`${Math.round(s.volume * 100)}%`}
        onChange={(volume) => fps.settings({ volume })}
      />
      <label>
        <span>Aiming</span>
        <select
          value={s.holdAim ? "hold" : "press"}
          onChange={(e) => fps.settings({ holdAim: e.target.value === "hold" })}
        >
          <option value="hold">Hold the button</option>
          <option value="press">Press for in, again for out</option>
        </select>
      </label>
      <label>
        <span>Up is down</span>
        <input
          type="checkbox"
          checked={s.invertY}
          onChange={(e) => fps.settings({ invertY: e.target.checked })}
        />
      </label>
      <fieldset>
        <legend>Crosshair</legend>
        {CROSSHAIRS.map((c) => (
          <button
            key={c}
            type="button"
            className={c === s.crosshair ? "dot on" : "dot"}
            aria-label={`Crosshair ${c}`}
            aria-pressed={c === s.crosshair}
            style={{ background: c }}
            onClick={() => fps.settings({ crosshair: c })}
          />
        ))}
      </fieldset>
    </section>
  );
}
