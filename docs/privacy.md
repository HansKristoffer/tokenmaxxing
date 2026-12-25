# Privacy: what leaves your computer

Only **token counts, model names, timestamps and opaque session/message ids** leave your computer, with what
Cursor charged for each request, when you sent a prompt (never its text) and, while the app runs,
[whose turn it is](#whose-turn-it-is). Message content never does. A [linked computer](../README.md#a-second-computer)
also sends its name and platform when you link it. The app reads local logs,
OpenCode's and Antigravity's local databases, Cursor dashboard usage and, with your API key, Capy's usage API:

| Source | Where |
| --- | --- |
| Claude Code | `~/.claude/projects/**/*.jsonl` (subagents included), and PostHog Desktop's agent sessions in `~/Library/Application Support/@posthog/posthog-code/claude/projects/**/*.jsonl` |
| Claude Cowork | `~/Library/Application Support/Claude/…/.claude/projects/**/*.jsonl` |
| Codex | `~/.codex/sessions/**/*.jsonl` and `~/.codex/archived_sessions/**/*.jsonl`, and PostHog Desktop's gateway runs in `~/Library/Application Support/@posthog/posthog-code/codex-home/*/sessions/**/*.jsonl`. A rollout named in `state_*.sqlite` (`threads.rollout_path`) is included when that file still exists under the Codex home. `threads.tokens_used` is one running total with no per-turn split, so it is not counted. Consumer ChatGPT chats that never write a Codex rollout have no local token ledger |
| Cursor | Dashboard usage API, including your own usage billed to a Cursor team you belong to; signs in using `cursorAuth/accessToken` from the local `state.vscdb` |
| Grok Bot | The same Cursor dashboard, for models `grok-bot` and `grok-bot-*`, including your own usage billed to a Cursor team. The Grok Bot app's weekly plan percent is not a token count and is not read, so Grok Bot stays at 0 until those dashboard rows exist |
| OpenCode | `~/.local/share/opencode/opencode.db` and `opencode-<channel>.db` (under `$XDG_DATA_HOME/opencode` when set, on every OS), plus the file `OPENCODE_DB` names: read-only, the `message` and `session_message` tables. Only ids, times, model names and token counts are selected; message content stays in the database. A reply is counted once it finishes |
| Antigravity | `~/.gemini/antigravity/conversations/` (or `ANTIGRAVITY_DATA_DIR`) and the Antigravity CLI's `~/.gemini/antigravity-cli/conversations/` (or `ANTIGRAVITY_CLI_DATA_DIR`), and those of each Antigravity T3 Code runs, under `~/.t3/userdata/providers/antigravity/` (or `T3_CODE_DIR`). Each `<id>.db` is opened read-only, and only the token counts, model names, ids and times are decoded from its `gen_metadata` and `steps` rows; the prompts beside them are skipped. Older encrypted `<id>.pb` conversations are asked from Antigravity's own language server on `127.0.0.1` while the app runs; only their usage is kept, and their prompts are not counted |
| Capy | Capy's usage API (`GET https://api.capy.ai/api/v1/usage/series`), with an API key you mint in Capy (Settings → API) and put in `CAPY_API_KEY` or `~/.config/tokenmaxxing/capy-api-key` (under `$XDG_CONFIG_HOME` when set), one key per line. Capy runs its agents in its own cloud, so nothing about its usage is on disk. Your Capy user id comes from `CAPY_USER_ID`, else the `userId` the Capy desktop app saves in `session-credential.json` (or `CAPY_DATA_DIR`), else the organization's only member |
| OmniRoute and 9Router | Only with the CLI's `router` command, from a SQLite file you name. Reads usage fields from OmniRoute's `usage_history` or 9Router's `usageHistory` to summarize successful and excluded requests. The default preview stays local. Only successful requests with tokens are eligible. With `--send-untracked`, sends the source, model label, timestamp, token counts, a session label equal to the source and a hash of the source, row ID, timestamp and model. No account IDs, API keys, connection names, request bodies or file paths are selected. Only use personal histories with inclusive prompt counts. Cache reads and writes are split out of prompt tokens. Reasoning is part of the completion total. |
| GitHub | PRs you opened, on every account the `gh` CLI is signed in to (github.com and Enterprise), or else with the github.com login git saved for HTTPS (at most every 15 minutes); only a hash of each PR's URL and when it was opened are sent. The menu says when neither is there |

Cursor must be installed and signed in. Its session credential is read locally and sent only to
`cursor.com`; it is never uploaded to Tokenmaxxing or saved in sync state. Every 15 minutes, the helper
fetches paginated input, output, cache-write and cache-read counts, and what Cursor charged for each
request, from the dashboard, using the
[authentication approach from cursorbar](https://github.com/c-johannesen/cursorbar). The first sync requests
all history available from Cursor, sending pages of up to 1000 events as they arrive; later syncs
re-read seven days to catch delayed usage. The personal dashboard misses usage a team plan bills to
the team, which is where Grok Bot rows show for those accounts, so
[llm-usage-extraction](https://github.com/HansKristoffer/llm-usage-extraction) also lists your teams
(`POST /api/dashboard/teams`), reads your user id in each (`POST /api/dashboard/team`) and requests
`get-filtered-usage-events` with that `teamId` and `userId`. A team row is kept only when
`owningUser` is you, so teammates' usage is never counted. A row both reads return has the same
message id and counts once. No public
Cursor profile is required. Requests without a token breakdown are skipped. API failures retry on the
next sync without advancing the checkpoint or falling back to text estimates. Existing estimates are
replaced on world days with dashboard events; earlier days remain as previously synced.
Grok Bot models on that dashboard are stored as Grok Bot, not Cursor. An older checkpoint re-reads
history once so rows that used to be skipped are included.

Capy's key is read locally and sent only to `api.capy.ai`; it is never uploaded to Tokenmaxxing or saved in
sync state (only a hash of it names its checkpoint). At most every `CAPY_EVERY_MS` (`core/src/sync/collect.ts`)
the helper asks for your own user's model usage per hour, thread and model (`userIds` is your id, so teammates'
usage is never counted): `FIRST_WINDOW_MS` back the first time, then from `SETTLE_MS` before the last read
(`core/src/sources/capy.ts`), because Capy says recent hours change while usage settles. Each hour of a model in a thread is one event, and a re-read hour keeps the larger numbers. Capy's
machine time, images and PR reviews are not model turns of yours and are skipped. Whether a member's key may read
usage, or only an admin's, is Capy's call: a key that can't is logged and skipped. `tokenmaxxing capy <key>` and the
Capy field on your card in the app ask Capy for your last hour of usage with the key before they save it, and
save nothing when Capy refuses. A key pasted in the game window goes to the app on your computer, never to
the Tokenmaxxing server.

Router imports are manual. The CLI keeps a limited history of upload attempts in `router-history.sqlite`
in its configuration directory. It records the router, time window, status and aggregate counts.
No database path, event IDs, model names or link credentials go into that history. Unlinking
removes the local history. Usage already sent stays on your account.

Other installed sources are read automatically. **Everything is public in the world:** anyone can see your
totals, cost, parallelism, models and daily activity, and the leaderboard ranks everyone. So are your bio and the badges you pin
to your card (a bio is one line and can be reported), when you work, and your time in the Tavern.

**Company websites.** When a company's owner sets its website, the server asks
[Firecrawl](https://firecrawl.dev) to read that site's colours and logo, sends the company's name, its website and
the site's colours and style to Claude to pick the house's colours, and keeps a copy of the logo. Only the company's public website is involved; nobody's usage
data is sent anywhere for this.

**Weather.** The server asks [Open-Meteo](https://open-meteo.com) for Aarhus's weather (temperature, visibility, wind,
cloud, rain) every 15 minutes and for its pollen count ([air-quality API](https://open-meteo.com/en/docs/air-quality-api))
every hour, once for the whole world. Only the town's coordinates are sent.

**Other public feeds.** The server also reads, once for the whole world: LiteLLM's model prices (daily),
west Denmark's power grid from [Energi Data Service](https://www.energidataservice.dk) (green hours and prices),
Claude's and OpenAI's public status pages (the outage picnic), and OpenRouter's public model list (the launch
stand and the model graveyard). Nothing about players is sent to any of them.

**GitHub stars.** The server reads this repo's star count from GitHub's public API four times an hour, for the
star counter on the square. Nothing about players is sent.

**The statue of the #1 model.** Four times a day the server reads the top of
[LMArena's published leaderboard](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) (its
Hugging Face dataset, CC BY 4.0, no key) and puts the Text Arena's #1 on the plinth. It is the only one of the
candidates that is official, public and machine-readable. lmarena.ai itself is behind Cloudflare, Artificial
Analysis needs an API key, OpenRouter's rankings measure tokens spent rather than quality, and SWE-bench ranks
agent systems. If a read fails, the last leader stays up, and the admin page can pin another model over it.
Nothing about you is sent.

**Requests in the Tavern.** Anyone can read a request you post there. The server can also forward a new one, with your
player id, name, the text and the time, to a webhook its owner has set, so an agent can start on it.

**Linked computers.** `tokenmaxxing link` sends the computer's hostname (or the name you give with `--name`) and its
platform. The server keeps them, with when it was linked and last seen, until you remove the computer. Only you see
the list.

## Whose turn it is

So the game can tell you to come back, the app (and `tokenmaxxing run` on a linked computer) notices when a turn
begins and ends in the Claude Code, Claude Cowork and Codex logs above (`app/helper/src/agent-watch.ts`). It reads
what was added to a log for each line's kind, stop reason and time. It sends how many agents are in the middle of
a turn, and for each one that finishes: which of the three tools, how long the turn took and when it was done.
No project, path, title or text goes with it. Only your own open game tabs hear it, not even your company. The
server holds it in memory, for no longer than `REPORT_STALE_MS` (`core/src/agents-now.ts`) after a computer last
said it, and stores none of it.
