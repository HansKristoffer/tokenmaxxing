import { CAR_MODELS } from "@tokenmaxxing/core/cars.ts";
import { casesOfShop } from "@tokenmaxxing/core/cases.ts";
import { ON_SALE, onSale } from "@tokenmaxxing/core/costumes.ts";
import { danceAt } from "@tokenmaxxing/core/dances.ts";
import { editionById } from "@tokenmaxxing/core/editions.ts";
import { GUN_IDS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { dateLabel, HOLIDAYS } from "@tokenmaxxing/core/holidays.ts";
import { STALLS } from "@tokenmaxxing/core/julemarked.ts";
import { type ShopStallId, STALL_HELLO, STALL_TABS } from "@tokenmaxxing/core/julemarked-shop.ts";
import { MAPS } from "@tokenmaxxing/core/maps.ts";
import { pieceOf, withPieces } from "@tokenmaxxing/core/office.ts";
import { petOutfit } from "@tokenmaxxing/core/pets.ts";
import { posterOf } from "@tokenmaxxing/core/posters.ts";
import { ITEMS, type Item, type MerchKind } from "@tokenmaxxing/core/shop.ts";
import { greeting } from "@tokenmaxxing/core/shopkeepers.ts";
import { SHOP_TABS, SHOPS, type ShopId, shopOfRoom } from "@tokenmaxxing/core/shoprooms.ts";
import { SKINS } from "@tokenmaxxing/core/skins.ts";
import type { Look } from "@tokenmaxxing/core/world.ts";
import { type ReactNode, useEffect, useState } from "react";
import { itemFrame } from "../art/characters.ts";
import { posterSprite } from "../art/furniture-posters.ts";
import { goneCompany } from "../art/merch.ts";
import { objectAt } from "../art/objects.ts";
import { C } from "../art/palette.ts";
import { petFrame } from "../art/pets.ts";
import { errorText } from "../errors.ts";
import { refreshMe, refreshWallet, town } from "../net.ts";
import { wornFocus } from "../render3d/icon-key.ts";
import type { IconSpec } from "../render3d/icons.ts";
import { hud, type ShopPageTab, useHud } from "../store.ts";
import { CompanyOrder } from "./CompanyShop.tsx";
import { CarPicture } from "./drive/CarPicture.tsx";
import { paintOf } from "./drive/paints.ts";
import { coins } from "./format.ts";
import { useGunPicture } from "./fps/pictures.ts";
import { ItemIcon } from "./ItemIcon.tsx";
import { ItemTag } from "./ItemTag.tsx";
import { lootLine, rarityClass } from "./Loot.tsx";
import { isWorn, withItem } from "./lookOps.ts";
import { DecorGoods, DeskGoods } from "./RoomGoods.tsx";
import { ShopDirectory } from "./ShopDirectory.tsx";
import { AvatarImage, Balance, Modal, Pills, Pixels, useRun } from "./ui.tsx";

const TABS = [
  ["outfit", "Clothes"],
  ["glasses", "Face"],
  ["hat", "Hats"],
  ["held", "In hand"],
  ["back", "On back"],
  ["pet", "Pets"],
  ["petwear", "Pet gear"],
  ["dance", "Dances"],
  ["furniture", "Furniture"],
  ["decor", "Wallpaper, floors & space"],
  ["desk", "Monitors"],
  ["gun", "Guns"],
  ["camo", "Camouflage"],
  ["case", "📦 Paint"],
] as const;

/**
 * The Shop page: only ever the goods of the shop you stand in (its tabs, its keeper, "Leave"). Out in the
 * street there is no shop to open: the directory shows the way instead.
 */
export function Shop(props: { tab?: ShopPageTab; stall?: ShopStallId }) {
  const shop = useHud((s) => shopOfRoom(s.room));
  const inMarket = useHud((s) => s.room === "julemarked");
  // A Julemarked stall (E on its tile): its own goods, bought inside the market.
  if (inMarket && props.stall) return <ShopPage shop={null} {...props} />;
  return shop ? <ShopPage shop={shop} {...props} /> : <ShopDirectory />;
}

function ShopPage({
  shop,
  stall,
  tab: first,
}: {
  shop: ShopId | null;
  stall?: ShopStallId;
  tab?: ShopPageTab;
}) {
  const me = useHud((s) => s.me);
  const name = stall ? STALLS.find((s) => s.id === stall)!.name : SHOPS[shop!].name;
  const [hello] = useState(() =>
    stall ? STALL_HELLO[stall] : greeting(shop!, Math.floor(Math.random() * 8)),
  );
  const shelfTabs: readonly string[] = stall ? STALL_TABS[stall] : SHOP_TABS[shop!];
  // Company supplies are for company members: the owner orders, the rest see what is stored.
  const isCompanyShop = !stall && shop === "furniture" && me?.company;
  const tabs = [
    ...TABS.filter(([t]) => shelfTabs.includes(t)),
    ...(isCompanyShop ? ([["company", "🏢 Company"]] as const) : []),
  ];
  const wallet = useHud((s) => s.wallet);
  const opened = useHud((s) => (s.panel?.kind === "shop" ? s.panel.tab : undefined));
  const wanted = first ?? opened;
  const [tab, setTab] = useState<ShopPageTab>(
    wanted && tabs.some(([t]) => t === wanted) ? wanted : (tabs[0]?.[0] ?? "outfit"),
  );
  // Opening the page again on another tab (E on another display) while it is up switches to that tab.
  const known = tabs.some(([t]) => t === wanted);
  useEffect(() => {
    if (known && wanted) setTab(wanted);
  }, [known, wanted]);
  const [failed, setFailed] = useState<string | null>(null);
  // The goods this page lists: a stall's own, or a shop's, which never lists a stall's.
  const goods = ITEMS.filter(
    (i) =>
      // The gun shop's clothes hang together, whatever slot each goes in.
      (tab === "camo" ? i.shop === "guns" && i.slot !== "gun" : i.slot === tab) &&
      (stall || shop === null || (i.shop ?? shop) === shop) &&
      (stall ? i.stall === stall : !i.stall) &&
      !editionById(i.id) &&
      !i.earned &&
      !i.company &&
      !i.case &&
      onSale(i, Date.now()),
  );
  const { error, run } = useRun();
  useEffect(() => {
    const fail = (e: unknown) => setFailed(errorText(e));
    void refreshWallet().catch(fail);
  }, []);
  if (!me || !wallet) return <Modal title={`🛍 ${name}`}>{failed ?? "Loading…"}</Modal>;

  // The first one bought goes on; another is for trading.
  const buy = (item: Item) =>
    run(async () => {
      hud.set({ wallet: await town.buy(item.id) });
      if (!wallet.owned.includes(item.id)) await wearIt(item, me.look, true);
    });

  let body: ReactNode;
  if (tab === "company") body = <CompanyOrder />;
  else if (tab === "decor") body = <DecorGoods buy />;
  else if (tab === "desk") body = <DeskGoods buy />;
  else if (tab === "case") body = <CaseOnTheFloor />;
  else {
    body = (
      <ul className="shop">
        {goods.map((item) => {
          const owned = wallet.owned.includes(item.id);
          const wearing = isWorn(item, me.look);
          const n = wallet.bag.find((b) => b.item === item.id)?.count ?? 0;
          const rowClass = `${wearing ? "wearing" : ""}${rarityClass(item)}`.trim() || undefined;
          return (
            <li key={item.id} className={rowClass} title={lootLine(item) ?? undefined}>
              <ItemImage item={item} look={me.look} />
              <span className="shop-item-name">
                {item.name}
                {n > 0 && <span className="muted"> ×{n}</span>}
              </span>
              <ItemTag item={item} />
              {item.loot && <span className={`small rarity-text-${item.loot.rarity}`}>{lootLine(item)}</span>}
              {item.holiday && (
                <span className="small">
                  {HOLIDAYS[item.holiday].emoji} {HOLIDAYS[item.holiday].name} only, till{" "}
                  {dateLabel(item.holiday, Date.now(), ON_SALE.after)}
                </span>
              )}
              {(owned || wearing) && <WearButton item={item} look={me.look} run={run} />}
              {rowAction(item, owned, wallet.balance, buy(item))}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Modal
      title={`🛍 ${name}`}
      wide
      aside={
        // Where a company's wallet pays too (Møbelhuset's Company tab), both show: the lit one is this tab's.
        tabs.some(([t]) => t === "company") && me.company ? (
          <>
            <span className={tab === "company" ? "coin-chip" : "coin-chip on"}>
              <strong>{coins(wallet.balance)}</strong> yours
            </span>
            <span className={tab === "company" ? "coin-chip on" : "coin-chip"}>
              <strong>{coins(me.company.wallet)}</strong> {me.company.name}
            </span>
          </>
        ) : (
          <Balance balance={wallet.balance} />
        )
      }
    >
      <div className="shop-top">
        <p className="shop-hello">{hello}</p>
        {tabs.length > 1 && <Pills value={tab} options={tabs} onChange={setTab} />}
      </div>
      {body}
      {error && <p className="error">{error}</p>}
    </Modal>
  );
}

export const wear = async (look: Look) => {
  await town.setLook(look);
  await refreshMe();
};

/** Arsenalet's own case, from its counter: the way over to it. */
function CaseOnTheFloor() {
  const [def] = casesOfShop("guns");
  if (!def) return null;
  return (
    <div className="shop-case">
      <p>
        <strong>{def.name}</strong>
        <br />
        <span className="muted">{def.blurb}</span>
      </p>
      <button
        type="button"
        className="primary"
        onClick={() => hud.set({ panel: { kind: "caseShop", shop: "guns" } })}
      >
        Look inside · 🪙 {def.keyPrice}
      </button>
    </div>
  );
}

/** Furniture, dances, guns, their paint and cars are not worn, so they have no wear button and nothing to put on. */
const NOT_WORN: readonly Item["slot"][] = ["furniture", "dance", "gun", "paint", "car"];
const isNotWearable = (item: Item) => NOT_WORN.includes(item.slot);

const wearIt = (item: Item, look: Look, on: boolean) =>
  isNotWearable(item) ? Promise.resolve() : wear(withItem(item, look, on));

/** Wear it, or take it off; nothing for furniture or a dance. */
export function WearButton({
  item,
  look,
  run,
}: {
  item: Item;
  look: Look;
  run: ReturnType<typeof useRun>["run"];
}) {
  if (isNotWearable(item)) return null;
  const on = isWorn(item, look);
  return (
    <button type="button" onClick={run(() => wearIt(item, look, !on))}>
      {on ? "Take off" : "Wear"}
    </button>
  );
}

/**
 * The last cell of a shop row: a dance or a gun you own is a note, one you do not is a buy button, a raid drop and a
 * level-locked item show their lock while unowned, and anything else is a buy button.
 */
function rowAction(item: Item, owned: boolean, balance: number, onBuy: () => Promise<void>) {
  const buyButton = (
    <button type="button" className="primary" disabled={balance < item.price} onClick={onBuy}>
      🪙 {item.price}
    </button>
  );
  if (item.slot === "dance")
    return owned ? <span className="muted small">✓ On your dance bar</span> : buyButton;
  if (item.slot === "gun")
    return owned ? <span className="muted small">✓ Yours in FPS mode</span> : buyButton;
  if (item.loot) {
    return owned ? null : (
      <button type="button" disabled>
        ⚔️ Raid drop
      </button>
    );
  }
  if (item.level !== undefined) {
    return owned ? null : (
      <button type="button" disabled>
        🔒 Lv {item.level}
      </button>
    );
  }
  return buyButton;
}

/** The company a merch item belongs to, as its 3D prop wants it (a stand-in in its colours if it left town). */
const merchCompany = (item: Item): IconSpec & { kind: "merch" } => ({
  kind: "merch",
  company: hud.get().companies.find((c) => c.id === item.companyId) ?? goneCompany(item.companyId ?? 0),
  merch: item.id.split(".")[2] as MerchKind,
});

/** The 3D twin of `ItemSprite`'s picture. */
function itemIcon(item: Item, look: Look, bare?: boolean, worn?: boolean): IconSpec {
  if (item.slot === "pet") {
    const mine = worn && look.pet === item.index;
    return {
      kind: "pet",
      pet: item.index,
      variant: mine ? look.petVariant : 0,
      name: mine ? look.petName : "",
    };
  }
  if (item.slot === "furniture") return { kind: "piece", ch: item.id.slice(5) };
  if (item.slot === "petwear") return { kind: "pet", pet: look.pet || 1, wear: item.index, focus: "head" };
  if (bare && item.slot === "merch") return merchCompany(item);
  return {
    kind: "avatar",
    look: withItem(item, look, true),
    focus: wornFocus(item),
    facing: item.slot === "back" ? "back" : "front",
  };
}

/** An item as it looks: on me (or `bare`, on its own), the pet, or the piece. */
export function ItemImage(props: {
  item: Item;
  look: Look;
  bare?: boolean;
  /** A pet in the look I wear it in, if I wear it (the shop sells the original). */
  worn?: boolean;
}) {
  const { item, look, bare, worn } = props;
  // A dance is a move, not a thing: its emoji, big.
  if (item.slot === "dance")
    return (
      <span className="avatar dance-icon" aria-hidden="true">
        {danceAt(item.index)?.emoji}
      </span>
    );
  if (item.slot === "gun") return <GunImage id={GUN_IDS[item.index]!} />;
  if (item.slot === "car")
    return (
      <CarPicture
        model={CAR_MODELS[item.index]!}
        paint={paintOf(CAR_MODELS[item.index]!.id)}
        width={64}
        height={64}
      />
    );
  if (item.slot === "paint") return <GunImage id={SKINS[item.index]!.gun} skin={item.index} />;
  return (
    <ItemIcon spec={itemIcon(item, look, bare, worn)} size={64} className="avatar">
      <ItemSprite {...props} />
    </ItemIcon>
  );
}

/** The 2D picture: the pet's frame, the piece as placed, the item's own sprite, or me wearing it. */
function ItemSprite({ item, look, bare, worn }: { item: Item; look: Look; bare?: boolean; worn?: boolean }) {
  if (item.slot === "pet") {
    const mine = worn && look.pet === item.index;
    const sprite = petFrame(
      item.index,
      false,
      false,
      mine ? look.petVariant : 0,
      mine ? petOutfit(look) : null,
    );
    return <SpriteImage sprite={sprite} stand />;
  }
  if (item.slot === "furniture") return <PieceSprite ch={item.id.slice(5)} />;
  if (bare) return <SpriteImage sprite={itemFrame(item)} />;
  // Pet gear on my pet (a duck if I have none); a back item from the side, where it shows.
  if (item.slot === "petwear")
    return <SpriteImage sprite={petFrame(look.pet || 1, false, false, 0, null, item.index)} stand />;
  return (
    <AvatarImage
      look={withItem(item, look, true)}
      scale={4}
      facing={item.slot === "back" ? "right" : "down"}
    />
  );
}

/** A gun from its good side (`hud/fps/pictures.ts`): the model itself, once the 3D code is in. */
function GunImage({ id, skin }: { id: GunId; skin?: number }) {
  const picture = useGunPicture(id, skin);
  return <span className="avatar gun-icon">{picture && <img src={picture.color} alt="" />}</span>;
}

const pieces = new Map<string, HTMLCanvasElement>();

/**
 * A piece's sprite as the world draws it, put down once in an empty office. A rug is only floor, so
 * it's a swatch, standing in the box like a piece.
 */
function pieceSprite(ch: string): HTMLCanvasElement {
  let sprite = pieces.get(ch);
  if (sprite) return sprite;
  // A poster is hung on a wall, not put down on a floor: its own picture.
  const poster = posterOf(ch);
  if (poster) {
    sprite = posterSprite(poster.art);
    pieces.set(ch, sprite);
    return sprite;
  }
  // A personal office's frame or sign is hung on the office's top wall.
  const onWall = pieceOf(ch)?.wall;
  const row = onWall ? 0 : 1;
  sprite = objectAt(withPieces([{ ch, x: 1, y: row }], MAPS.office), 1, row)?.canvas;
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = 16;
    sprite.height = 16;
    const g = sprite.getContext("2d")!;
    g.fillStyle = C.rug;
    g.fillRect(0, 0, 16, 14);
  }
  pieces.set(ch, sprite);
  return sprite;
}

/** A piece as the world draws it, in a two-tile box (three for the widest). */
export function PieceImage({ ch, scale = 2 }: { ch: string; scale?: number }) {
  return (
    <ItemIcon spec={{ kind: "piece", ch }} size={32 * scale} className="avatar">
      <PieceSprite ch={ch} scale={scale} />
    </ItemIcon>
  );
}

function PieceSprite({ ch, scale = 2 }: { ch: string; scale?: number }) {
  const sprite = pieceSprite(ch);
  const box = Math.max(32, sprite.width);
  return (
    <Pixels sprite={sprite} width={box * scale} height={32 * scale} scale={scale} stand className="avatar" />
  );
}

/** A sprite at 4× in a 16×16 box: in the middle, or standing on the bottom (a pet). */
const SpriteImage = ({ sprite, stand }: { sprite: HTMLCanvasElement | null; stand?: boolean }) => (
  <Pixels sprite={sprite} width={64} height={64} scale={4} stand={stand} className="avatar" />
);
