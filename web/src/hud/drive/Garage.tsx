/**
 * The garage: a car on a turntable, what it is good for on its window sticker, and the whole range along the foot. E
 * at its door opens it on the showroom, T in town on your own cars. What there is to do about a car is worked out in
 * `garage.ts`; the company's side is `CompanyCars.tsx`.
 */
import {
  byGarage,
  type CarModel,
  carItem,
  carModel,
  GARAGE_AT,
  PAINTS,
  TAKE_REACH,
} from "@tokenmaxxing/core/cars.ts";
import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { fleet } from "../../drive/fleet.ts";
import { townGround } from "../../drive/ground.ts";
import { takeCar } from "../../drive/session.ts";
import { drive } from "../../drive/store.ts";
import { walkTo } from "../../game/input.ts";
import { self, world } from "../../game/world.ts";
import { refreshWallet, town } from "../../net.ts";
import { type GarageTab, hud, useHud } from "../../store.ts";
import { coins } from "../format.ts";
import { Balance, Modal, Pills, useRun, useTicker } from "../ui.tsx";
import { CarPicture, Turntable } from "./CarPicture.tsx";
import { CompanyCars } from "./CompanyCars.tsx";
import {
  type Deal,
  dealFor,
  namesOf,
  ownedCars,
  RANGE,
  type Standing,
  seatsSay,
  shortOf,
  specsOf,
  versusOf,
} from "./garage.ts";
import { keepPaints, type Paints, paintOf, savedPaints } from "./paints.ts";
import { named, standsAt, whereabouts } from "./places.ts";

/** The road a car I took out would come to: the nearest to me, or the garage's own forecourt. */
function roadByMe(): string | null {
  const me = self();
  if (!me || world.room !== "town") return null;
  if (byGarage(me.x, me.y)) return "the forecourt";
  const { isRoad } = townGround();
  let best: string | null = null;
  let bestAt = TAKE_REACH;
  for (let dy = -TAKE_REACH; dy <= TAKE_REACH; dy++)
    for (let dx = -TAKE_REACH; dx <= TAKE_REACH; dx++) {
      const far = Math.hypot(dx, dy);
      const [x, y] = [me.x + dx + 0.5, me.y + dy + 0.5];
      if (far < bestAt && isRoad(x, y)) [best, bestAt] = [named(whereabouts(x, y)), far];
    }
  return best;
}

const nameOf = (id: number): string => world.avatars.get(id)?.info.name ?? "Somebody";

/** Where I stand, and my car that is out, as of now. */
function standingNow(owned: boolean, balance: number): Standing {
  const me = self();
  const out = [...fleet.values()].find((c) => c.kind === "own" && c.owner === world.selfId);
  const riders = out?.seats.filter((s): s is number => s !== null && s !== world.selfId) ?? [];
  return {
    owned,
    balance,
    me: world.room !== "town" ? "indoors" : drive.get().mode === "none" ? "afoot" : "driving",
    atGarage: world.room === "town" && me !== undefined && byGarage(me.x, me.y),
    road: roadByMe(),
    out: out ? { model: out.model, riders: riders.map(nameOf) } : null,
  };
}

