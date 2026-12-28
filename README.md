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
      <strong>🏆 Leaderboards.</strong> Tokens, cost, agent hours, parallelism and pull requests, for today,
      the week, the month or all time.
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

**🚗 Cars.** Buy your own at the garage on Coast Road, from a Tokenota Corollama to a Debugatti Veyrun, and drive the
ring road with whoever gets in. A company buys cars from its wallet for everybody who works there.

**🚲 Bycykler and motorcycles.** Bycykler stand about town, free for anybody, with room for a friend on the luggage
rack. They go where no car can: through the gates and down the lanes of the old town. The garage has three with an engine,
from a Batch Maxxi to a YAMLha R1.

**🏁 Street races.** Call a race on one of the town's courses, for coins or just for the time, or draw your own on the
map: the line goes where a car can, and somebody drives it before you do. Out of ideas? Have it surprise you.
Everybody lines up on the grid, the lights go out, and the pot goes to whoever is home first; onlookers bet on their
favourite. Anything on wheels may enter, a bycykel too: on the same tune the driving decides, or everybody goes as they
were bought. Or practise first: pick a course and you are at its start, alone or with whoever else is at it, on a clock
of your own and as often as you like. Once the companies have outgrown the ring road there is Town Limits, which goes
round all of them and gets longer as the town grows.

**🏘️ A town to walk.** The old town has its clock tower, gates, terraces and harbour. Lille By next door is a
Danish village, and Nusantara Mini a small Indonesia with a gamelan you play together. Ring, hoist, toast and
light things as you go: everybody in town sees and hears it. Walk it from above, or from behind yourself (V).

**And more:** fish the town pond, with a saved journal and personal bests. Challenge anyone to a game in
the square (rock-paper-scissors for founders, Liar's Dice, a typing race, or **Tokenmaxxing**: who burns
the most real tokens in a set time), fight the weekly raid bosses with your synced tokens, and visit a
statue of whichever model leads LMArena. The town runs on
Aarhus's real clock, sun, weather and seasons, and keeps the Danish holidays.

## Privacy

Only **token counts, model names, timestamps, opaque ids and what Cursor charged** leave your computer.
Your prompts, code and messages never do. Everything you sync is public in the world: anyone can see your totals, cost,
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

`tokenmaxxing router` counts a personal router's SQLite history: it previews the file locally and sends only when you
say so. Read [Importing from a router](docs/routers.md) first.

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
