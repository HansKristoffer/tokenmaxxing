/** The company's side of the garage: its bays from above, where each car is, and the four the owner can order. */
import { byGarage, COMPANY_CARS } from "@tokenmaxxing/core/cars.ts";
import { kmhOf } from "@tokenmaxxing/core/drive.ts";
import { doorOf } from "@tokenmaxxing/core/maps.ts";
import { useState } from "react";
import { fleet } from "../../drive/fleet.ts";
import { self, world } from "../../game/world.ts";
import { town } from "../../net.ts";
import { hud, useHud } from "../../store.ts";
import { coins } from "../format.ts";
import { useRun } from "../ui.tsx";
import { CarPicture } from "./CarPicture.tsx";
import { Face } from "./Face.tsx";
import { type Bay, baysOf, FLEET, namesOf, shortOf } from "./garage.ts";
import { paintOf } from "./paints.ts";

/** Pixels to a tile in the bays: a van is as much bigger than a hatchback as it is on the road. */
const PER_TILE = 86;
const BAY = { width: 120, height: 322 } as const;

export function CompanyCars() {
  const co = useHud((s) => s.me?.company);
  const [picked, setPicked] = useState(FLEET[0]!.id);
  const [notice, setNotice] = useState<string | null>(null);
  const { error, busy, run } = useRun();
  if (!co) return <NoCompany />;
  const model = FLEET.find((m) => m.id === picked)!;
  const cars = [...fleet.values()].filter((c) => c.kind === "company" && c.owner === co.id);
  const bays = baysOf(co.cars, cars, doorOf(co.plot));
  const isFull = co.cars.length >= COMPANY_CARS;
  const owner = co.members.find((m) => m.isOwner);
  const me = self();
  const atDoor = world.room === "town" && me !== undefined && byGarage(me.x, me.y);
  const short = shortOf(model.price, co.wallet);
  const order = run(async () => {
    setNotice(null);
    const r = await town.buyCompanyCar(model.id);
    setNotice(r.notice);
    hud.set((s) => ({ me: s.me && { ...s.me, company: r.company } }));
  });
  let line = "It is parked by the house, in whatever colour the dealer had.";
  if (isFull) line = "Every bay is taken.";
  else if (short.coins > 0) line = `The company wallet is ${coins(short.coins)} short.`;
  else if (!atDoor) line = "Orders are taken at the garage's door on Coast Road.";
  return (
    <div className="company-cars">
      <div className="car-park">
        <p className="car-park-head">
          <strong>{co.name}'s cars</strong> {co.cars.length} of {COMPANY_CARS} bays taken
        </p>
        <ol>
          {bays.map((bay, i) => (
            <InBay
              // biome-ignore lint/suspicious/noArrayIndexKey: a bay is its place
              key={i}
              bay={bay}
              n={i + 1}
              next={co.isOwner && !bay && i === co.cars.length ? model.id : null}
            />
          ))}
        </ol>
        <p className="small muted">
          Everybody in {co.name} may drive these. Left alone for five minutes they come home by themselves,
          which is more than can be said for the standup.
        </p>
      </div>
      <aside className="garage-side">
        <div className="sticker order">
          <p className="sticker-head">
            <strong>To order</strong>
            <span>from the company wallet</span>
          </p>
          <div role="radiogroup" aria-label="Company cars">
            {FLEET.map((m) => (
              // biome-ignore lint/a11y/useSemanticElements: a row that is one of four, with a picture in it
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={m.id === model.id}
                onClick={() => setPicked(m.id)}
              >
                <CarPicture model={m} paint={paintOf(m.id, {})} width={92} height={56} />
                <span>
                  <small>{namesOf(m)[0]}</small>
                  <b>{namesOf(m)[1]}</b>
                  <small>
                    {m.seats} seats, {kmhOf(m.top)} km/h
                  </small>
                </span>
                <span className="order-price">{coins(m.price)}</span>
              </button>
            ))}
          </div>
          <p className="order-line">{model.blurb}</p>
        </div>
        <div className="garage-do">
          {co.isOwner ? (
            <>
              <button
                type="button"
                className="primary big"
                disabled={isFull || short.coins > 0 || !atDoor || busy}
                onClick={order}
              >
                Order the {namesOf(model)[1]}
              </button>
              <p className="small muted" role="status">
                {notice ?? line}
              </p>
            </>
          ) : (
            owner && (
              <p className="ask-owner">
                <Face userId={owner.userId} size={36} />
                <span>
                  <strong>{owner.name} orders the cars</strong>
                  {owner.name} owns {co.name}. Bring coffee and a business case.
                </span>
              </p>
            )
          )}
          {error && <p className="error">{error}</p>}
        </div>
      </aside>
    </div>
  );
}

function InBay({ bay, n, next }: { bay: Bay | null; n: number; next: string | null }) {
  const coming = FLEET.find((m) => m.id === next);
  const outline = (m: { length: number; width: number }, says: string) => (
    <span className="bay-out" style={{ width: m.width * PER_TILE, height: m.length * PER_TILE }}>
      {says}
    </span>
  );
  return (
    <li className={coming ? "next" : undefined}>
      <span className="bay">
        <span className="bay-n" aria-hidden="true">
          {n}
        </span>
        {bay?.isHome && <CarPicture model={bay.model} paint={bay.paint} {...BAY} perTile={PER_TILE} />}
        {bay && !bay.isHome && outline(bay.model, "out")}
        {coming && outline(coming, `the ${namesOf(coming)[1]} goes here`)}
      </span>
      {bay ? (
        <span className="bay-says">
          <b>{namesOf(bay.model)[1]}</b>
          <span>{bay.where ?? "somewhere in town"}</span>
          {bay.riders.length > 0 && (
            <span className="bay-who">
              {bay.riders.slice(0, 4).map((id) => (
                <Face key={id} userId={id} size={20} />
              ))}
              {bay.riders.length === 1 && (world.avatars.get(bay.riders[0]!)?.info.name ?? "")}
            </span>
          )}
          {bay.at && (
            <button
              type="button"
              className="link"
              onClick={() => hud.set({ panel: { kind: "map", at: { name: bay.model.name, ...bay.at! } } })}
            >
              Show me
            </button>
          )}
        </span>
      ) : (
        <span className="bay-says muted">empty</span>
      )}
    </li>
  );
}

function NoCompany() {
  return (
    <div className="garage-empty">
      <div className="empty-spot" aria-hidden="true">
        <span>RESERVED</span>
      </div>
      <h3>Company cars come with a company</h3>
      <p>Anybody who works there may drive them. That is most of the reason people take a job.</p>
      <div className="row">
        <button type="button" className="primary big" onClick={() => hud.set({ panel: { kind: "company" } })}>
          🏢 Find a company, or start one
        </button>
      </div>
    </div>
  );
}
