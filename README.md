<p align="center">
  <img src="site/public/icon.png" width="96" alt="The Tokenmaxxing app icon" />
</p>

<h1 align="center">tokenmaxxing</h1>

<p align="center">
  <strong>A tiny multiplayer town for people who run AI coding agents.</strong><br />
  Your tokens become a character, a house and a place on the leaderboard.
</p>

<p align="center">
  <a href="https://github.com/HansKristoffer/tokenmaxxing/releases/latest/download/Tokenmaxxing.dmg"><strong>Download for macOS</strong></a>
  ·
  <a href="https://tokenmaxxing.dk">Website</a>
  ·
  <a href="ARCHITECTURE.md">Architecture</a>
</p>

![The town square: players chatting round the fountain, with company houses and the Tavern around it](site/public/shots/hero.webp)

Reads your usage from Claude Code, Claude Cowork, Codex, Cursor, Grok Bot, OpenCode, Antigravity, Capy and
your pull requests on GitHub.

## Install

```bash
brew install --cask hanskristoffer/tap/tokenmaxxing
```

Open **Tokenmaxxing** and pick a name. It lives in your menu bar, syncs in the background and shows
today's tokens next to the ⚡. Choose **Open world** to step into town. The app keeps itself up to date.

## What's in town

<table>
  <tr>
    <td width="50%">
      <img src="site/public/shots/square.webp" alt="The town square" /><br />
      <strong>🏘️ A town you walk around in.</strong> Walk the streets, chat with whoever is in the same room
      and open anyone's card to see their numbers.
    </td>
    <td width="50%">
      <img src="site/public/shots/house.webp" alt="A player's office" /><br />
      <strong>💻 Your agents, out in the open.</strong> When you're away, your character sits at a desk while
      your agents run and sleeps in bed when they don't.
    </td>
  </tr>
  <tr>
    <td>
      <img src="site/public/shots/company.webp" alt="A company house" /><br />
      <strong>🏢 Companies.</strong> Start one or ask to join one. Its house gets your brand's colours and logo,
      and grows from a cellar hatch to a mansion as your team burns more tokens.
    </td>
    <td>
      <img src="site/public/shots/tavern.webp" alt="The Tavern" /><br />
      <strong>🍺 The Tavern.</strong> A barkeep, a free daily special, daily quests, a Hall of Fame and a
      basement net cafe full of arcade cabinets. A lute-and-flute duo plays medieval chiptunes from 16:00.
    </td>
  </tr>
  <tr>
    <td>
      <img src="site/public/shots/shops.webp" alt="The shops" /><br />
      <strong>🛋️ Shops you walk into.</strong> Spend the coins you earn from AI use on furniture, clothes,
      haircuts and pets that follow you around.
    </td>
    <td>
      <img src="site/public/shots/leaderboard.webp" alt="The leaderboard" /><br />
      <strong>🏆 Leaderboards.</strong> Tokens, cost, parallelism, peak agents and tokens per active hour, for
      today, the week, the month or all time.
    </td>
  </tr>
</table>

**🎯 FPS mode.** Pick it at the side and see the same town through your own eyes, gun in hand: Tabs against
Spaces, or everybody against everybody in a Battle Royale, or all together against this week's raid boss, let
out into the square and weaker for every token the town has burned on it. What you shoot off it there stays
off in the raid. When too few of you are in, bots named after famous entrepreneurs make up the numbers, so
there is always somebody to play against. Guns, camouflage and a case of gun paint are at Arsenalet. When one
of your agents finishes its turn, the game says so. Whoever is only out for a walk can watch, and can't be
hit.

**🚗 Cars.** Take one of the town's free cars or buy your own at the garage on Coast Road, from a Tokenota
Corollama to a Debugatti Veyrun, and drive the ring road with whoever gets in. A company buys cars from its
wallet for everybody who works there.

**🏘️ A town to walk.** The old town has its clock tower, gates, terraces and harbour. Lille By next door is a
Danish village, and Nusantara Mini a small Indonesia with a gamelan you play together. Ring, hoist, toast and
light things as you go: everybody in town sees and hears it. Walk it from above, or from behind yourself (V).

