# Architecture

tokenmaxxing is a small multiplayer town for people who run AI coding agents. The desktop app syncs token usage
from the menu bar and shows the town in its window; the same game runs in any browser at `/play`. Everyone is in
one world. This file says how it fits together and why the non-obvious parts are the way they are. Detail lives in
each module's header: when this file names a constant, read its value there.

```
Tokenmaxxing.app (Tauri v2, app/desktop)            server (one Railway service, one process)
├─ menu bar: ⚡ tokens today, menu                   server/src/start.ts: runs the Rivet engine, then main.ts
├─ sidecar: TS helper ◄─ NDJSON ─► Rust             Bun.serve (server/src/main.ts)
│    reads logs, player.ingest() ──────────────────► ├─ /               the marketing site (site/, built in the image)
├─ game window: the live /play page ◄─ WebSocket ──► ├─ /play, /admin   the game and the admin page
└─ credential store, login item, updater             ├─ /logos/:file    company logos (sandboxed)
                                                     ├─ /health, /metrics, /install.sh
                                                     └─ /api/rivet/*    the engine's client gateway only
                                                     Rivet engine on 127.0.0.1; actors in this process;
                                                     storage on the /data volume
```

## The repository

- `core/`: the rules client and server share, all pure: the maps (`maps.ts`), the world's rules and wire types
  (`world.ts`), the catalogue (`shop.ts` and the catalogs it gathers), coins and quests, the raid, games
  (`games/`), the shooter (`fps/`), holidays and festive themes, sky and seasons, and the sync engine (`sync/`,
  which runs the `llm-usage-extraction` package plus GitHub PRs from `sources/github.ts` and Capy's usage from
  `sources/capy.ts`). `protocol.ts` is the app ↔ helper protocol.
- `server/src/`: `compiled.ts`, `start.ts`, `main.ts` and `game.ts` (serving), `proxy.ts` (the gateway), `headers.ts` (CSP), `config.ts`,
  `watchdog.ts` and `health.ts`, `validate.ts` (what clients may send), `pricing.ts`, `brand.ts` (websites to house
  colours), `feeds.ts` and one module per external feed. `actors/` holds the six actors, `kept.ts` and `shared.ts`
  (auth, SQL helpers, `serial`, `Memo`); `town/` holds what the `town` actor does, as plain functions over SQL.