export function Garage({ tab: first = "mine" }: { tab?: GarageTab }) {
  const wallet = useHud((s) => s.wallet);
  const company = useHud((s) => s.me?.company);
  const [tab, setTab] = useState<GarageTab>(first);
  const [picks, setPicks] = useState<Partial<Record<GarageTab, string>>>({});
  const [paints, setPaints] = useState(savedPaints);
  /** The car just bought: under its sheet, then standing there. */
  const [bought, setBought] = useState<{ id: string; isShown: boolean } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { error, busy, run } = useRun();
  // The cars and I move about behind the panel.
  useTicker(1000);
  useEffect(() => {
    void refreshWallet().catch(() => setFailed("The garage's books are somewhere. Try again in a moment."));
  }, []);

  const mine = ownedCars(wallet?.owned ?? []);
  const isCompany = tab === "company";
  const title = "🔧 The garage";
  const tabs = (
    <Pills
      value={tab}
      options={[
        ["mine", mine.length > 0 ? `My cars · ${mine.length}` : "My cars"],
        ["showroom", "Showroom"],
        ["company", "🏢 Company"],
      ]}
      onChange={(t) => {
        setTab(t);
        setBought(null);
      }}
    />
  );
  if (!wallet)
    return (
      <Modal title={title} tools={tabs} className="garage">
        <p className="garage-wait">{failed ?? "Rolling the door up…"}</p>
      </Modal>
    );

  const aside =
    isCompany && company ? (
      <>
        <span className="coin-chip">
          <strong>{coins(wallet.balance)}</strong> yours
        </span>
        <span className="coin-chip on">
          <strong>{coins(company.wallet)}</strong> {company.name}
        </span>
      </>
    ) : (
      <Balance balance={wallet.balance} />
    );
  const cars = tab === "mine" ? mine : RANGE;
  const model = cars.find((m) => m.id === picks[tab]) ?? (tab === "mine" ? mine.at(-1) : RANGE[0]);
  const pick = (id: string) => {
    setPicks({ ...picks, [tab]: id });
    setBought(null);
  };
  const paint = (id: string, to: number) => {
    const next = { ...paints, [id]: to };
    setPaints(next);
    keepPaints(next);
  };
  const shelf = (
    <Shelf
      cars={cars}
      picked={model}
      mine={mine}
      isMine={tab === "mine"}
      balance={wallet.balance}
      paints={paints}
      onPick={pick}
      onMore={() => setTab("showroom")}
    />
  );

  let body: React.ReactNode;
  if (isCompany) body = <CompanyCars />;
  else if (!model)
    body = (
      <>
        <NothingYet onLook={() => setTab("showroom")} />
        <Shelf
          cars={RANGE}
          mine={mine}
          isMine={false}
          balance={wallet.balance}
          paints={paints}
          onPick={(id) => {
            setPicks({ ...picks, showroom: id });
            setTab("showroom");
          }}
        />
      </>
    );
  else {
    const isOwned = mine.includes(model);
    const standing = standingNow(isOwned, wallet.balance);
    const isNew = bought?.id === model.id;
    const buy = run(async () => {
      hud.set({ wallet: await town.buy(carItem(model.id)) });
      setBought({ id: model.id, isShown: false });
    });
    const take = () => {
      hud.set({ panel: null });
      void takeCar(model.id, paintOf(model.id, paints));
    };
    body = (
      <>
        <div className="garage-floor">
          <div className="garage-stage">
            <Turntable
              model={model}
              paint={paintOf(model.id, paints)}
              isNew={isNew && !bought.isShown}
              onUnveiled={() => setBought((b) => b && { ...b, isShown: true })}
            />
            {(!isNew || bought.isShown) && (
              <div className="garage-name">
                <h3>{model.name}</h3>
                <p>{isNew ? "It's yours. Nobody else drives it, but anybody may ask." : model.blurb}</p>
              </div>
            )}
            {!isNew && <PaintRow value={paintOf(model.id, paints)} onChange={(p) => paint(model.id, p)} />}
            {isNew && bought.isShown && (
              <Yours road={standing.road} onTake={take} onLeave={() => setBought(null)} />
            )}
          </div>
          {!isNew && (
            <aside className="garage-side">
              <Sticker model={model} mine={mine} standing={standing} />
              <Do deal={dealFor(model, standing)} isBusy={busy} onBuy={buy} onTake={take} />
              {error && <p className="error">{error}</p>}
            </aside>
          )}
        </div>
        {shelf}
      </>
    );
  }
  return (
    <Modal title={title} tools={tabs} aside={aside} className={bought ? "garage revealing" : "garage"}>
      {body}
    </Modal>
  );
}

/** Left and right within a row of choices, and the focus goes along. */
function arrows(e: KeyboardEvent<HTMLElement>): void {
  const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!by) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const next = all[(all.indexOf(e.target as HTMLElement) + by + all.length) % all.length];
  e.preventDefault();
  next?.click();
  next?.focus();
}

function PaintRow({ value, onChange }: { value: number; onChange: (paint: number) => void }) {
  return (
    <div className="garage-paints">
      <p>
        Paint <strong>{PAINTS[value]!.name}</strong>
      </p>
      <div role="radiogroup" aria-label="Paint" onKeyDown={arrows}>
        {PAINTS.map((p, i) => (
          // biome-ignore lint/a11y/useSemanticElements: a swatch is a button that is one of ten
          <button
            key={p.name}
            type="button"
            role="radio"
            aria-checked={i === value}
            tabIndex={i === value ? 0 : -1}
            aria-label={p.name}
            title={p.name}
            style={{ "--paint": p.colour } as CSSProperties}
            onClick={() => onChange(i)}
          />
        ))}
      </div>
    </div>
  );
}

