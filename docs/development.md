# Development

How the code fits together, and the repository map, are in [ARCHITECTURE.md](../ARCHITECTURE.md).

## Running it locally

Requires Bun (the version in `package.json`'s `packageManager`), Rust (stable) and the native
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

```bash
bun install --ignore-scripts
bun run prepare                        # the git pre-commit hook (typecheck + lint)
bun run dev                            # http://localhost:8787: the site, the game at /play; data in .data/rivet
bun run site:dev                       # the marketing site alone, with hot reload
bun run dev:seed                       # a few people, two companies, and a link that signs you in
bun run desktop:dev                    # the desktop app against localhost:8787
bun run check                          # typecheck, lint (Biome, bun fmt --check) and tests; CI also builds the image and the Rust app
bun run format                         # Biome's fixes, then bun fmt
(cd app/desktop/src-tauri && cargo test)   # the Rust side, including the protocol contract test
```

The game is bundled when the server starts and there is no hot reload: `bun run dev` restarts on server edits;
restart it after a web edit. Tests start their own servers.

Dev builds of the desktop app run the helper from source (a TypeScript change needs only an app restart), with
their own credential-store entry and state dir, so they never touch the installed app's account. Point one at
another server with `TOKENMAXXING_SERVER_URL=… bun run desktop:dev`.

To sync without the UI:

```bash
TOKENMAXXING_TOKEN=… TOKENMAXXING_SERVER_URL=http://localhost:8787 bun run helper:once
```

The CLI for linked computers runs from source too. Get a code from the app (or `player.mintLinkCode()`), and keep
it off your real config with `TOKENMAXXING_CLI_DIR` and off your real service with `TOKENMAXXING_NO_SERVICE=1`:

```bash
export TOKENMAXXING_CLI_DIR=.data/cli TOKENMAXXING_NO_SERVICE=1
bun app/helper/src/cli.ts link <code> --server http://localhost:8787 --no-service
bash app/helper/scripts/cli.sh dist/cli    # the release binaries, for every platform
```

### Test shards

CI splits the test files over several runners (the `test` job's matrix in `.github/workflows/ci.yml`). Bun cuts the
shards by how long each file took, from `.github/test-timings.json`. A new file needs no entry: it runs anyway, and
counts as an average one. When one shard takes much longer than the rest, measure again and commit the file:

```sh
bun test --parallel=2 --timings=.github/test-timings.json --update-timings && bun run fmt
```

### Linux and Windows

The desktop app builds on Linux (`.deb`, `.AppImage`; needs WebKitGTK 4.1, GTK/AppIndicator and D-Bus development
packages) and Windows x64 (an NSIS installer; needs the MSVC build tools and WebView2) with `bun run desktop:dev`
or `bun run desktop:build` on that OS. A local release build needs `TOKENMAXXING_SERVER_URL` set. Neither is built
in CI or released: only macOS is. Tokens stay in the OS credential store (Windows Credential Manager, or the Secret
Service with an unlocked keyring); there is no plaintext fallback. Sync state is in `%LOCALAPPDATA%/Tokenmaxxing`
or `$XDG_DATA_HOME/Tokenmaxxing`.

### Android

[app/android/README.md](../app/android/README.md) builds the companion APK and pairs it with your account.

## QA scripts

`scripts/qa/` drives the real game in headless Chromium: each script signs a throwaway player up on a local server
and opens `/play` as them (`scripts/qa/lib.mjs`). Playwright is a devDependency; its browser is downloaded once per
machine with `bunx playwright install chromium`.

```bash
bun run qa:serve                       # this checkout's server, in the background; prints its origin
bun run qa:modals                      # every modal, on the 2D and the 3D skin, into .data/qa/modals/
bun scripts/qa/tour.mjs                # walks through every room and checks each one draws
bun scripts/qa/fps.mjs                 # the shooter: two browsers fight, a third looks on
bun scripts/qa/breakout.mjs [tier]     # the raid let out, gun paint, and an agent that finishes meanwhile
bun scripts/qa/fps-bots.mjs            # one browser against the bots; needs FPS_BOTS=on bun run qa:serve
bun scripts/qa/drive.mjs [dir] [road|owned]   # two players and the cars: the ring road; their own and a company's
bun scripts/qa/bikes.mjs [bycykel|motor]      # two on a bycykel through the old town; the garage's motorcycles
bun scripts/qa/race.mjs [course] [--bycykel]  # a street race for coins, on 3D and 2D, with a bet on it
bun scripts/qa/practice.mjs [course]          # practising one alone, again, and with somebody who joins
bun scripts/qa/things.mjs [quarter]    # uses everything in town one can use, with somebody watching
bun scripts/qa/behind.mjs [tier]       # free walking, strafing, mouse look and a picture of each kind of room
bun scripts/qa/look.mjs                # looking about with the mouse from behind, without a click
bun scripts/qa/calm.mjs [tier]         # hover, pinning cards and stats, the tray, chat, V and Everything
bun scripts/qa/flicker.mjs [tier]      # what flickers in town as the camera moves (--view eye|above, --at x,y)
bun scripts/qa/<name>.mjs [tier]       # the rest; each file's first lines say what it checks
bun run qa:stop                        # stops this checkout's server
```

- **One server per checkout.** `qa:serve` takes a free port (the same one while it stays free) and keeps the
  server's pid, origin, admin token, log and data in `.data/qa/`. The scripts read the origin from there, so the
  main checkout and every worktree can run at once. `QA_ORIGIN=http://…` points them at another server.
- **The game is bundled when the server starts**, so the scripts refuse a server that started before your last
  change to `web/`, `server/` or `core/`. Run `qa:serve` again: it stops the server it started and starts the new
  code on the same port and data; `--fresh` empties the data too.
- **`qa:stop` stops this checkout's server and its engine, and no other.** A `pkill` by command line stops every
  worktree's.
- **Its settings** are quiet ones for looking at the UI: `FEEDS=off`, clear weather, an open raid, shops that sell
  from anywhere. Anything in the environment wins: `SKY_WEATHER=rain bun run qa:serve`.

Headless Chromium has no GPU here and draws WebGL on the CPU. Measured in the Tavern at 1280x800 and 1600x900:

| Tier (`openGame`'s `choice`) | Frames a second | A click takes |
| --- | --- | --- |
| `low` (2D canvas) | 60 | under 1 s |
| `medium` (3D) | 15 to 22 | about 1 s |
| `high`, `ultra` (3D) | 1 to 2 | 5 to 10 s |
| any, held still | 60 | about 1 s |

So a check that needs the 3D world moving runs on `medium`, which has the same HUD skin as High. For the HUD and
the modals on High or Ultra, `holdStill(page)` (`lib.mjs`) stops the world being drawn once it has a frame; the
HUD's own 3D (the Bag's preview, the item icons) still draws. `qa:modals` does this.

For the 3D renderer's numbers: `bun scripts/perf/counts.ts medium` (per-room draws and triangles against the
budgets) and `bun scripts/perf/game.mjs` (the real game under load).

## Server config

[`.env.example`](../.env.example) lists every variable the server reads and what it does;
`server/test/repo-rules.test.ts` fails when the code reads one it doesn't list. The file itself says why
the `RIVET*` ones must be real environment.

To keep a local server up on its own (for a tailnet game, say), `scripts/supervise.sh` runs
`bun server/src/main.ts` and restarts it when it exits. The environment is passed through; `SUPERVISE_LOG=path`
appends everything to a file.

```sh
PORT=8787 RIVETKIT_STORAGE_PATH=$HOME/tm-data SUPERVISE_LOG=$HOME/tm.log scripts/supervise.sh
```

## Releases

Commits follow [Conventional Commits](https://www.conventionalcommits.org) (PR titles are checked).
[release-please](https://github.com/googleapis/release-please) keeps a Release PR open. Merging it tags the version,
builds the desktop app (universal, signed and notarized, with `tauri-action`), attaches the `.dmg` and the
updater's files (`.app.tar.gz`, `.sig`, `latest.json`), notarizes the `.dmg` and attaches it again as
`Tokenmaxxing.dmg` (what the website's Download button fetches), attaches the CLI for linked computers
(`tokenmaxxing-{darwin,linux}-{arm64,x64}` and `SHA256SUMS`, which `/install.sh` fetches), and updates the cask in
`HansKristoffer/homebrew-tap`. Before that it checks what people will get: the downloaded `.dmg` and its app pass
Gatekeeper, and the published update's signature matches the app's public key.

Installed apps find the update through `latest.json` on the latest release (hourly), install it by themselves when
no window is open, and otherwise show an "Update" button in the game.

## Production

Railway builds the `Dockerfile` and deploys every push to `main`, a merged Release PR included. The image runs the
server compiled ahead of time with [`bun compile`](https://bun.com/docs/compiler/aot): `start.ts`, which starts the
Rivet engine and then `main.ts` (ARCHITECTURE.md, _Serving_). The site
and the game are at <https://tokenmaxxing.dk>; `/health` answers `{"ok":true,"version":"…"}`.

**The compiled server differs from the source in [a few ways](https://bun.com/docs/compiler/compatibility)**, and a
type error stops its build. CI builds the image and starts it. To run the whole suite against it:

```sh
bun run site:build && bun run server:build     # server/dist/
COMPILED_SERVER=server/dist/server bun run test
```

**One deploy at a time.** A new deploy replaces the one before it, also while that one is still starting, so a
merge that lands during a deploy can stop a release mid-start. Before merging into `main`, wait until the last
deploy is done:

```sh
gh api "repos/{owner}/{repo}/deployments?per_page=1" -q '.[0].statuses_url' |
  xargs gh api -q '.[0] | "\(.state) \(.created_at) \(.log_url)"'
```

`success` means the new server passed its health check; `in_progress` means wait. A release that does work on its
first start passes the health check before that work is over: wait for its last log line too.

**Logs** are in Railway's dashboard: the `log_url` that command prints (project `tokenmaxxing`, environment
`production`), under the deploy's Deploy Logs. They need a Railway login; without one, use the command above and
`/health`.

**The volume** (`/data`) holds the engine's store under `RIVETKIT_STORAGE_PATH` and the company logos. `main.ts`
refuses to start on a RivetKit 2 store that was never moved to RivetKit 3 (the move was release 1.20.0); RivetKit
2's `engine/db` and `.rivetkit-v2` are read by nothing and can be deleted.

Required repo settings: the variable `TOKENMAXXING_SERVER_URL`, and the secrets `MACOS_CERT_P12`,
`MACOS_CERT_PASSWORD`, `MACOS_SIGN_IDENTITY`, `NOTARY_APPLE_ID`, `NOTARY_TEAM_ID`, `NOTARY_PASSWORD`,
`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and `HOMEBREW_TAP_DEPLOY_KEY` (a write deploy key
on the tap repo). `app/desktop/scripts/set-signing-secrets.sh` uploads all but the last. The updater key lives in
`~/.tauri/tokenmaxxing.key`: losing it means installed apps can never update again.
