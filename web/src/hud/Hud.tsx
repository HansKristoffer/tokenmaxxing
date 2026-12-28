import { isBot } from "@tokenmaxxing/core/bots.ts";
import { calendarOn } from "@tokenmaxxing/core/december.ts";
import { compact, levelTitle, plural } from "@tokenmaxxing/core/format.ts";
import { milestonesBetween } from "@tokenmaxxing/core/milestones.ts";
import { OFFICE_LEVEL } from "@tokenmaxxing/core/office.ts";
import { parsePhoneCode } from "@tokenmaxxing/core/pairing.ts";
import type { Wallet } from "@tokenmaxxing/server/registry";
import { typedSwitch } from "hanzio";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useDrive } from "../drive/store.ts";
import { useFps } from "../fps/store.ts";
import { jump } from "../game/input.ts";
import { setSettings } from "../game/jukebox.ts";
import { takePhoto } from "../game/stage.ts";
import { world } from "../game/world.ts";
import { redeem } from "../net.ts";
import { storage } from "../storage.ts";
import { chatBeside, FIRST_VISIT_KEY, hud, type Panel as PanelState, toast, useHud } from "../store.ts";
import { AppSignIn } from "./AppSignIn.tsx";
import { AppUpdate, tauri } from "./AppUpdate.tsx";
import { ArcadePanel, GamesBox, InviteToast, NewTable } from "./Arcade.tsx";
import { Bag } from "./Bag.tsx";
import { Bar } from "./Bar.tsx";
import { CapyOpener } from "./CapyKey.tsx";
import { CaseLeaderboard } from "./CaseLeaderboard.tsx";
import { CaseShop } from "./CaseShop.tsx";
import { Chat } from "./Chat.tsx";
import { Collection } from "./Collection.tsx";
import { CompanyCard } from "./CompanyCard.tsx";
import { CompanyPanel } from "./CompanyPanel.tsx";
import { CompanyShop } from "./CompanyShop.tsx";
import { Corner, hudButtons, StripPin } from "./CornerCard.tsx";
import { pins, useFolds, useRoundMap } from "./calm.ts";
import { DriveHud } from "./drive/DriveHud.tsx";
import { DriveMap } from "./drive/DriveMap.tsx";
import { DriveMenu } from "./drive/DriveMenu.tsx";
import { Garage } from "./drive/Garage.tsx";
import { MapPanel } from "./drive/MapPanel.tsx";
import { RaceBox } from "./drive/RaceBox.tsx";
import { Races } from "./drive/Races.tsx";
import { FestiveAccent, useFestiveNews } from "./Festive.tsx";
import { Fishing } from "./Fishing.tsx";
import { FpsBoardPanel } from "./fps/FpsBoard.tsx";
import { FpsBox } from "./fps/FpsBox.tsx";
import { FpsHud } from "./fps/FpsHud.tsx";
import { FpsMeter, GraphicsPanel, GraphicsToast } from "./Graphics.tsx";
import { GreenBanner } from "./GreenHour.tsx";
import { HallOfFame } from "./HallOfFame.tsx";
import { HalloweenCandy } from "./HalloweenCandy.tsx";
import { Hotbar } from "./Hotbar.tsx";
import { Jukebox } from "./Jukebox.tsx";
import { Julekalender } from "./Julekalender.tsx";
import { KeynoteBanner, KeynotePanel } from "./Keynote.tsx";
import { Leaderboard } from "./Leaderboard.tsx";
import { Market, MarketSlot } from "./Market.tsx";
import { MatchPanel } from "./Match.tsx";
import { MerchShop } from "./Merch.tsx";
import { Merchant } from "./Merchant.tsx";
import { MilestoneToast } from "./MilestoneToast.tsx";
import { MiniBoard } from "./MiniBoard.tsx";
import { Minimap, ViewKey } from "./Minimap.tsx";
import { DeskPanel } from "./OfficeDesks.tsx";
import { DecorPanel, DirectoryPanel, OpenOfficesPanel } from "./Offices.tsx";
import { PaaskeEggs } from "./Paaske.tsx";
import { PamphletPanel } from "./Pamphlet.tsx";
import { PaperPanel } from "./Paper.tsx";
import { PetMenu } from "./PetMenu.tsx";
import { PicnicBanner } from "./Picnic.tsx";
import { BotCard, PlayerCard } from "./PlayerCard.tsx";
import { Poker } from "./Poker.tsx";
import { PokerWatch } from "./PokerWatch.tsx";
import { PrestigeCallout, PrestigePanel, usePrestigeNews } from "./Prestige.tsx";
import { Quests } from "./Quests.tsx";
import { RaidBox, RaidPanel, useRaidNews } from "./Raid.tsx";
import { Regulars } from "./Regulars.tsx";
import { Requests } from "./Requests.tsx";
import { Retro } from "./Retro.tsx";
import { RoomsBox } from "./RoomsBox.tsx";
import { Roulette, RouletteWatch } from "./Roulette.tsx";
import { Shop } from "./Shop.tsx";
import { ShopDirectory } from "./ShopDirectory.tsx";
import { Sky } from "./Sky.tsx";
import { StarButton, StarsPanel } from "./Stars.tsx";
import { MENU } from "./shops.ts";
import { ThingKeys } from "./ThingKeys.tsx";
import { Toasts } from "./Toasts.tsx";
import { TombstonePanel } from "./Tombstone.tsx";
import { Tournament } from "./Tournament.tsx";
import { TradePanel, TradesPanel } from "./Trades.tsx";
import { Trophies } from "./Trophies.tsx";
import { Counted, Modal, ToastButton, useFresh, useNarrow, useRun } from "./ui.tsx";
import { ChangelogPanel, WhatsNewToast } from "./WhatsNew.tsx";