/** The sheet of paper in its window: four bars that all start at nothing, and the mark of the car you have now. */
function Sticker({
  model,
  mine,
  standing,
}: {
  model: CarModel;
  mine: readonly CarModel[];
  standing: Standing;
}) {
  const isOut = standing.out?.model === model.id;
  const versus = versusOf(mine, standing.out?.model ?? null);
  const car = isOut
    ? [...fleet.values()].find((c) => c.kind === "own" && c.owner === world.selfId)
    : undefined;
  return (
    <div className="sticker">
      <p className="sticker-head">
        <strong>{standing.owned ? "Yours" : "New"}</strong>
        <span>
          {RANGE.indexOf(model) + 1} of {RANGE.length}
        </span>
      </p>
      <dl className="specs">
        {specsOf(model, versus.model).map((s) => (
          <div key={s.name}>
            <dt>{s.name}</dt>
            <dd>{s.says}</dd>
            <dd
              className="spec-bar"
              style={{ "--share": `${s.share * 100}%` } as CSSProperties}
              aria-hidden="true"
            >
              {s.versus !== null && <i style={{ left: `${s.versus * 100}%` }} />}
            </dd>
          </div>
        ))}
        <div>
          <dt>Seats</dt>
          <dd>{seatsSay(model)}</dd>
          <dd className="spec-seats" aria-hidden="true">
            {Array.from({ length: model.seats }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a seat is its place
              <i key={i} />
            ))}
          </dd>
        </div>
      </dl>
      <p className="sticker-key">
        {versus.model.id !== model.id && (
          <>
            <i /> {versus.isMine ? `your ${namesOf(versus.model)[1]}` : "the town's own Corollama"}
          </>
        )}
      </p>
      {standing.owned ? (
        <p className="sticker-foot">
          {car ? (
            <>
              Out <strong>{standsAt(car.x, car.y)}</strong>
            </>
          ) : (
            "In the garage, warm and dry"
          )}
        </p>
      ) : (
        <p className="sticker-price">{coins(model.price)}</p>
      )}
    </div>
  );
}

const WAIT: Record<Extract<Deal, { does: "wait" }>["why"], string> = {
  indoors: "Cars don't do stairs. Go out into the town first.",
  driving: "Get out of this one first.",
  noRoad: "No road near you. Try out in the street, or at the garage.",
};

const SOLD_AT =
  "Cars don't do stairs. They are sold at the garage's door on Coast Road: go out into the town first.";

/** The one thing to do about it, and what comes of it. */
function Do({
  deal,
  isBusy,
  onBuy,
  onTake,
}: {
  deal: Deal;
  isBusy: boolean;
  onBuy: () => void;
  onTake: () => void;
}) {
  const big = (label: string, onClick?: () => void) => (
    <button type="button" className="primary big" disabled={!onClick || isBusy} onClick={onClick}>
      {label}
    </button>
  );
  const note = (text: string) => <p className="small muted">{text}</p>;
  switch (deal.does) {
    case "buy":
      return (
        <div className="garage-do">
          {big("Buy it", onBuy)}
          {note("Yours for good. It can't be traded, and it never needs petrol.")}
        </div>
      );
    case "walk":
      return (
        <div className="garage-do">
          {big("Walk me to the garage", () => {
            hud.set({ panel: null });
            walkTo(...GARAGE_AT);
          })}
          {note(
            "You can afford it. Cars are sold at the garage's door on Coast Road, so that somebody can wave.",
          )}
        </div>
      );
    case "save":
      return (
        <div className="garage-do">
          <p className="to-go" style={{ "--fill": `${deal.share * 100}%` } as CSSProperties}>
            <strong>{deal.coins.toLocaleString()}</strong> coins to go
          </p>
          {note("Quests pay every day, and so do tokens. Until then, the town's own cars are free.")}
        </div>
      );
    case "take":
      return (
        <div className="garage-do">
          {big("Take it out", onTake)}
          {note(
            `It comes to ${deal.road}, with you in it.${deal.home ? ` The ${namesOf(carModel(deal.home)!)[1]} goes home.` : ""}`,
          )}
        </div>
      );
    case "bring":
      return (
        <div className="garage-do">
          {big("Bring it here", onTake)}
          {note(
            deal.riders.length > 0
              ? `${deal.riders.join(" and ")} will have to get out.`
              : `It comes to ${deal.road}, with you in it.`,
          )}
          <button
            type="button"
            onClick={() => {
              const car = [...fleet.values()].find((c) => c.kind === "own" && c.owner === world.selfId);
              if (car)
                hud.set({
                  panel: { kind: "map", at: { name: carModel(car.model)!.name, x: car.x, y: car.y } },
                });
            }}
          >
            🗺 Show me where it is
          </button>
        </div>
      );
    case "wait":
      return (
        <div className="garage-do">
          {big(deal.to === "buy" ? "Buy it" : "Take it out")}
          {note(deal.to === "buy" && deal.why === "indoors" ? SOLD_AT : WAIT[deal.why])}
        </div>
      );
  }
}

