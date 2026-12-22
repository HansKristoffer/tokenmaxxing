/** The pause menu: back in, what you carry, how it handles, and the way out. */

import { compact } from "@tokenmaxxing/core/format.ts";
import { BOSS_BACKSTAB, bossSays, bossShot } from "@tokenmaxxing/core/fps/breakout.ts";
import { GUN_IDS, GUNS, type GunId, gunItem } from "@tokenmaxxing/core/fps/guns.ts";
import { CAMO_ITEMS } from "@tokenmaxxing/core/locker.ts";
import { RAID_SHOTS_MOST } from "@tokenmaxxing/core/raid.ts";
import { RARITY_COLOR } from "@tokenmaxxing/core/rarity.ts";
import { itemById } from "@tokenmaxxing/core/shop.ts";
import { SHOPS } from "@tokenmaxxing/core/shoprooms.ts";
import { SKINS, type Skin, skinName } from "@tokenmaxxing/core/skins.ts";
import type { CSSProperties } from "react";
import {
  buyAtHatch,
  callBreakout,
  callRoyale,
  carry,
  dressed,
  leave,
  paint,
  resume,
} from "../../fps/session.ts";
import { CROSSHAIRS, FOV, fps, useFps } from "../../fps/store.ts";
import { useHud } from "../../store.ts";
import { isWorn, withItem } from "../lookOps.ts";
import { ItemImage, wear } from "../Shop.tsx";
import { Balance, useRun } from "../ui.tsx";
import { useGunPicture, useGunPictures } from "./pictures.ts";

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
  ["F", "Admire it"],
  ["Tab", "Scoreboard"],
  ["Enter", "Chat"],
  ["Esc", "This menu"],
];

export function FpsMenu() {
  const isShop = useFps((s) => s.atHatch || !s.alive);
  const nudged = useFps((s) => s.nudged);
  const isTaken = useFps((s) => s.royale !== null || s.breakout !== null);
  const boss = useHud((s) => s.raid?.boss);
  /** Something that begins when it is pressed, and is no use from behind a menu. */
  const call = (what: () => Promise<void>) => () => {
    void what();
    void resume();
  };
  return (
    <div className="fps-menu" role="dialog" aria-label={isShop ? "Arsenalet" : "Paused"}>
      <div className="fps-menu-main">
        <h2>{isShop ? "Arsenalet" : "Paused"}</h2>
        <p className="muted small">
          {isShop
            ? `${SHOPS.guns.keeperName}: "Make it quick. They can see you."`
            : "The others are not. Find a bush first next time."}
        </p>
        <button
          key={nudged}
          type="button"
          className={nudged ? "primary big nudge" : "primary big"}
          onClick={() => void resume()}
        >
          ▶ Back in {isShop && <kbd>E</kbd>}
        </button>
        {!isTaken && boss && (
          <button type="button" onClick={call(callBreakout)}>
            {boss.emoji} Let {boss.name} out
          </button>
        )}
        {!isTaken && (
          <button type="button" onClick={call(callRoyale)}>
            👑 Call a Battle Royale
          </button>
        )}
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
        <Guns isShop={isShop} />
        <Paint />
        {isShop ? <Clothes /> : <Settings />}
      </div>
    </div>
  );
}

/** One of each kind to carry: the long gun and the sidearm. */
function Guns({ isShop }: { isShop: boolean }) {
  const { error, run } = useRun();
  const wallet = useHud((s) => s.wallet);
  const atHatch = useFps((s) => s.atHatch);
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
      <h3>
        What you carry
        {isShop && wallet && <Balance balance={wallet.balance} />}
      </h3>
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
              disabled={!isMine && (!isShop || (wallet?.balance ?? 0) < GUNS[id].price)}
              title={GUNS[id].blurb}
              onClick={isMine ? () => pick(id) : run(() => buyAtHatch(itemById(gunItem(id))!))}
            >
              {pictures && <img src={pictures[id].color} alt="" />}
              <span>{GUNS[id].name}</span>
              {isMine ? (
                <small className="muted">{GUNS[id].nick}</small>
              ) : (
                <small className="price">🪙 {GUNS[id].price}</small>
              )}
            </button>
          );
        })}
      </div>
      {error && <p className="error small">{error}</p>}
      <p className="muted small">
        {atHatch
          ? "Yours at once, and for good. Ammunition is on the house."
          : isShop
            ? "In your hands when you get up."
            : "Another one is in your hands when you next come back, or at once at Arsenalet's hatch."}
      </p>
      <BossDamageTable />
    </section>
  );
}

