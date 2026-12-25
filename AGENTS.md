# tokenmaxxing

A multiplayer town for people who run AI coding agents: a Bun server with Rivet actors (`server/`), the game
in 2D canvas and 3D (`web/`), the rules both share (`core/`) and a Tauri desktop app (`app/`).
[ARCHITECTURE.md](ARCHITECTURE.md) says how it fits together and where to make a common change.
[docs/development.md](docs/development.md) has setup, server config, QA, releases and production.

## Checks

`bun run check` is typecheck, lint and tests; the tests start their own servers. CI runs those, and also builds the
server image and lints and tests the Rust app.

## Looking at the game

The QA scripts (`scripts/qa/`) drive the real game in headless Chromium:
[QA scripts](docs/development.md#qa-scripts).

- `bun run qa:serve` starts this checkout's server on its own port; the scripts find it by themselves, and refuse
  it once `web/`, `server/` or `core/` has changed since it started (run `qa:serve` again).
- `bun run qa:stop` stops this checkout's server. Other worktrees run theirs at the same time: never `pkill`.
- `bun run qa:modals` screenshots every modal, on the 2D and the 3D skin, into `.data/qa/modals/`.
- Headless, High and Ultra draw 1 to 2 frames a second. For HUD and modal work, `holdStill(page)` from
  `scripts/qa/lib.mjs` gives 60; for a check that needs the 3D world moving, use `medium`.

Scratch files (a plan, a ledger) go in `.plans/`, which git ignores.

## Docs

Docs and comments name constants, never their values: values move. Don't run `bun fmt` on `.md` files.

## Releases and production

- PR titles are Conventional Commits. Merging release-please's Release PR is the release.
- Railway deploys every merge to `main`, and a new deploy replaces one that is still starting: wait for the
  previous deploy to finish before merging ([Production](docs/development.md#production) has the command).