export function Hud() {
  const status = useHud((s) => s.status);
  const beside = useHud((s) => chatBeside(s.panel));
  const room = useHud((s) => s.room);
  const narrow = useNarrow();
  const isShooting = useFps((s) => s.mode !== "off" || s.entering);
  // In a car the town's own boxes make way for the road.
  const isDriving = useDrive((s) => s.mode !== "none");
  const isRound = useRoundMap();
  const [tray, setTray] = useState<Tray | null>(null);
  if (status === "signedOut" || status === "expired")
    return tauri ? <AppSignIn /> : <SignedOut expired={status === "expired"} />;
  if (isShooting) return <FpsHud />;
  return (
    <>
      {!isDriving && (
        <>
          <Hints />
          <Stats />
          {narrow ? (
            <>
              <div className="tray">
                {TRAY.map(([id, icon, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={tray === id ? "icon on" : "icon"}
                    aria-label={label}
                    aria-pressed={tray === id}
                    title={label}
                    onClick={() => setTray(tray === id ? null : id)}
                  >
                    {icon}
                  </button>
                ))}
              </div>
              {tray === "info" && <Boxes />}
              {tray === "chat" && <Chat />}
              {tray === "map" && <Minimap />}
              <Banners />
            </>
          ) : (
            <>
              <Boxes />
              <Banners />
              {!beside && <Chat />}
              {isRound ? (
                <div className="drive-hud walking">
                  <DriveMap size={150} reach={21} />
                  <ViewKey />
                </div>
              ) : (
                <Minimap />
              )}
            </>
          )}
        </>
      )}
      {isDriving && <Banners />}
      <Hotbar />
      <PetMenu />
      <Dialog />
      {!isDriving && <PieceHint />}
      <MouseLook />
      <ThingKeys />
      <DriveHud />
      <Poker />
      <Roulette />
      <Panel />
      <CapyOpener />
      {status === "connecting" && (
        <div className="toast" role="status">
          Walking into town…
        </div>
      )}
      {status === "offline" && (
        <div className="toast" role="status">
          Reconnecting…
        </div>
      )}
      <div className={room === "dungeon" ? "toasts low" : "toasts"}>
        <Toasts />
        <InviteToast />
        <LevelToast />
        <PrestigeCallout />
        <GraphicsToast />
      </div>
      <News />
      <FestiveAccent />
      <HalloweenCandy />
      <PaaskeEggs />
      <WhatsNewToast />
      <FpsMeter />
      <FirstVisit />
    </>
  );
}

type Tray = (typeof TRAY)[number][0];
/** On a small screen the chat, the map and the corner cards sit behind these icons, one open at a time. */
const TRAY = [
  ["chat", "💬", "Chat"],
  ["map", "🗺", "Map"],
  ["info", "🏅", "Scores and games"],
] as const;

/** The banners over the town, the same on a wide screen and a narrow one. */
function Banners() {
  return (
    <>
      <Banner />
      <PicnicBanner />
      <KeynoteBanner />
      <GreenBanner />
    </>
  );
}

function Boxes() {
  return (
    <Corner>
      <MiniBoard />
      <FpsBox />
      <RaceBox />
      <GamesBox />
      <RoomsBox />
      <RaidBox />
    </Corner>
  );
}

function Hints() {
  return (
    // Just an ⓘ until hovered (or focused from the keyboard), then the whole cheat sheet.
    <div className="panel hints">
      <button type="button" className="title" aria-label="Controls">
        ⓘ<span className="hints-name"> ⚡ tokenmaxxing</span>
      </button>
      <dl>
        <dt>WASD / arrows</dt>
        <dd>Walk (two at once: diagonally)</dd>
        <dt>Shift / X</dt>
        <dd>Run</dd>
        <dt>Ctrl / C</dt>
        <dd>Squat and sneak</dd>
        <dt>Space</dt>
        <dd>Jump</dd>
        <dt>E</dt>
        <dd>Interact</dd>
        <dt>G</dt>
        <dd>Take</dd>
        <dt>M</dt>
        <dd>Map; move furniture you face</dd>
        <dt>T</dt>
        <dd>My cars; street races, from a car</dd>
        <dt>F</dt>
        <dd>Get in a car; rotate furniture (also while placing)</dd>
        <dt>Ctrl/Cmd Z</dt>
        <dd>Undo furnishing</dd>
        <dt>1-9</dt>
        <dd>An instrument's notes, or the hotbar (own office)</dd>
        <dt>Right-click</dt>
        <dd>Go and take</dd>
        <dt>Enter</dt>
        <dd>Chat</dd>
        <dt>L</dt>
        <dd>Leaderboard</dd>
        <dt>Esc</dt>
        <dd>Menu</dd>
        <dt>+ −</dt>
        <dd>Zoom</dd>
        <dt>Q R</dt>
        <dd>Turn the view (3D)</dd>
        <dt>V</dt>
        <dd>Walk behind yourself (3D): the mouse looks round, Esc frees it</dd>
        <dt>Gamepad</dt>
        <dd>Sticks walk and look, A interact, X jump, B squat, Start menu</dd>
      </dl>
    </div>
  );
}

/** Three pips beside the coins, one per daily quest: filled as it goes, solid when done. A click opens the board. */
function QuestTracker({ quests }: { quests: Wallet["quests"] }) {
  const done = quests.filter((q) => q.done).length;
  return (
    <button
      type="button"
      className="chip extra"
      title={quests.map((q) => `${q.done ? "✓" : "·"} ${q.text} (${q.value}/${q.target})`).join("\n")}
      aria-label={`Quests: ${done} of ${quests.length} done`}
      onClick={() => hud.set({ panel: { kind: "quests" } })}
    >
      🧾
      <span className="quest-pips" aria-hidden>
        {quests.map((q) => (
          <span
            key={q.id}
            className={`quest-pip${q.done ? " done" : ""}`}
            style={{ "--fill": `${Math.min(100, (q.value / q.target) * 100)}%` } as CSSProperties}
          />
        ))}
      </span>
    </button>
  );
}

function Stats() {
  const stats = useHud((s) => s.stats);
  const wallet = useHud((s) => s.wallet);
  const waiting = useHud((s) => s.me?.company?.applicants.length ?? 0);
  const [photoOpen, setPhotoOpen] = useState(false);
  const folds = useFolds();
  const isPinned = pins.strip.use() && folds;
  const companyLabel = waiting ? `Company: ${waiting} asking to join` : "Company";
  return (
    <div className={isPinned ? "stats-chip pinned" : "stats-chip"} {...hudButtons}>
      <AppUpdate />
      <div className="panel bar world">
        <Sky />
        <button
          type="button"
          className="icon extra"
          title="Take a photo of the town"
          aria-label="Take a photo"
          onClick={() => setPhotoOpen(!photoOpen)}
        >
          📷
        </button>
      </div>
      {photoOpen && (
        <fieldset className="panel photo-booth">
          <legend>📷 Photo booth</legend>
          <span>Gather everyone in view, then pick your pose.</span>
          <div>
            <button
              type="button"
              onClick={() => {
                setPhotoOpen(false);
                takePhoto();
              }}
            >
              As I am
            </button>{" "}
            <button
              type="button"
              onClick={() => {
                setPhotoOpen(false);
                takePhoto(jump);
              }}
            >
              Jump
            </button>{" "}
            <button type="button" onClick={() => setPhotoOpen(false)}>
              Cancel
            </button>
          </div>
        </fieldset>
      )}
      <div className="panel bar">
        {stats && (
          <button
            type="button"
            className="chip hero"
            onClick={() => hud.set({ panel: { kind: "card", userId: world.selfId } })}
          >
            <strong>{compact(stats.tokensToday)}</strong>
            <span className="hero-word"> today</span>
            {stats.rank !== null && <span className="badge">#{stats.rank}</span>}
            <span className="badge lv">Lv{stats.level}</span>
          </button>
        )}
        {wallet && (
          <button
            type="button"
            className="chip"
            title="Wallet"
            aria-label={`Wallet: ${wallet.balance} coins`}
            onClick={() => hud.set({ panel: { kind: "bag" } })}
          >
            🪙{" "}
            <strong>
              <Counted value={wallet.balance} />
            </strong>
          </button>
        )}
        {wallet && wallet.streak > 1 && (
          <span
            className="chip extra"
            title={`Streak: today's token and quest coins pay ×${wallet.streak}. A day without tokens starts it again at ×1.`}
          >
            🔥 <strong>×{wallet.streak}</strong>
          </span>
        )}
        {wallet?.launches.map((l) => (
          <span
            key={l.id}
            className="chip extra"
            title={`${l.model} launched ${l.day} and you used it that day: +${l.coins} coins, paid once.`}
          >
            🚀 <strong>+{l.coins}</strong>
          </span>
        ))}
        {wallet && wallet.quests.length > 0 && <QuestTracker quests={wallet.quests} />}
        <button
          type="button"
          className="icon extra"
          title="Bag"
          aria-label={wallet ? `Bag: ${plural(wallet.items, "thing")}` : "Bag"}
          onClick={() => hud.set({ panel: { kind: "bag" } })}
        >
          🎒{wallet && ` ${wallet.items}`}
        </button>
        {calendarOn(Date.now()) && (
          <button
            type="button"
            className="icon"
            title="Julekalender: today's door"
            aria-label="Julekalender"
            onClick={() => hud.set({ panel: { kind: "julekalender" } })}
          >
            🎄
          </button>
        )}
        {wallet?.trading && (
          <button
            type="button"
            className="icon"
            title="Trades"
            aria-label="Trades: an offer is open"
            onClick={() => hud.set({ panel: { kind: "trades" } })}
          >
            🔁
          </button>
        )}
        <button
          type="button"
          className={waiting ? "icon" : "icon extra"}
          title={companyLabel}
          aria-label={companyLabel}
          onClick={() => hud.set({ panel: { kind: "company" } })}
        >
          🏢{waiting > 0 && <span className="count">{waiting}</span>}
        </button>
        {folds && <StripPin isPinned={isPinned} />}
        <button
          type="button"
          className="icon"
          title="Menu (Esc)"
          aria-label="Menu"
          onClick={() => hud.set({ panel: { kind: "menu" } })}
        >
          ☰
        </button>
      </div>
    </div>
  );
}

const BANNER_MS = 2500;
/** How long a toast stays up. */
const TOAST_MS = 8000;

function Banner() {
  const banner = useHud((s) => s.banner);
  const isFresh = useFresh(banner?.at, BANNER_MS);
  if (!isFresh || !banner) return null;
  // A new room while the last one's name is still up starts over, not mid-fade.
  return (
    <div key={banner.at} className="banner">
      {banner.text}
    </div>
  );
}

function Dialog() {
  const dialog = useHud((s) => s.dialog);
  if (!dialog) return null;
  return (
    <div className="panel dialog" role="status">
      {dialog}
      <span className="muted small"> ▼ E</span>
    </div>
  );
}

/** The follow view's mouse: a dot where it aims while caught, else how to get it looking. */
function MouseLook() {
  const look = useHud((s) => s.mouseLook);
  if (!look) return null;
  if (look === "caught") return <div className="aim-dot" aria-hidden="true" />;
  return (
    <div className="panel look-line" role="status">
      Walk on to look around again
    </div>
  );
}

/** Facing a piece of mine: it can be taken back (the storeroom, the bag) or moved. Else what the keys do here. */
function PieceHint() {
  const hint = useHud((s) => s.pieceHint);
  const prompts = useHud((s) => s.prompts);
  const busy = useHud((s) => s.dialog !== null || s.panel !== null);
  if (busy || (!hint && prompts.length === 0)) return null;
  if (hint)
    return (
      <div className="panel piece-hint" role="status">
        {hint}
      </div>
    );
  return (
    <div className="panel piece-hint key-prompt" role="status">
      {prompts.map((p) => (
        <span key={p.key}>
          <kbd>{p.key}</kbd> {p.text}
        </span>
      ))}
    </div>
  );
}

function Panel() {
  const panel = useHud((s) => s.panel);
  const inMyOffice = useHud((s) => s.room === `office:${world.selfId}`);
  const isDriving = useDrive((s) => s.mode !== "none");
  return (
    <>
      {/* The world dims behind a panel: one element for them all, so it fades in and out (hud.css `.dim`). */}
      <div className={panel ? "dim on" : "dim"} aria-hidden="true" />
      {panel?.kind === "menu" && isDriving && !panel.isTown ? <DriveMenu /> : panelOf(panel, inMyOffice)}
    </>
  );
}

function panelOf(panel: PanelState | null, inMyOffice: boolean) {
  return typedSwitch(panel, "kind", {
    null: () => null,
    leaderboard: () => <Leaderboard />,
    card: (p) =>
      isBot(p.userId) ? (
        <BotCard id={p.userId} />
      ) : (
        // A new card for a focus, so it opens on the tab the focus is on.
        <PlayerCard key={`${p.userId}:${p.focus ?? ""}`} userId={p.userId} focus={p.focus} />
      ),
    companyCard: (p) => <CompanyCard companyId={p.companyId} />,
    company: () => <CompanyPanel />,
    companyShop: () => <CompanyShop />,
    merch: (p) => <MerchShop companyId={p.companyId} />,
    // As the market: E on another display while the page is up opens it again on that tab.
    shop: (p) => <Shop key={`${p.stall ?? ""}:${p.tab ?? ""}`} tab={p.tab} stall={p.stall} />,
    shops: () => <ShopDirectory />,
    merchant: () => <Merchant />,
    julekalender: () => <Julekalender />,
    bag: (p) => <Bag tab={p.tab} />,
    arcade: () => <ArcadePanel />,
    retro: (p) => <Retro cabinet={p.cabinet} />,
    newTable: (p) => <NewTable invite={p.invite} inviteName={p.inviteName} game={p.game} />,
    match: (p) => <MatchPanel id={p.id} />,
    trade: (p) => <TradePanel userId={p.userId} />,
    trades: () => <TradesPanel />,
    quests: () => <Quests />,
    bar: () => <Bar />,
    tournament: () => <Tournament />,
    requests: () => <Requests />,
    hallOfFame: () => <HallOfFame />,
    collection: () => <Collection />,
    regulars: () => <Regulars />,
    jukebox: () => <Jukebox />,
    fishing: () => <Fishing />,
    prestige: () => <PrestigePanel />,
    graphics: () => <GraphicsPanel />,
    // As the market below: a tab asked for while it is open is a new mount.
    garage: (p) => <Garage key={p.tab} tab={p.tab} />,
    races: (p) => <Races key={p.race} race={p.race} />,
    map: (p) => <MapPanel key={p.at ? `${p.at.x},${p.at.y}` : ""} at={p.at} />,
    paper: () => <PaperPanel />,
    pamphlet: () => <PamphletPanel />,
    tombstone: (p) => <TombstonePanel id={p.id} />,
    keynote: () => <KeynotePanel />,
    stars: () => <StarsPanel />,
    trophies: (p) => <Trophies userId={p.userId} name={p.name} />,
    raid: () => <RaidPanel />,
    openOffices: () => <OpenOfficesPanel />,
    directory: () => <DirectoryPanel />,
    decor: () => <DecorPanel />,
    desk: () => <DeskPanel />,
    changelog: () => <ChangelogPanel />,
    caseShop: (p) => <CaseShop shelf={p.shelf} shop={p.shop} />,
    caseLeaderboard: () => <CaseLeaderboard />,
    // A tab asked for is a new mount, so the counter opens on it.
    market: (p) => <Market key={p.tab} tab={p.tab} />,
    marketSlot: (p) => <MarketSlot slot={p.slot} />,
    rouletteWatch: () => <RouletteWatch />,
    pokerWatch: () => <PokerWatch />,
    fpsBoard: () => <FpsBoardPanel />,
    menu: () => (
      <Modal title="Menu">
        <nav className="menu">
          <MusicToggle />
          {inMyOffice && (
            <button type="button" onClick={() => hud.set({ panel: { kind: "decor" } })}>
              🏠 My room
            </button>
          )}
          {MENU.map(([open, label]) => (
            <button key={open.kind} type="button" onClick={() => hud.set({ panel: open })}>
              {label}
            </button>
          ))}
          <StarButton />
        </nav>
      </Modal>
    ),
  });
}

/** Mutes or unmutes all the music (the room's and the jukebox's), for this device. */
function MusicToggle() {
  const settings = useHud((s) => s.jukeSettings);
  return (
    <button type="button" onClick={() => setSettings({ ...settings, muted: !settings.muted })}>
      {settings.muted ? "🔇 Music off" : "🔊 Music on"}
    </button>
  );
}

function SignedOut({ expired }: { expired: boolean }) {
  const [code, setCode] = useState("");
  const { busy, error, run } = useRun();
  const submit = run(async () => {
    const value = code.trim();
    // A phone code from the computer, or a device token shaped `<userId>.<secret>`.
    const isDeviceToken = /^\d{1,12}\.[A-Za-z0-9_-]{16,128}$/.test(value);
    if (!parsePhoneCode(value) && !isDeviceToken)
      throw new Error("Type the code from your computer, like 42-K7QF-M2XP.");
    await redeem(value);
    location.reload();
  });
  return (
    <div className="signed-out">
      <div className="panel">
        <p className="title">⚡ tokenmaxxing</p>
        <p>
          {expired
            ? "That link has expired. Make a new code on your computer."
            : "Connect to your existing account."}
        </p>
        <p>
          On your computer, open your player card → Computers → Connect phone. Scan the QR in the Android app,
          or type its code here.
        </p>
        <form className="phone-signin" onSubmit={submit}>
          <label>
            Sign-in code
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="42-K7QF-M2XP"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </label>
          <button type="submit" className="primary" disabled={busy || !code.trim()}>
            Sign in
          </button>
        </form>
        {error && <p className="error">{error}</p>}
        <p className="muted">
          New here? <a href="/">Get the desktop app</a> to create an account and sync your usage.
        </p>
      </div>
    </div>
  );
}

/** Right after signing up: the first time in town without a company, offer to start or join one. */
function FirstVisit() {
  const me = useHud((s) => s.me);
  useEffect(() => {
    if (!me || storage.getItem(FIRST_VISIT_KEY)) return;
    storage.setItem(FIRST_VISIT_KEY, "1");
    if (!me.company && !me.application) hud.set({ panel: { kind: "company" } });
  }, [me]);
  return null;
}

/** My level went up while I was here; the first level after load is just where I started. */
function LevelToast() {
  const level = useHud((s) => s.stats?.level);
  const company = useHud((s) => s.me?.company);
  const seen = useRef<number | undefined>(undefined);
  const [up, setUp] = useState<{ from: number; to: number; at: number } | null>(null);
  useEffect(() => {
    if (level === undefined) return;
    if (seen.current !== undefined && level > seen.current)
      setUp({ from: seen.current, to: level, at: Date.now() });
    seen.current = level;
  }, [level]);
  const isFresh = useFresh(up?.at, TOAST_MS);
  if (!isFresh || !up) return null;
  const open = () => {
    setUp(null);
    hud.set({ panel: { kind: "bag" } });
  };
  // Every level reward is a milestone's. A big sync can pass two: the toast shows the last.
  const passed = milestonesBetween(up.from, up.to);
  if (passed.length > 0) {
    // The level that opens offices also says where the office comes from: a company, or joining one.
    let office: string | null = null;
    if (passed[0]!.level === OFFICE_LEVEL) {
      office = company ? "Your own office is open" : "Join a company for your own office";
    }
    return <MilestoneToast milestone={passed.at(-1)!} level={up.to} office={office} onClick={open} />;
  }
  return (
    <ToastButton open={{ kind: "bag" }} dismiss={() => setUp(null)}>
      ⬆️ Level {up.to} · {levelTitle(up.to)}
    </ToastButton>
  );
}

/** News that comes as toasts: changes to what the store has, each against what it had before. */
function News() {
  useQuestNews();
  useRaidNews();
  usePrestigeNews();
  useFestiveNews();
  return null;
}

/**
 * Quests the last wallet has done that the one before didn't. The first wallet after load
 * is the baseline, so a reload doesn't toast what's already done.
 */
function useQuestNews(): void {
  const quests = useHud((s) => s.wallet?.quests);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!quests) return;
    const done = quests.filter((q) => q.done);
    const before = seen.current;
    seen.current = new Set(done.map((q) => q.id));
    const now = before ? done.filter((q) => !before.has(q.id)) : [];
    if (now.length > 0) {
      toast("quest", [now.map((q) => `✓ ${q.text} · 🪙 ${q.coins}`).join("  ")], {
        open: { kind: "quests" },
      });
    }
  }, [quests]);
}