/** The sheet is off: its name, bits of the sticker in the air, and one thing to do next. */
function Yours({ road, onTake, onLeave }: { road: string | null; onTake: () => void; onLeave: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <>
      <div className="garage-new">
        <button ref={ref} type="button" className="primary big" disabled={!road} onClick={onTake}>
          Take it for a spin
        </button>
        <button type="button" onClick={onLeave}>
          Leave it in the garage
        </button>
        <p className="small">{road ? `It comes to ${road}, with you in it.` : WAIT.noRoad}</p>
      </div>
      <div className="garage-bits" aria-hidden="true">
        {Array.from({ length: 34 }, (_, i) => (
          <i
            // biome-ignore lint/suspicious/noArrayIndexKey: they are thrown once
            key={i}
            style={
              {
                left: `${(i * 37) % 100}%`,
                top: `${8 + ((i * 53) % 62)}%`,
                background: PAINTS[(i * 3) % PAINTS.length]!.colour,
                rotate: `${(i * 47) % 90}deg`,
                "--late": `${(i * 29) % 260}ms`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </>
  );
}

/** Every car on the shelf, the cheapest first, each as big as it is beside the others. */
function Shelf({
  cars,
  picked,
  mine,
  isMine,
  balance,
  paints,
  onPick,
  onMore,
}: {
  cars: readonly CarModel[];
  picked?: CarModel;
  mine: readonly CarModel[];
  isMine: boolean;
  balance: number;
  paints: Paints;
  onPick: (id: string) => void;
  onMore?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = picked?.id;
  // Along the shelf only: `scrollIntoView` would push the whole panel down on a phone.
  useEffect(() => {
    const on = id === undefined ? null : ref.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (ref.current && on)
      ref.current.scrollLeft = on.offsetLeft - (ref.current.clientWidth - on.offsetWidth) / 2;
  }, [id]);
  const out = isMine
    ? [...fleet.values()].find((c) => c.kind === "own" && c.owner === world.selfId)?.model
    : null;
  return (
    <div
      ref={ref}
      className={isMine ? "range mine" : "range"}
      role="radiogroup"
      aria-label={isMine ? "My cars" : "The range"}
      onKeyDown={arrows}
    >
      {cars.map((m, i) => {
        const [badge, name] = namesOf(m);
        const isOwned = mine.includes(m);
        const isOn = m.id === id;
        const short = shortOf(m.price, balance);
        return (
          // biome-ignore lint/a11y/useSemanticElements: a car on the shelf is a button that is one of many
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={isOn}
            tabIndex={isOn || (id === undefined && i === 0) ? 0 : -1}
            className={short.coins > 0 && !isOwned ? "far" : undefined}
            onClick={() => onPick(m.id)}
          >
            <CarPicture model={m} paint={paintOf(m.id, paints)} width={94} height={58} />
            <small>{badge}</small>
            <b>{name}</b>
            {isOwned ? (
              <span className="tag">{isMine ? (out === m.id ? "📍 out" : "in") : "✓ yours"}</span>
            ) : (
              <span className="price">
                {coins(m.price)}
                {short.coins > 0 && <i style={{ "--fill": `${short.share * 100}%` } as CSSProperties} />}
              </span>
            )}
          </button>
        );
      })}
      {isMine && onMore && (
        <button type="button" className="empty-bay" onClick={onMore}>
          <b>Room for more</b>
          <small>See the showroom</small>
        </button>
      )}
    </div>
  );
}

function NothingYet({ onLook }: { onLook: () => void }) {
  const nearest = () => {
    const me = self();
    const free = [...fleet.values()].filter((c) => c.kind === "town" && c.seats.every((s) => s === null));
    const far = (c: { x: number; y: number }) => Math.hypot(c.x - (me?.x ?? 0), c.y - (me?.y ?? 0));
    const car = free.sort((a, b) => far(a) - far(b))[0];
    hud.set({ panel: { kind: "map", ...(car && { at: { name: "A town car", x: car.x, y: car.y } }) } });
  };
  return (
    <div className="garage-empty">
      <div className="empty-spot" aria-hidden="true">
        <span>YOUR CAR HERE</span>
      </div>
      <h3>An empty bay, with your name nearly on it</h3>
      <p>
        Until then the town has Corollamas standing about, free for anybody. They are all in Light mode. We're
        sorry about that.
      </p>
      <div className="row">
        <button type="button" className="primary big" onClick={onLook}>
          See the showroom
        </button>
        <button type="button" onClick={nearest}>
          🗺 Where is the nearest one?
        </button>
      </div>
    </div>
  );
}
