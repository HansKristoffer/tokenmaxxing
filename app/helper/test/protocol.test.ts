import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import type { AppState, Message } from "@tokenmaxxing/core/protocol.ts";

/**
 * Contract fixture: every field of every protocol message the desktop app
 * decodes. CI runs this before `cargo test`, whose helper.rs test decodes the
 * file, so a shape change on either side fails the build.
 */
const state: AppState = {
  phase: "ready",
  today: {
    tokens: 306_000_000,
    rank: 2,
    level: 5,
    sources: [
      { source: "claude_code", tokens: 250_000_000 },
      { source: "codex", tokens: 56_000_000 },
    ],
    prs: 3,
  },
  battle: {
    name: "Tokenmaxxing",
    place: 2,
    players: 4,
    tokens: 412_000_000,
    endsAt: 1_790_003_600_000,
    until: 1_790_003_780_000,
  },
  github: null,
  capy: "no_key",
};

const messages: Message[] = [
  { event: "state", state },
  {
    event: "state",
    state: { phase: "onboarding", today: null, battle: null, github: "signed_out", capy: null },
  },
  { event: "token", token: "12.tok_abc" },
  { event: "token", token: null },
  { id: 1, ok: true, result: null },
  { id: 2, ok: true, result: { code: "12.x" } },
  { id: 3, ok: false, error: "name_taken" },
  {
    id: 4,
    ok: true,
    result: { code: "12.y", command: "curl -fsSL https://x/install.sh | sh -s -- link 12.y" },
  },
];

test("the desktop app's contract fixture is up to date (a stale one is rewritten: commit it)", async () => {
  const path = fileURLToPath(
    new URL("../../desktop/src-tauri/tests/fixtures/messages.ndjson", import.meta.url),
  );
  const body = `${messages.map((m) => JSON.stringify(m)).join("\n")}\n`;
  const committed = await Bun.file(path).text();
  if (committed !== body) await Bun.write(path, body);
  expect(committed).toBe(body);
});