- `web/src/`: the game. `game/` (loop, input, the client's world state, the 2D renderer `render.ts`), `art/`
  (every 2D sprite, drawn in code), `render3d/` (the Three.js renderer), `hud/` (React panels), `games/` (each
  mini-game's panel), `fps/` (the shooter), `admin/` (the `/admin` page), `settings/` (graphics tiers), `net.ts` (connections), `store.ts` (the HUD's store).
- `app/helper/`: the sync helper (the app's sidecar) and the CLI for linked computers. `app/desktop/`: the Tauri app.
  `app/android/`: the Android companion (a WebView of `/play`).
- `site/`: the marketing site (Astro, static). `scripts/qa/`, `scripts/perf/`: drive and measure the real game.

## Serving

- **Production runs a compiled server.** `server/scripts/build.ts` (`bun run server:build`, in the Dockerfile) turns
  `compiled.ts` into one executable with `bun compile`: machine code, no JIT, so it starts sooner and holds less
  memory. It runs `start.ts`, or `main.ts` when called as `server main`. An executable holds only the code it
  imports, so the game, the site and the engine are files beside it (`game.ts`, `RIVET_ENGINE_BINARY_PATH`): code
  that reads a file next to its source needs the same care. Dev, tests and QA run the source.
- **Production starts in `start.ts`.** It runs the Rivet engine itself, with the
  environment and config RivetKit would give it plus longer storage deadlines, then runs `main.ts`, and runs
  `main.ts` again if it exits while the engine is up. Why: RivetKit gives the engine a fixed time to answer
  (`ENVOY_START_TIMEOUT`), and an engine opening a large store after a restart can take longer; a warm engine that
  survives `main.ts` restarts answers the next attempt. Dev and tests let `registry.start()` spawn the engine
  instead (`startEngine: true` in `actors/registry.ts`).
- **From source, `main.ts` bundles the game before it starts the registry**: once RivetKit's native runtime is up, Bun's HTML
  bundler fails in the same process. So there is no hot reload: `bun run dev` (`bun --watch`) restarts on server
  edits; after a web edit, restart it. The 3D renderer is a split chunk, fetched only on the 3D tiers.
- **Only the client gateway is exposed.** `proxy.ts` forwards `/api/rivet/gateway/*` and `/metadata` (HTTP and
  WebSocket) and nothing of the engine's admin API, so nobody outside lists actors, learns an id or forks one. The
  gateway would let a browser create any actor with any key and input, so `gatewayAllowed` lets through only
  existing actors and `getOrCreate(["main"])` of `town`, `world`, `arcade` and `arena`, without input. The actors check
  too: `player` and `match` refuse to be created without `INTERNAL_KEY` (`fromInside`), and the singletons refuse
  any key but `main` (`requireMain`). Otherwise anyone could create `player[<the next id>]` and own the next account.
- Per client IP the proxy limits gateway requests and new WebSockets (`GATEWAY_REQUESTS_PER_MIN`,
  `GATEWAY_SOCKETS_PER_MIN`); the IP is `CLIENT_IP_HEADER` (Railway's edge sets it), passed to actors as
  `x-tokenmaxxing-ip` in place of anything the client sent.
- `/play` and `/admin` send a CSP (`headers.ts`): our own scripts, connections back to us (and the app's IPC), no
  framing. The page files are served at no other path. Logos are served with a sandboxing CSP: an SVG is someone
  else's markup.
- **`RIVET__GUARD__TCP_NODELAY=true`**: actors and the engine talk over loopback, and without it every actor call
  waits ~40 ms on a delayed ACK. It, `RIVETKIT_STORAGE_PATH` and `RIVET_LOG_LEVEL` are read by RivetKit's native
  side, which ignores `process.env` changes made at runtime: they must be real environment (the Dockerfile,
  `bun run dev`, the test and QA spawners set them).
- `/health` asks `town` (the healthcheck means the actors run). `watchdog.ts` probes an actor on a timer and exits
  after repeated failures over a window, because a dead engine leaves this process up and Railway would never
  restart it. `/metrics` is RivetKit's Prometheus output for a bearer `ADMIN_TOKEN`, a 404 for anyone else.
- `.env.example` is the list of every variable the server reads (`server/test/repo-rules.test.ts` keeps it
  complete). `FEEDS=off` turns every external read off; test and QA servers set it.

## Auth

- Tokens are `<userId>.<secret>`; the `player` actor keeps `sha256(secret)`. Other actors check a token by asking
  that player (`authenticate` in `shared.ts`, cached briefly) and trust only the caller that gives them. Actors
  call each other with the in-process `INTERNAL_KEY`.
- **Open world:** the app's window loads `/play`. Without a session the page asks the app (`enter_world`), whose
  helper mints a one-time login code; the page redeems it for a session. The device token never leaves the app.
  A browser can be signed in with `/#code=…`. There is no web sign-up.
- **Linked computers** trade a link code (`mintLinkCode`, `redeemLinkCode`) for a token that can only sync:
  `requireSyncer` lets it `ingest` and read what the menu shows; `requireUser` refuses it everywhere else.
- **Phone pairing** (`mintPhoneLoginCode`, `core/src/pairing.ts`): a short single-use code shown as a QR, redeemed
  for a game session on the phone. Short codes are why redeeming is rate limited per player.
- **Admin:** `/admin#token=…` keeps the token in the browser (a fragment never reaches the server or its logs) and
  connects to `town` with it. `ADMIN_TOKEN` is compared in constant time, unset lets nobody in, and a short one
  fails the boot. Only `town`'s `admin*` actions accept that caller, and each change goes in `admin_log`.
- Live login codes, link codes and sessions are capped per player; the oldest go first.

## Actors: who owns what

| Actor | Key | Owns |
| --- | --- | --- |
| `player` | user id | Raw usage events (its own SQLite, deduplicated), devices, sessions, login and link codes; rolls a synced batch up into world days and reports them |
| `town` | `main` | Everything cold, joined in SQL: accounts, companies, daily rollups, the bag (`items`), the `ledger`, trades, the market, quests' frozen picks, awards, offices, the admin log |
| `world` | `main` | Everything live: who is where, rooms, rest spots, drops on floors, chat, the tick, the weather and other feeds, the jukebox, the poker table, the cars and the street races |
| `arcade` | `main` | Mini-game tables, invites, side bets, and settling the pot |
| `arena` | `main` | The shooter: who fights, the rounds, and the scoreboard's numbers |
| `match` | match id | One game being played: its rules, clock and each player's view |

**What RivetKit 3 deprecates, the actors do themselves:**

- **State** is one plain object in `c.vars.state`, kept by `Kept` (`actors/kept.ts`) in the actor's own SQLite as
  JSON, a row per top-level key (and for `world`, a row per player). A save writes the rows whose JSON changed, so
  nothing that changes the object has to say so. The exception is `world`'s players (`markDirty`): they are marked
  as they change, so a save serializes those, not every player. The object holds only what JSON does. Why not
  `c.state`: RivetKit's state was a write-through proxy that made every read in a tick a trap. A kept world from
  before a field existed gets it filled from `freshWorld()` on load.
- **When it is saved:** `player`, `arcade` and `match` save before each action answers (`saveAfterActions`), so
  what a caller was told is on disk. `world` saves every `SAVE_EVERY` ticks and when it sleeps.
- **Who a connection is** (`Caller`) is in `c.vars.callers`, set in `onConnect` and read with `callerOf(c)`.
- **Loops** (the world's tick, the arcade's sweep, a match's clock) start in `onWake` through `background` and end
  on `c.abortSignal`; `onSleep` waits for them and saves.

### `player`

`ingest` stores a batch, recomputes the touched world days and sends them to `town.report`, then tells `world` how
many agents are live and `arcade` in case a battle counts them. The numbers come from the user's own machine, so
they are bounded, not trusted: `validate.ts` drops events that are absurd or from the future, and each minute
counts for at most `USAGE_MINUTE_CAP` (the rest goes to `capped_daily`, which flags the account). The cap also keeps
every `SUM` under SQLite's 64-bit limit, where it would throw and take the leaderboards down. Ingests are rate
limited per player; a refused sync picks up where it stopped next time, so a big first sync is delayed, not lost.

Read `counted_events` for player totals, activity, battles and trophies. The underlying `events` table
also holds matched router copies so the player can recognize retries and reject conflicting counts.
During ingest, `server/src/router-usage.ts` checks the affected timestamps in the same transaction.
It pairs exact matches one for one and can restore a router row if a client revises its estimate.
All stored rows count toward `EVENTS_PER_DAY`, including copies hidden from the totals.

### `town`: derived, not stored

Coins, raid damage, quest pay and loot are worked out from the facts on every read, so a late sync still pays and
nothing has to be migrated when a rule's number changes:

- **The wallet** (`town/coins.ts`) is token coins per world day (`coinsForTokens`), podiums, quests, the streak
  multiplier, green hours, level, badge, trophy, raid and launch coins, minus `purchases`, plus the `ledger`. Only days from the
  user's sign-up day count, or a first sync of old logs would pay out and win podiums nobody else was around for.
- **Dated rules.** A rule that pays differently from some day keeps the old rule for the days before
  (`TOKEN_COIN_MULT_FROM`, `QUEST_MULT_FROM`, `STREAK_FROM`, `RAID_REWARDS_FROM`, `LOOT_ODDS_FROM`, …): since every
  wallet is worked out again from every day, raising a rate for all days would pay everyone again. A change to a
  rate needs a new `*_FROM` date, the deploy day.
- **The raid** (`core/src/raid.ts`, `town/raid.ts`) is computed from usage, cached for seconds (`raidsOf`).
- **Quests** freeze each day's picks and targets once (`quest_days`, `INSERT OR IGNORE`) so a later sync can't move
  them; pay is derived from rollups and those picks.
- **Loot** rolls are a hash of week, rung, user and item, so they are the same every time they are worked out; an
  item must be a row, so `grantLoot` inserts each drop once (primary key) when `town` works the raid out.
- **The ledger** records coins that move between players or out of the game (games, trades, the market, poker,
  treats, the fountain, admin edits). Every game or market ref sums to zero: no house cut, no house prize.
- **`serial`** (`c.vars.serial`) runs anything that reads a balance and then writes under one queue, in a
  transaction, so two tabs can't spend the same coin.
- Badge tiers and trophies are worked out from facts too; `badge_awards` only records when each was first seen,
  for the Hall of Fame and announcements (`town/awards.ts`).
- Every change a player could see is pushed to `world` (`town/sync.ts`), and kept leaderboards are dropped
  (`boardsChanged`).

### `world`: the live town

- **The tick** runs every `TICK_MS`. It sends each room its `moves`, sends head counts (`occupancy`) to every
  connection at most every `COUNTS_EVERY` ticks (sent every tick, a burst of joins stalled the world at a few
  hundred connections), and polls the feeds on their own timers. Someone's `info` goes only to their own tabs and
  whoever is in their room: the game reads it for nobody else.
- **What a tick costs.** `c.vars`, `c.conns` and `conn.id` are each a call into RivetKit's native side, so the world
  keeps its joined connections itself (`vars.tabs`, filled by `join`, emptied by `onDisconnect`) with an index of
  them, and an index of players by room, built on wake. When a player last did anything is memory only, or it would
  be a row written on every step. `server/test/world-tick.test.ts` holds the tick to a fixed number of context reads
  however full the room is.
- **`moves` is text** (`writeMoves`/`readMoves` in `core/src/world.ts`): written once per room and tick, because
  an event object is encoded again for every connection it goes to, and in a busy room that was most of the tick.
- **The limit is this process's one core.** On RivetKit 3 the engine is cheap; what runs out first is the world's
  own thread, mostly sending. `bun scripts/perf/load.ts` measures it. Tried and not kept: one broadcast per room
  (the tick got shorter, the process no cheaper: the work is sending to every socket); forking an actor as a
  restore point (the fork is a second live `town`); `moves` at 5 Hz (a little CPU for others' steps arriving later).
- **Drops** are in memory: `town` has every floor, and a waking world lays them again from `town.seed`. A dropped
  piece of furniture is part of the room's map (a dropped sofa seats), so `placeDrop` never puts one where it would
  block a door or leave anyone in the room with no way out; in an office, `cutsOff` keeps the door, desk and seats
  reachable.
- **Resting.** Closing the last tab sends you to bed, or to your desk while your agents run; idle while online, you
  doze. The Inn's offline sleepers are a count (`asleep`), not people, because everyone without a company sleeps
  there.

### `arcade` and `match`

Rules are pure (`core/src/games/`): each game is a `GameDef` over plain JSON, with a per-viewer `view` that hides
what a player mustn't see. `arcade` is the social side and the money: tables, invites, side bets, and `settle`,
which pays by place in integer coins (`games/payouts.ts`) and refunds a void game. Coins move only through `town`'s
ledger: `hold` is all or nothing, `pay` never pays more than a ref holds. `match` runs one game's tick and frames
and reports how it ended; reporting retries and settling twice pays once. The arcade calls off a stuck match and
refunds it. The Tokenmaxxing game pulls usage (`player.tokensBetween`) instead of adding it up, so re-sent or late
events can't double count.

### `arena`: the shooter

Carries what the fighters press to the rules (`core/src/fps/arena.ts`) and what comes of it back. Its loop runs from the
first one in to the last one out. All it keeps is the scoreboard's numbers, a row a player a day (`arena-stats.ts`),
counted in memory and written every few seconds. `world` lends it a player (`fpsEnter`: state `fps`, off seats and
out of rooms, not to be moved) and gets them back on their feet (`fpsLeave`). See _The shooter_.

## The client

- **Two renderers, one game.** The game draws through a `Renderer` (`web/src/game/renderer.ts`): `Renderer2D` wraps
  the canvas renderer (`render.ts`, the Low tier), and `create3D()` in `render3d/index.ts` is imported on demand so
  Three.js is never fetched on Low. `game/stage.ts` runs the loop, swaps renderers when the graphics settings
  change, caps the frame rate (idle, battery, a dozing town) and falls back to 2D if 3D fails. Clicks become tiles
  through the renderer's `pick`, so `game/input.ts` is the same for both.
- **State flows one way.** `net.ts` holds the connections and writes what the server sends into the client's world
  (`game/world.ts`) and the HUD's store (`store.ts`, read with `useSyncExternalStore`). React draws only the HUD;
  game state never passes through React. A panel is one case of the `Panel` union, so the compiler finds every
  place a new one must be handled.
- **The calm HUD** previews a corner card on hover or keyboard focus. Clicking its heading pins it open and a link
  inside opens the full page (`hud/CornerCard.tsx`). Each card and the stats strip remember their own pin in
  `hud/calm.ts`. The full HUD and the small-screen tray always show the contents.
- **Movement:** a step goes to one of the eight tiles round you; a diagonal costs as much more time as it is longer, and is
  only taken when both tiles beside it are open. Your own steps are predicted and corrected by the server. The server's echo of your position is a
  round trip late, so the tiles you walked off recently (`game/trail.ts`) are your own steps coming back, not the
  server moving you. Turning (`game/turn.ts`) walks only once a key has been held `TURN_DELAY_MS`, so a tap turns.
- **Two ways to see it.** From above, as it starts, or from behind yourself (V, _How you play_ in the settings); only the
  player switches, and a car, which has its own camera, leaves the choice alone. From behind it is `ChaseCamera`
  (`render3d/engine/chase.ts`), shared with the cars. Its arm (`engine/boom.ts`) checks the space behind you as you
  walk and turn, moving sideways, tilting or pulling closer to clear walls and roofs. Walking freely (`game/stroll.ts`),
  your figure moves between tiles and slides along walls. The client sends the steps between tiles, so the server
  and everybody else stay on tiles. A test runs it at every angle against the server's step budget. A clicked route can turn
  the camera behind you (`free.onPath`). Keys and sticks move relative to the camera and leave its heading alone.
  The mouse turns the camera and is given back to whatever needs a pointer (`game/mouse.ts`, a small state machine).
  Indoors the camera steps out through the outer wall at your back, and the room lowers that wall as it does for
  the view from above (`outOf`).
- **What E does and what the line at the bottom says are one chain** (`act(label, run)` in `game/prompt.ts`): a new thing to
  do goes through it, or it has no prompt.
- **World events read state, never simulate.** The street, holidays, the weather, the merchant and the like are
  pure functions of the clock (`skyNow()`), the server's state and the map, so every client draws the same thing
  with no server state. In 3D a room's `RoomView.frame` runs once a frame after the people (`LiveFrame`), and
  anything that moves is `userData.live` in a `userData.nobatch` group so batching leaves it alone.
- **Art is code.** Every 2D sprite is a palette-string grid baked into a canvas at runtime (`web/src/art/`); the
  3D models are built from a small kit (`render3d/kit/`), its materials drawn by a shader. The game ships no image
  assets.
- `web/src/storage.ts` wraps `localStorage` and falls back to memory, so private mode never throws.
- Graphics settings, hardware detection and the governor are pure and tested (`settings/graphics.ts`, `detect.ts`,
  `score.ts`, `governor.ts`). Auto never picks Ultra.

### The 3D renderer

- **Rooms** are built per room id from the core map the server says you are in: `registerRoom(kind, build)`
  (`render3d/rooms/rooms.ts`), so tiles, doors, seats and displays are the game's own. Hand-built rooms are their
  own chunk, fetched when you near a door (`registerRoomPrep` in `rooms/room-loaders.ts`, `preloadRoom`); the first
  frame needs only the town. Built rooms are kept in an LRU and freed with their textures (`engine/dispose.ts`).
- **Static batching** (`perf/bake.ts`): a room is thousands of tiny meshes. Roots marked `userData.bake` are watched
  for a few frames; whatever never moves is merged per cell into meshes sharing a material, and the originals stop
  updating. `userData.live` opts out, `userData.rigid` marks things that move as a whole (one draw each). Code that
  changes a room's shape after batching calls `invalidateBaked`. Small painted textures share an atlas
  (`perf/atlas.ts`).
- **What is in front** (`engine/front.ts`): of two surfaces on one plane the smaller piece is drawn a hair nearer, by a
  rank each merged piece carries, or they would flicker. `web/test/flicker.test.ts` builds the town, every room and
  every car and finds any that are left undecided.
- **Freezing** (`perf/freeze.ts`): a person standing, sitting or asleep is merged in that pose; past the tier's
  crowd size, or a few pixels tall, walkers and pets are drawn frozen too.
- **Shadows** on High and Ultra bake static casters once into a big map and draw moving ones into a small one every
  `shadowEvery` frames; Medium draws a disc under each person instead.
- **The full look** (High and Ultra; `setLook` in `engine/shade.ts`) is a patch on every toon material's prototype, so
  an asset never asks for it. Medium keeps three's own toon bands. What it adds:
  - **The light script** (`engine/lightscript.ts`): outdoors the sun, sky, ground and exposure come from a mood per hour
    (noon, golden hour, dusk, night) under a lid of cloud, not from the colours the room's own lights are set to.
  - **The light field** (`engine/lightfield.ts`): each room has a coarse 3D grid that knows how much sky each cell sees
    (from `SKY_DIRS` depth maps of its still geometry) and what the lamps and lit windows round it give, and a small
    picture of the lit floor from above for the light that bounces off it. No material loops over point lights: a
    `PointLight` or a `nightGlow` is found and folded into the grid. `userData.noLamp` keeps something out of it.
    A room already on screen that changes is worked out again `DIRS_A_FRAME` at a time. A flame is a card with a
    shader on it (`kit/fire.ts`), and lights the room the same way. People and pets take the shade warmer (`alive`).
  - **Materials** (`kit/cladding.ts`, `engine/surfaces.ts`): wood grain, brick, plaster and the like are layers of one
    texture array, drawn by a shader at start (still no image files). The kit's colours say what most things are made
    of; `clad(colour, material)` says it outright. It rides on each vertex of a static batch, so it costs no draws.
  - **The picture** (`engine/post.ts`): contact shade, bloom, edges and creases, water, wet ground, a room's waxed floor
    and the grade, all from one colour and one depth buffer. **Water is not a surface**: the camera is orthographic and
    water is flat, so the composite works out where each pixel's line of sight meets `WaterView.level`; whatever is
    lower in the depth buffer is seen through it, and reflections are found straight up the screen. The waves are one
    repeating tile drawn afresh each frame (`engine/waves.ts`). Mist lies on the ground the same way: a layer the line of
    sight runs through, lit by the light field's lamps. Rain is laid over the finished picture there too.
- **The island** (`town/terrain3d.ts`) replaces Medium's painted slab: the tiles still say what is where, a shader says
  what it looks like, and a player's world stays flat at height 0. `town/foliage3d.ts` grows a plant wherever a builder
  puts a `plant()` marker, `grass3d.ts` sows the lawns, `coast3d.ts` and `life3d.ts` are scenery. Leaves, grass and
  petals are lit once per vertex (`engine/flatlit.ts`). Their number follows the zoom and the tier (`RoomView.detail`,
  `PipelineOptions.growth`), so a leaf is never much smaller than a pixel.
- **The picture holds still on its pixels** (`engine/steady.ts`, both styles): the camera is slid by under half a pixel so
  that the world's origin lands on a pixel's corner, or every edge would crawl as the player walks. What it was slid by is
  put back as the picture is shown, or the player would tremble. The classic style's pixels are too big for that, so it
  draws the player and their pet as a layer of their own (`Pipeline.followed`).
- **What is drawn when** saves the most on a slow GPU: slips first, because they are cheap and hide a lot, then
  everything solid, the ground after that and the sky last (`renderOrder`), so what is hidden is never shaded.
- **People, pets and what they wear are the only blocks** (voxel gear, and `kit/blocky.ts` for the rest of them): the world round them keeps the shapes it
  was modelled in. Something else that should be blocky sets `userData.voxel`.
- **Tiers** (`perf/tiers.ts`, `applyGraphics`): Medium is plain geometry, no AO, smaller textures and the painted slab;
  High has the full look; Ultra, opt-in, adds tilt-shift, more samples and every blade of grass. A tier change rebuilds
  the rooms.
- **Budgets:** `render3d/perf/budgets.ts` holds draw calls, triangles, materials and texture memory per room and
  tier; `web/test/perf-budget.test.ts` builds every room headlessly and fails above them, and
  `bun scripts/perf/counts.ts medium --check` checks Medium (CI runs both). Raise a number only with a reason in the commit.
  `bun scripts/perf/game.mjs` measures the real game in Chromium.

## The desktop app and the helper

- `app/desktop/src-tauri/src/`: `helper.rs` runs the helper sidecar and speaks the NDJSON protocol in
  `core/src/protocol.ts` (a fixture written by `app/helper/test/protocol.test.ts` is decoded by the Rust tests, so
  drift fails on both sides); `tray.rs` is the menu bar, rebuilt after every sync; `world.rs` is the game window;
  `keychain.rs` keeps the device token in the OS credential store (dev builds use their own entry and state dir);
  `updates.rs` checks the latest release's `latest.json` and installs when no window is open; `mouse.rs` lets the
  shooter catch the mouse on a Mac, which wry's web view refuses by itself.
- **The page may ask the app only for a few things** (sign in, app updates, a link line), only from the server's
  origin: the capability is added in `lib.rs` because it names the server, and every other app command is denied.
  The server URL is baked in at build time (`TOKENMAXXING_SERVER_URL`); a release build refuses to build without it.
- **Android** (`app/android/`) is a WebView of `/play` with QR pairing; it syncs nothing.

### Linked computers

A second computer running agents syncs into the same player with a sync-only token (see _Auth_). It runs the same
`Helper` as the app through the CLI (`app/helper/src/cli.ts`), as a LaunchAgent or a `systemd --user` unit
(`service.ts`) that removes itself once its token is revoked. `/install.sh` (`server/src/install.sh`, served with the
server's origin filled in) fetches the binary for the OS and CPU and checks it against the latest release's
`SHA256SUMS`. Your own card lists your computers and removes them (`web/src/hud/Computers.tsx`); only the app's
window can make a link code.

## The town's layout

Three hands draw the town. The square with the Tavern, the pond and the mill is drawn by hand (`CORE` in
`core/src/town-tiles.ts`) and never moves: ten holidays, the snail, the race and the market stand on its tiles. Round it
the old town, the roads, the garage and the harbour are drawn by hand too, as data (`core/src/old-town.ts`), and so are the
two quarters east of them (`core/src/districts/`). The companies' houses the town places by itself on the ground that is
left.

- **`town-plan.ts` puts the houses down** one at a time, each on the nearest ground to the square it fits on, and treads a
  lane from its door to the nearest one, a pavement or a cobbled street included. What is drawn by hand is kept free first.
  A site looks only at the sites before it, so the server and every client work out the same town from the same plots, and
  nobody's house moves when somebody joins.
- **A company's plot (`companies.plot`) is its site's number**, given by the town (`freePlot`) and kept for good: a
  company that closes leaves a clearing, which the next new one gets. Plots from when the town was a grid of blocks are
  turned into sites once, by `movePlots` in `town/schema.ts`.
- **Houses face south or east** (`Front`): both fronts show from the default camera. Ask `stepOf(x, y)` for the tile
  outside a door and the two beside it; never assume it is the one below. 2D draws an east-facing house from its gable
  end (`sideHouse` in `web/src/art/buildings.ts`), 3D turns the model.
- **`town-tiles.ts` writes it all into the map** and fills in the rest: woods, meadows, hedges, boulders, low walls, lamps,
  by where a tile is and what is near it. No tree grows between a building and the camera (`VIEW_CLEAR`), and grass that
  scenery has shut in is planted over, so nothing can lie where nobody can walk.
- **South is the sea.** No house and no lane goes past `COAST`; the town grows every other way. The harbour is planks over
  water, and the 3D island is cut from the land, not from the map's box.
- **One list for the map, the walls and the picture.** Streets, sites, walls, gates and what stands about are data that the
  map, the solids (`fps/solids.ts`), both renderers and the big map all read. The models are built to the solids' heights
  (`TOWN_HEIGHTS`): move one with the other, or a car stops in thin air.
- **Cars stay out of the old town** and the quarters because something stands in the way: walls, hedges, houses, posts. There
  is no invisible line. `core/test/old-town.test.ts` floods the map with a circle as wide as the narrowest car and fails on
  a leak; and with one as wide as a motorcycle, which must get everywhere.

### Quarters and things to use

A quarter (`core/src/district.ts`) is a box of ground and a list of `Thing`s: where each stands, how high, what E says, and
for a good many what one can do with it (`use`). The old town has such a list too. A new quarter is one data file, one builder
(`BuildQuarter` in `render3d/town/quarter3d.ts`) and its 2D sprites.

A use is for show. The client says which way of the thing it used, `world` checks that the player stands by it, and passes it
on to everybody in town (`thingUsed`); what `stays` (a flag, lanterns) the world remembers for whoever comes later. What one
sees and hears hangs on `onThing(id, ...)` in `web/src/game/things.ts`; sounds are synthesised (`thing-sounds.ts`), quieter
with distance. Your own use shows at once, not when the server's word of it is back.

## Cars

Everybody drives in the same town as everybody walks in. `core/src/cars.ts` has the models, the seats and the wire format,
`core/src/drive.ts` how a car handles.

- **Three kinds.** The town's own are anybody's: bycykler in their racks, and one last Bybil (`BAYS`); a company's, bought by
  its owner from the company wallet, are for everybody who works there; your own is yours to drive, and others ride along.
  Cars are items (`car.<model>`), kept for good like a gun; the town's bycykel is none, for nobody sells one. They stand in
  `world`'s memory only: a waking world parks the town's and the companies' in their bays again.
- **The driver's client drives.** It runs `stepCar` each frame and reports where the car is (`carReport`); the world checks
  that nothing went further than its model can in the time gone by, nor into a wall, and answers with a correction when it
  did. Nothing of value hangs on where a car is, so this is enough, and driving feels the same on a slow line.
- **Everybody else's car is shown a moment ago** (`web/src/drive/fleet.ts`), like the shooter's fighters. News of cars goes to
  the town once a tick as text (`writeCars`), only for cars that changed.
- **Who is in a car is lent to it:** `PlayerState` `drive`, their tile the car's, so that rooms, chat and head counts go on
  working. Nobody is ever hit: whoever stands in the way is drawn stepping aside.
- **What a car runs into is what a bullet does**, `townSolids`, and the other cars.
- **What has two wheels is a car too**, by its `build` (`onTwoWheels`): bought, boarded, driven and reported the same way. It
  differs in being narrow, so `couldBeAt` asks for its own width and it gets through the gaps that stop a car; in being
  ridden in the open (`render3d/drive/bike3d*.ts`, `art/bikes2d.ts`), leant into its turns (`drive/motion.ts`); and in
  standing in nobody's way when it is parked, or one left in a gap in the wall would shut it. In a race it counts as wide
  as a car (`tuned`), which keeps it on the road.
- **The chase camera** is the one on foot from behind yourself, a second kind of perspective viewpoint beside the
  shooter's, on the same path through the pipeline.
- **The models** (`render3d/drive/car3d*.ts`) are lofted from a side view in the real car's metres, then set in the
  catalogue's box; `art/car-lines.ts` has the measurements the 2D sprites are drawn from too.

### Street races

A race is called on one of the courses in `core/src/races.ts`, for a stake or for nothing. Whoever enters is put on the
grid at the wheel, the lights go out, and the first through every gate and home takes the pot; onlookers bet on them.

- **`world` runs them, `town` has the coins.** `server/src/town-races.ts` is the race as plain functions, `actors/world.ts`
  moves the cars and asks for the money. Stakes and bets are held in the ledger under a ref each (`town/races.ts`), split
  with the arcade's own maths (`games/payouts.ts`) and handed out in one transaction that pays once however often it is
  asked. The races are memory: a waking world has `town` give back every coin still in one (`releaseRaces`).
- **The server counts the gates**, from where each driver says the car is, and takes the time between two reports by how
  far along the way the line was. A race's cars get less slack than others (`RACE_SLACK`), and none before the lights.
  The client counts too, so the next gate is there at once (`web/src/drive/race.ts`), and gives way when they differ.
- **The cars of a race go through one another** and through what is parked in the road: where the others are is a moment
  old, so a bump would be decided by the line. `level` races drive every car on one tune (`tuned`), on both sides.
- **A course is a line of corners.** Its gates, grid, map and length all come from that, and `core/test/races.test.ts`
  drives each one round the real town. The fixed ones go where `ROADS` does.
- **Town Limits grows with the town** (`core/src/town-limits.ts`): the cheapest way round for a car, where ground is dearer
  the further in from the outermost houses it lies, so it goes by the last streets on every side. While the town keeps
  within its roads there is none. `world` works it out when asked and keeps it until the town changes; a race carries its
  own `Route`, so a house that goes up meanwhile moves nothing under anybody's wheels.
- **Anybody can draw one** (`core/src/race-draw.ts`, `hud/drive/DrawCourse.tsx`): what goes over the line is where they
  pointed, and the server works the way out again from its own walls. Between two points it is the cheapest way for a car
  (`race-ways.ts`, which Town Limits goes by too), dead ends cut short, with gates close enough together that nobody
  leaves out a loop. In a street the grid stands in single file along the line. `surprise` thinks up winding ones, and
  offers only what `RaceDriver` got round.
- **Times are of a course as it was laid** (`layOf`, `course_times`): one that has grown or been moved since starts a new
  page in the book.
- **Practising is no race** (`core/src/practice.ts`, `server/src/town-practice.ts`, `web/src/drive/practice.ts`): no call, no
  coins, no lights and nothing in the book. Those at one course in one tune are in one practice, each on a clock of their
  own that starts as they pull away. `practise` and `practiseAgain` put the car at the start and answer where that is and
  which go it is (`SetOut`), so late news of the last go is known for what it is. One may practise while a race one has
  entered is still open; the grid ends it.

## The shooter

The same town at the same moment, through somebody's eyes. Who only walks it sees the fighters go by and can't be hit:
they are not in the arena at all.

- **The rules are pure and shared** (`core/src/fps/`): `body.ts` moves a body for one tick, `arms.ts` handles a gun for
  one, `solids.ts` is the town as boxes and posts, `rays.ts` casts through it. The server decides with them and a client
  runs the same ones a moment ahead (`web/src/fps/predict.ts`), so your own steps, shots and reloads are there at once
  and are hardly ever put right. Anything a tick depends on has to be in `Fighter` or the command, never in the client.
- **A client says only what is held down and where it looks.** The arena allows it as many ticks as have gone by, and
  casts each shot at where the others were when the shooter saw them (`rewound`, at most `REWIND_MS` back).
- **Everyone else is shown a moment ago** (`fps/others.ts`), by when they were somewhere (`Seen.age`) and not by when word
  of it came: steps reach the server in handfuls. A message in costs the server far more than one out, so the client
  gathers a few ticks to one (`SEND_EVERY`), and sends at once only for a shot.
- **`fps/live.ts` is what the picture is drawn from**, written once a frame by `fps/session.ts`; `fps/store.ts` is what
  the HUD (`hud/fps/`) shows. The renderer and the sounds only read. `fps/keys.ts` hears keys and mouse before the town.
  There is no cursor while you play (`isFighting`), whether or not the browser would let the mouse be caught; the pause
  menu and the chat have it back.
- **The picture** (`render3d/fps/`): `Eyes3D` is the camera, `Hands3D` your own gun in a sliver of the depth buffer so it
  never goes into a wall, `Fighters3D` everybody else, `Shots3D` what a bullet leaves behind. The composite has a second
  build for a perspective camera (`PERSPECTIVE` in `engine/post.ts`): water, mist and haze are worked out along each
  pixel's own line of sight. The still shadows are drawn once for the whole town, not in a box that follows you.
- **A Battle Royale** (`core/src/fps/royale.ts`) is the same arena with no sides, one life and a circle: anybody calls it
  from the side box or the pause menu, whoever is in the shooter when `LOBBY_MS` is up is in it, and the usual rounds
  start over when it is done. The circles are worked out from the last one backwards, so the next always lies inside the
  one before and the end is somewhere one can stand. Clients are told the ring that is and the one that comes, never the
  rest. The town hears of it through `world` (`fpsRoyale`).
- **A breakout** (`breakout.ts` has the numbers and what goes over the line, `breakout-sim.ts` the fight, `paths.ts` the
  way about town) lets this week's raid boss out through its gate, called like a Battle Royale and never at the same
  time as one. The arena runs it in place of the rounds, everybody on one side. It is the raid's boss both ways: what
  the town has done to it is what it comes out without (`softenedBy`), and what is shot off it stays off in the raid. So
  the boss's health and every hit on it are in tokens (`BOSS_HIT`), apart from what the guns do to people. When it is
  over, however it ended, the arena tells `town` (`fpsFought`), which keeps it in `raid_shots`, a row a player a day, up
  to `RAID_SHOTS_MOST`; `raidWeeks` adds it to the town's damage and to nobody's own, so it makes no raiders. Its foes
  are in every tick, shown a moment ago like anybody else; their orbs are told once and fly by themselves, and a client
  shows those, and what a foe is about to do, as they will be when its next step is heard (`fps/foes.ts`). A blow you
  saw coming is one you could dodge. Nobody kills it out here: beaten or out of time it runs home by the streets
  (`isLeaving`), and all of that fits in `BREAKOUT_PAUSE_MS`. The boss is the dungeon's own sculpture
  (`render3d/fps/foes3d.ts`): its size there and its shape in `breakout.ts` go together.
- **Bots make up the numbers** (`core/src/fps/bots.ts`): a bot is a player in the arena whose commands are thought up on
  the server instead of sent by a client, so every rule above holds for it, and nothing on the wire is new. It knows
  what it sees, hears and feels, and finds its way on a grid made from `solids.ts` (`paths.ts`). They fill each side up to
  `BOTS_A_SIDE` and make the sides even, and leave one by one, unseen, as people come; when the last person goes, so do
  they. A breakout is for people: they sit it out. How good they are is `skillOf`, who they are is `cast.ts`: negative
  ids, below the town characters'. Nothing between a person and a bot reaches the scoreboard. `FPS_BOTS=off` turns them
  off.
- **It never leaves 3D in the middle of a fight**: while you play, `graphics.runtime.shooter` holds the tier at Medium or
  above, and `fps/pace.ts` draws fewer pixels instead.
- **What stops a bullet is what you see**: a tree stands where `trunkAt` says in both. Change the size of a building or a
  prop in 3D and its box in `solids.ts` or `fronts.ts` goes with it.
- **Guns are bought once, with coins, at Arsenalet** (`core/src/locker.ts`): `gun.<id>` rows in the bag, never traded.
  Nobody goes indoors in a fight, so there it is a hatch in the wall (`fps/hatch.ts`, `arena.buy`). What somebody carries
  is worked out by the server from what they own and what they would like (`loadoutOf`).
- **Paint is a skin on one gun** (`core/src/skins.ts`), out of the case in Arsenalet: `paint.<index>` rows in the bag, traded
  like any case item, and append only. (`skin.<n>` is taken: that is the barber's.) The client asks for what it would like
  on each gun and the arena puts on what is owned (`skinsOf`); everybody hears of it in the roster. The paint itself is
  `render3d/fps/finishes.ts`: one painted sheet a finish, the same for the gun in your hands, across the square and in the
  bag. A knife can also be another knife (`knives3d.ts`), with tricks of its own.
- **Your agents call you back.** The helper reads the ends of agents' logs for a turn that begins or ends
  (`app/helper/src/agent-watch.ts`) and tells the server how many are at it and that one is done, never which project or a
  word of it (`core/src/agents-now.ts`). `world` keeps that in memory (`agents-counts.ts`) and passes it to that player's
  own tabs, and to nobody else's.
- **A gun** is a row in `core/src/fps/guns.ts`, a model in `render3d/fps/guns3d.ts` and a sound in `fps/sound-bank.ts`; the
  compiler asks for all three. Its place in `GUN_IDS` is in bags and on the wire: append only. `GUN_WALL` in
  `shoprooms.ts` hangs it in the shop.

## Rules worth knowing before a change

- **Look indices and item ids are persisted** (looks and bags). Each catalog has its own index range (listed at
  `itemAt` in `core/src/shop.ts`), and `core/test/item-ids.test.ts` fails if a shipped id disappears or changes
  meaning. Pet looks (`PET_VARIANTS`) and dances go by position: append only.
- **The client is served by the same server**, so client and server ship together; the only skew is a tab left open
  across a deploy, which reconnects to the new server.
- **"Today" is `Europe/Copenhagen`** for everyone (`core/src/range.ts`): world days, quests, the special, holidays.
- **Rate limits are in memory** (`server/src/rate-limit.ts`); each refusal is a `UserError` with a `code` the client
  can read.
- **Docs name constants, never their values.** Values move; the constant's header says what it is now.
- **A one-time pass over stored data says so where it is, and is deleted once it has run.** One in `town` or `world`
  can go after the deploy that ran it. One in `player` can go only when its completion marker is in every player's own
  database: a sweep that wakes the players skips the ones it can't reach.
- `ponytail:` in a comment marks a deliberate limit with the condition that would lift it.

## Where to make a common change

### A wearable or shop item

1. **Core:** add it to the catalog it belongs to (`core/src/wardrobe.ts`, `headwear.ts`, `editions.ts`,
   `costumes.ts`, a case pack built with `caseItems` in `case.ts`, …). Every catalog flows into `ITEMS` in
   `core/src/shop.ts`; its look index must be in that catalog's range. Run
   `UPDATE_ITEM_IDS=1 bun test core/test/item-ids.test.ts` to pin the new id.
2. **2D art:** hats and glasses by item id in `HATS`/`GLASSES` (`web/src/art/editions.ts`, which spreads each pack's
   table); outfits, held, back and pet gear through the wardrobe tables in `web/src/art/wardrobe.ts`; pets in
   `PETS` (`art/pet-base.ts`). The bag and shelf icon (`itemSprite`) follows from those.
3. **3D model:** `addGear({ "hat.<index>": … })` in a `render3d/people/gear3d*.ts` file, keyed by item id
   (`gearModels.ts`; a new file goes in `gear3d.ts`'s import list). Pets are built per species in `render3d/pets/`.
4. The 3D shops' shelves derive from core: nothing to add unless the item needs a showroom width or blurb
   (`render3d/shops/data/`). `web/test/gear3d-models.test.ts`, `wearables-2d.test.ts`, `wearables-3d.test.ts` and
   `core/test/shop.test.ts` fail on what is missing.

### A piece of furniture

A `Piece` with its own map character and an `art` id in its catalog (`COMPANY_FURNITURE` in `core/src/office.ts`,
`HOME_PIECES` in `home.ts`, `casePieces` for a case); its item is `furn.<ch>`. The 2D sprite is found by `art`
through `fancyPiece` (`web/src/art/furniture-fancy.ts` and the per-pack furniture files it reads), the 3D model by
the same id through `furnitureAsset` (`render3d/furniture/furniture3d.ts`). `web/test/item-parity.test.ts` checks
every piece has both, with the catalog's footprint, name and price.

### A holiday

- **The date:** `HOLIDAYS` in `core/src/holidays.ts` (`near` asks whether a day falls in a window round it).
- **A festive theme:** one entry in `FESTIVE` (`core/src/festive.ts`): its window and ramp, its NPC, its town and
  Tavern music (`music`, in the holiday's own core module; track ids are `festive-<id>-<room>`) and optional fog.
  Its tint, sky and greeting are one `LOOK` entry in `web/src/game/festive-palette.ts`, its HUD accent a
  `[data-festive]` rule in `hud.css`. The NPC's sprite is in `NPC_SPRITES` (`web/src/art/festive-npc.ts`) and its
  model in `NPC_MODELS` (`render3d/town/festive-npc3d.ts`). Everything asks `festiveWith` through
  `web/src/game/festive.ts` (`festiveInTown(id)` for town props), so the URL pin, the player's setting and
  `THEME_PIN` reach it. `core/test/festive.test.ts` and `web/test/festive-registry.test.ts` check every theme has
  what it needs.
- **Props in town:** their tiles and rules in `core/src/<holiday>.ts`. In 2D, a `TownEvent` (`draw`, `light`,
  `blocks`, `interact`) in `web/src/game/<holiday>.ts`, listed in `TOWN_EVENTS` (`game/town-events.ts`); `render.ts`
  and `input.ts` loop over that list. In 3D, a layer class in `render3d/town/<holiday>3d.ts` (most extend
  `Seasonal`, which builds on the first frame it is on and takes itself down after), listed in `TOWN_LAYERS`
  (`render3d/town/town-layers.ts`). Strings of bunting or lights use `buntingMeshes`.
- **Costumes:** in `core/src/costumes.ts` (sold round the holiday by `onSale`), with art and model as for any hat.
- **Server state** only if players act on it (the julekalender, the fastelavn barrel): a `town/<holiday>.ts` with
  its own table, like the other features below.
- **Blocking:** the client blocks a prop through its `TownEvent.blocks`; the server's `onProp` (`actors/world.ts`)
  blocks only the truck, barrel, bonfire and Nytår props. The two sets differ today.

### A room

Its map in `MAPS` (`core/src/maps.ts`, with its `MapId`), its id in `FIXED_ROOMS` (`core/src/world.ts`; numbered
rooms like `office:<id>` are a prefix there), and the way in and out in `portal`/`roomEntry`. 2D draws any map from
its legend (`LEGEND`, `web/src/art/objects.ts`). 3D needs a builder: `registerRoom` in its module and
`registerRoomPrep` in `rooms/room-loaders.ts`, then a budget in `render3d/perf/budgets.ts` for the perf test.

### A mini-game

1. `core/src/games/<id>.ts` exporting a `GameDef`; its id in `GameId` (`games/types.ts`) and it in `GAMES`
   (`games/index.ts`).
2. `web/src/games/<id>.tsx` (it gets `{ view, info, you, now, move }`), in `COMPONENTS`; optionally a table in
   `web/src/art/tables.ts` and `render3d/town/tables3d.ts`.
3. `core/test/games/<id>.test.ts`; `registry.test.ts` already checks every game's basics.

No server change: `arcade` and `match` run any `GameDef`.

### A server action

1. The logic as a plain function over `Sql` in `server/src/town/<feature>.ts`; a new table in a `migrate<Feature>`
   that `server/src/town/schema.ts` runs.
2. The action in `server/src/actors/town.ts` (or `world.ts` for live state): `requireUser(callerOf(c))`, a
   `RateLimiter` in `createVars` with `limit(…)`, refusals as `UserError` with a `code`, and anything that spends
   under `c.vars.serial` in a transaction. Validate input in `server/src/validate.ts` or core.
3. If players elsewhere should see it, push it to `world` (`town/sync.ts`). A return type the client reads is
   re-exported from `actors/registry.ts`.
4. The client calls it through `town` in `web/src/net.ts` and keeps the answer in `store.ts`.

### An external feed

A module in `server/src/` that reads through `readJson` (`server/src/feeds.ts`: a timeout, and null on any failure),
a parser in core, a timer in `world`'s tick (`<feed>At` and a `refresh<Feed>` that keeps the last value on null and
sends an event when it changes), and an optional `<FEED>=off` switch through `feedOff` listed in `.env.example`.
`FEEDS=off` covers it with nothing more. Tests stub `globalThis.fetch` (`server/test/stub-fetch.ts`).

## Known limits

Deliberate, and marked `ponytail:` where they live:

- one `world` actor for everyone: split it per room when hundreds are online at once (the protocol is already per
  room, but in one process the rooms share one core);
- rate limits, the badge sweep's dirty set and the Tavern's unflushed minutes are in memory, so a deploy resets or
  delays them;
- usage is reported by each user's machine: capped and flagged, but it can't be proven;
- a race takes its drivers' word for where they are, within the car's top speed and the gates, and stakes are capped;
- wallets are recomputed on every request; leaderboards are kept until something on them changes;
- a late sync can knock someone off a past podium after they spent the bonus;
- the logo download checks DNS before fetching, so DNS rebinding in between isn't caught.

## Tests

`bun run check` is typecheck, lint and every test; CI also builds and starts the server image and lints and tests the
Rust app. Actor tests start a real server per test process,
with its own engine, ports and data directory (`server/test/rivet.ts`), so they exercise the production code paths;
pure rules are tested in `core/test/` and `web/test/`, and town functions against in-memory SQLite
(`server/test/memory-sql.ts`). `server/test/repo-rules.test.ts` holds the repository's own rules.