function BossDamageTable() {
  const breakout = useFps((s) => s.breakout !== null);
  const damage = useFps((s) => s.bossDamage);
  const current = useFps((s) => s.gun);
  return (
    <details className="fps-damage-table" open={breakout}>
      <summary>Raid boss damage</summary>
      <table>
        <thead>
          <tr>
            <th>Weapon</th>
            <th>Body</th>
            <th>Head</th>
            {breakout && <th>You dealt</th>}
          </tr>
        </thead>
        <tbody>
          {GUN_IDS.map((id) => {
            const gun = GUNS[id];
            const dealt = damage[id];
            return (
              <tr key={id} className={id === current ? "current" : ""}>
                <th scope="row">{gun.name}</th>
                <td>{bossSays(bossShot(id, false))}</td>
                <td>{bossSays(bossShot(id, true))}</td>
                {breakout && <td>{dealt ? bossSays(dealt) : "–"}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="small muted">
        Close range, all pellets hitting. Damage can drop with distance. Knife from behind ×{BOSS_BACKSTAB}.
        It comes off the boss in the raid as well, up to {compact(RAID_SHOTS_MOST)} a day from each of you.
      </p>
    </details>
  );
}

/** The skins you own, for the guns in your hands: press one on, press it again off. */
function Paint() {
  const { error, run } = useRun();
  const owned = useFps((s) => s.ownedSkins);
  const slots = useFps((s) => s.slots);
  const mine = SKINS.filter((s) => owned.includes(s.index));
  // What you carry first; paint for a gun left at home is for another day.
  const shown = slots.flatMap((id) => mine.filter((s) => s.gun === id));
  return (
    <section>
      <h3>Paint</h3>
      {shown.length > 0 ? (
        <div className="fps-guns fps-skins">
          {shown.map((s) => (
            <SkinButton key={s.index} skin={s} run={run} />
          ))}
        </div>
      ) : (
        <p className="muted small">
          {mine.length > 0
            ? "None of yours is for these guns."
            : "The Ship It case inside Arsenalet has paint for guns."}
        </p>
      )}
      {error && <p className="error small">{error}</p>}
    </section>
  );
}
function SkinButton({ skin, run }: { skin: Skin; run: ReturnType<typeof useRun>["run"] }) {
  const skins = useFps((s) => s.skins);
  const picture = useGunPicture(skin.gun, skin.index);
  const isOn = skins[skin.gun] === skin.index;
  const { [skin.gun]: _, ...others } = skins;
  return (
    <button
      type="button"
      className={isOn ? "on" : ""}
      aria-pressed={isOn}
      title={skin.blurb}
      style={{ "--rarity": RARITY_COLOR[skin.rarity] } as CSSProperties}
      onClick={run(() => paint(isOn ? others : { ...others, [skin.gun]: skin.index }))}
    >
      {picture && <img src={picture.color} alt="" />}
      <span>{skinName(skin)}</span>
    </button>
  );
}

/** Camouflage, bought and put on in the same breath. */
function Clothes() {
  const { error, run } = useRun();
  const wallet = useHud((s) => s.wallet);
  const look = useHud((s) => s.me?.look);
  if (!wallet || !look) return null;
  return (
    <section>
      <h3>Camouflage</h3>
      <div className="fps-guns fps-camo">
        {CAMO_ITEMS.map((item) => {
          const isMine = wallet.owned.includes(item.id);
          const isOn = isWorn(item, look);
          return (
            <button
              key={item.id}
              type="button"
              className={isOn ? "on" : ""}
              aria-pressed={isOn}
              disabled={!isMine && wallet.balance < item.price}
              title={item.blurb}
              onClick={run(async () => {
                if (!isMine) await buyAtHatch(item);
                await wear(withItem(item, look, isMine ? !isOn : true));
                dressed();
              })}
            >
              <ItemImage item={item} look={look} />
              <span>{item.name}</span>
              {isMine ? (
                <small className="muted">{isOn ? "On" : "Yours"}</small>
              ) : (
                <small className="price">🪙 {item.price}</small>
              )}
            </button>
          );
        })}
      </div>
      {error && <p className="error small">{error}</p>}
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