**And more:** fish the town pond, with a saved journal and personal bests. Challenge anyone to a game in
the square (rock-paper-scissors for founders, Liar's Dice, a typing race, or **Tokenmaxxing**: who burns
the most real tokens in a set time), fight the weekly raid bosses with your synced tokens, and visit a
statue of whichever model leads LMArena. The town runs on
Aarhus's real clock, sun, weather and seasons, and keeps the Danish holidays.

## Privacy

Only **token counts, model names, timestamps and opaque ids** leave your computer. Your prompts, code
and messages never do. Everything you sync is public in the world: anyone can see your totals, cost,
models and daily activity.

Exactly what is read and sent: [docs/privacy.md](docs/privacy.md). How every number is counted:
[docs/stats.md](docs/stats.md).

## A second computer

Running agents on a Mac mini or a Linux box too? In the app, choose **Link a computer…** (in the menu bar,
or on your own card in the game). It gives you a command to run on the other machine, valid for 10 minutes:

```bash
curl -fsSL https://<server>/install.sh | sh -s -- link 42.Xk3…
```

It installs the `tokenmaxxing` command (macOS or Linux, in `~/.local/bin`), sends that machine's history
and keeps syncing in the background. Then use `tokenmaxxing status`, `sync`, `logs`, `capy` and `unlink`.
A linked computer can only send usage: it can't chat, spend coins or open the world.

## OmniRoute and 9Router

Preview a personal router's SQLite history locally with the CLI. Use a consistent SQLite backup
(including any pending WAL changes) or a trusted read-only database. No router is discovered or synced
in the background.

```sh
tokenmaxxing router omniroute /path/to/storage.sqlite
tokenmaxxing router 9router /path/to/data.sqlite --from 2025-05-01T00:00:00Z --until 2025-06-01T00:00:00Z
```

The preview shows the UTC window, eligible requests and tokens, excluded rows and possible duplicates
within the file. It can't see your account. A window includes the start and excludes the end. Split
large histories into windows of at most `MAX_IMPORT` eligible requests. Use a final snapshot whose
prompt counts include cache reads and writes. Rows with both prompt and completion at zero are
skipped before reading cache details. The preview lists possible duplicates without dropping them.

Only for traffic you own and have **not** counted elsewhere, repeat the command on a linked computer
with `--send-untracked`. A server with router support is required. Avoid shared gateways and exclude
periods already tracked by another source. A client and a router rarely share a request ID. The server
matches router records one for one across sources by millisecond, known model label, total prompt
and output. It counts the client copy when available, otherwise the first router copy. It keeps
matching rows for replay checks. Clock differences, aliases and different accounting can hide a
match, and independent calls can look alike.

Check batch progress during the upload or run `tokenmaxxing router history` afterwards on this
computer. The history shows local upload attempts and acknowledgements. Your profile uses Copenhagen
days and the server's usage limits. Check the profile to see how much your score changed.

If a batch fails, earlier batches may have arrived. Retry the same snapshot with the same window.
Replaying unchanged rows adds no tokens. If a submitted row has the same identity and different
token counts, the server rejects that batch. Check the original snapshot before retrying. Deleting
a row from the file or reducing its usage to zero does not retract it from the account. Changing a
row ID, timestamp or model gives the request a new identity and can double count it.
See [privacy](docs/privacy.md) for the fields read and sent.

## Capy

Capy runs its agents in its own cloud, so there's nothing on disk to read: Tokenmaxxing asks Capy's usage
API for your own usage, with a key of yours. Make one in Capy (**Settings → API**) and paste it into the
app: **Connect Capy…** in the menu bar (there when the Capy app is on your Mac and no key is saved yet), or
your own card in the world, **Stats**, **Capy**. The app checks the key with Capy before it
saves it. Or, with the key copied, run:

```bash
(umask 077 && mkdir -p ~/.config/tokenmaxxing && pbpaste > ~/.config/tokenmaxxing/capy-api-key)
```

It takes the key off the clipboard, so the key never lands in your shell history. Capy usage shows up
within a few syncs. On a linked computer, `tokenmaxxing capy <key>` (or `… | tokenmaxxing capy`) checks
the key with Capy before saving it. The key stays on your computer: [docs/privacy.md](docs/privacy.md).

## Development

[docs/development.md](docs/development.md) has setup, the QA scripts, server config, releases and
production; [ARCHITECTURE.md](ARCHITECTURE.md) says how it all fits together and where to make a change.

## License

MIT. Based on [anaralabs/tokenleader](https://github.com/anaralabs/tokenleader).
