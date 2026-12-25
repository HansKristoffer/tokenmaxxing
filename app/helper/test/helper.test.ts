import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { existsSync } from "node:fs";
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentsNow, AgentsReport } from "@tokenmaxxing/core/agents-now.ts";
import type { AppState, Command, Message } from "@tokenmaxxing/core/protocol.ts";
import { eventually } from "../../../server/test/eventually.ts";
import { as, client, origin, signUp } from "../../../server/test/rivet.ts";
import { Helper } from "../src/helper.ts";

let dir: string;

/** Distributes over the union, so each command keeps its own fields. */
type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

/** A Claude Code turn of 15 tokens. */
const usageLine = (id: string) =>
  `${JSON.stringify({
    type: "assistant",
    sessionId: "s1",
    timestamp: new Date().toISOString(),
    message: { id, model: "claude-haiku-4-5-20251001", usage: { input_tokens: 10, output_tokens: 5 } },
  })}\n`;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "tm-helper-"));
  process.env.CLAUDE_CONFIG_DIR = join(dir, "claude");
  process.env.CODEX_HOME = join(dir, "codex");
  process.env.CURSOR_DATA_DIR = join(dir, "cursor");
  process.env.CLAUDE_COWORK_DIR = join(dir, "cowork");
  process.env.POSTHOG_DESKTOP_DIR = join(dir, "posthog");
  // OpenCode's database is under $XDG_DATA_HOME/opencode.
  process.env.XDG_DATA_HOME = join(dir, "data");
  // Antigravity's conversations, and the language server it asks about older ones.
  process.env.ANTIGRAVITY_DATA_DIR = join(dir, "antigravity");
  process.env.ANTIGRAVITY_CLI_DATA_DIR = join(dir, "antigravity-cli");
  process.env.T3_CODE_DIR = join(dir, "t3");
  // No Capy key and no Capy app, whatever this computer has.
  process.env.XDG_CONFIG_HOME = join(dir, "config");
  process.env.CAPY_DATA_DIR = join(dir, "capy");
  process.env.CAPY_API_KEY = "";
  await mkdir(join(dir, "claude", "projects", "p"), { recursive: true });
  await writeFile(join(dir, "claude", "projects", "p", "s1.jsonl"), usageLine("m1"));
});

afterEach(async () => {
  for (const k of [
    "CLAUDE_CONFIG_DIR",
    "CODEX_HOME",
    "CURSOR_DATA_DIR",
    "CLAUDE_COWORK_DIR",
    "POSTHOG_DESKTOP_DIR",
    "XDG_DATA_HOME",
    "ANTIGRAVITY_DATA_DIR",
    "ANTIGRAVITY_CLI_DATA_DIR",
    "T3_CODE_DIR",
    "XDG_CONFIG_HOME",
    "CAPY_DATA_DIR",
    "CAPY_API_KEY",
  ]) {
    delete process.env[k];
  }
  await rm(dir, { recursive: true, force: true });
});

/** Stands in for the watch on this computer's agents: whether it's on, and a way to have it say something. */
function fakeWatch() {
  const watch = {
    on: false,
    starts: 0,
    say: (_: AgentsReport) => {},
    make: (onChange: (report: AgentsReport) => void) => {
      watch.say = onChange;
      return {
        start: () => {
          watch.on = true;
          watch.starts++;
        },
        stop: () => {
          watch.on = false;
        },
      };
    },
  };
  return watch;
}

function harness(capyFetch?: typeof fetch, watch?: ReturnType<typeof fakeWatch>) {
  const messages: Message[] = [];
  const helper = new Helper({
    statePath: join(dir, "state.v2.json"),
    githubAccounts: null,
    agentWatch: watch?.make ?? null,
    ...(capyFetch ? { capyFetch } : {}),
    write: (m) => messages.push(m),
    log: () => {},
  });
  let id = 0;
  const send = async (cmd: WithoutId<Command>) => {
    const withId = { ...cmd, id: ++id } as Command;
    await helper.handle(withId);
    return messages.find((m) => "id" in m && m.id === withId.id) as Extract<Message, { id: number }>;
  };
  const lastState = () =>
    (messages.filter((m) => "event" in m && m.event === "state").at(-1) as { state: AppState }).state;
  return { helper, messages, send, lastState };
}

const init = (token: string | null) => ({ cmd: "init" as const, token, serverUrl: origin });

describe("helper", () => {
  test("sync now acknowledges a long backfill before it finishes", async () => {
    const { helper, send } = harness();
    const pending = Promise.withResolvers<void>();
    const ticking = spyOn(helper, "tick").mockImplementation(() => pending.promise);
    try {
      expect(await send({ cmd: "syncNow" })).toMatchObject({ ok: true });
      expect(ticking).toHaveBeenCalledTimes(1);
      pending.resolve();
      await pending.promise;
    } finally {
      pending.resolve();
      ticking.mockRestore();
      helper.stop();
    }
  });

  test("slow periodic work shares one sync and refresh across repeated polls", async () => {
    const { helper } = harness();
    const sending = Promise.withResolvers<void>();
    const refreshing = Promise.withResolvers<void>();
    const sync = spyOn(helper, "syncOnce").mockImplementation(() => sending.promise);
    const refresh = spyOn(helper, "refresh").mockImplementation(() => refreshing.promise);
    try {
      const first = helper.tick();
      expect(helper.tick()).toBe(first);
      expect(sync).toHaveBeenCalledTimes(1);
      sending.resolve();
      await Promise.resolve();
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(helper.tick()).toBe(first);
      expect(sync).toHaveBeenCalledTimes(1);
      refreshing.resolve();
      await first;
      await helper.tick();
      expect(sync).toHaveBeenCalledTimes(2);
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      sending.resolve();
      refreshing.resolve();
      sync.mockRestore();
      refresh.mockRestore();
      helper.stop();
    }
  });

  test("a failed poll releases the periodic run for the next attempt", async () => {
    const { helper } = harness();
    const sync = spyOn(helper, "syncOnce").mockResolvedValue(undefined);
    const refresh = spyOn(helper, "refresh")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined);
    try {
      await expect(helper.tick()).rejects.toThrow("offline");
      await helper.tick();
      expect(sync).toHaveBeenCalledTimes(2);
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      sync.mockRestore();
      refresh.mockRestore();
      helper.stop();
    }
  });

  test("onboarding → sign up → my usage reaches the world", async () => {
    const { helper, messages, send, lastState } = harness();
    await send(init(null));
    expect(lastState().phase).toBe("onboarding");

    const name = `helper${Date.now().toString(36)}`;
    const r = await send({ cmd: "signUp", name });
    expect(r.ok).toBe(true);
    const tokenMsg = messages.find((m) => "event" in m && m.event === "token") as { token: string };
    expect(tokenMsg.token).toMatch(/^\d+\./);

    await helper.syncOnce();
    expect(helper.state.phase).toBe("ready");
    await helper.refresh();
    // The menu bar's count.
    expect(helper.state.today).toMatchObject({
      tokens: 15,
      rank: expect.any(Number),
      sources: [{ source: "claude_code", tokens: 15 }],
      prs: 0,
    });
    expect(helper.state.battle).toBeNull();
    helper.stop();
  });

  test("a taken name comes back as a stable error code", async () => {
    const taken = await signUp("taken");
    const { send } = harness();
    await send(init(null));
    expect(await send({ cmd: "signUp", name: taken.name })).toMatchObject({ ok: false, error: "name_taken" });
  });

  test("open world: a single-use code that signs the game window in", async () => {
    const u = await signUp("world");
    const { helper, send } = harness();
    await send(init(u.token));
    const { code } = ((await send({ cmd: "openWorld" })) as { ok: true; result: { code: string } }).result;
    const player = client.player.get([String(u.userId)]);
    const session = await player.redeemLoginCode(code);
    expect(session).toMatch(new RegExp(`^${u.userId}\\.`));
    await expect(player.redeemLoginCode(code)).rejects.toThrow();
    helper.stop();
  });

  test("link a computer: a code, and the line that uses it on the other computer", async () => {
    const u = await signUp("linkapp");
    const { helper, send } = harness();
    await send(init(u.token));
    const r = (await send({ cmd: "linkComputer" })) as {
      ok: true;
      result: { code: string; command: string };
    };
    expect(r.result.command).toBe(`curl -fsSL ${origin}/install.sh | sh -s -- link ${r.result.code}`);
    const linked = await client.player.get([String(u.userId)]).redeemLinkCode(r.result.code, "box", "linux");
    expect(linked.token).toMatch(new RegExp(`^${u.userId}\\.`));
    helper.stop();
  });

  test("capy: a key is saved once Capy takes it, and never when it doesn't", async () => {
    // Capy refuses the first key and takes the second.
    const answers = [new Response(null, { status: 401 }), Response.json({ items: [], cursor: null })];
    const capyFetch = (async () =>
      answers.shift() ?? new Response(null, { status: 500 })) as unknown as typeof fetch;
    process.env.CAPY_USER_ID = "user_me";
    const { helper, send } = harness(capyFetch);
    const keyFile = join(dir, "config", "tokenmaxxing", "capy-api-key");
    try {
      expect(await send({ cmd: "capy", key: null })).toMatchObject({
        ok: true,
        result: { connected: false, problem: null },
      });
      expect(await send({ cmd: "capy", key: "sk-ant-1" })).toMatchObject({
        result: { connected: false, problem: expect.stringContaining("capy_") },
      });
      expect(await send({ cmd: "capy", key: "capy_bad" })).toMatchObject({
        result: { connected: false, problem: "Capy rejected the API key" },
      });
      expect(existsSync(keyFile)).toBe(false);
      expect(await send({ cmd: "capy", key: " capy_good\n" })).toMatchObject({
        result: { connected: true, problem: null },
      });
      expect(await readFile(keyFile, "utf8")).toBe("capy_good\n");
      expect(await send({ cmd: "capy", key: null })).toMatchObject({ result: { connected: true } });
    } finally {
      delete process.env.CAPY_USER_ID;
      helper.stop();
    }
  });

  test("a rejected token goes back to onboarding and tells the shell to forget it", async () => {
    const { helper, messages, send } = harness();
    await send(init("999999.not-a-real-token-at-all-aaaaaaaaaaaaaaaaa"));
    expect(helper.state.phase).toBe("onboarding");
    expect(messages).toContainEqual({ event: "token", token: null });
  });

  test("watches the agents once signed in, tells my tabs what it sees, and stops with the helper", async () => {
    const u = await signUp("agents");
    const watch = fakeWatch();
    const { helper, send } = harness(undefined, watch);
    await send(init(null));
    expect(watch.on).toBe(false);
    await send(init(u.token));
    expect(watch.on).toBe(true);

    const tab = as(u.token).world.connect();
    const heard: AgentsNow[] = [];
    tab.on("agents", (a: AgentsNow) => heard.push(a));
    await tab.join();
    watch.say({ running: 1, done: [] });
    await eventually(() => expect(heard).toEqual([{ running: 1, done: [] }]));

    helper.stop();
    expect(watch.on).toBe(false);
    await tab.dispose();
  });

  test("a token refused mid-run stops the watch, and the next account gets the whole history", async () => {
    const u = await signUp("revoked");
    const app = as(u.token).player(u.userId);
    const linked = await client.player
      .get([String(u.userId)])
      .redeemLinkCode(await app.mintLinkCode(), "box", "linux");
    const watch = fakeWatch();
    const { helper, send } = harness(undefined, watch);
    try {
      await send(init(linked.token));
      await helper.tick();
      expect(watch.on).toBe(true);
      expect(existsSync(join(dir, "state.v2.json"))).toBe(true);

      await app.revokeDevice(linked.deviceId);
      // New usage goes to `player`, which checks the token itself (other actors cache it for a minute).
      await appendFile(join(dir, "claude", "projects", "p", "s1.jsonl"), usageLine("m2"));
      await helper.tick();
      expect(watch.on).toBe(false);
      expect(helper.state.phase).toBe("onboarding");

      await send({ cmd: "signUp", name: `again${Date.now().toString(36)}` });
      await helper.tick();
      expect(helper.state.today?.tokens).toBe(30);
    } finally {
      helper.stop();
    }
  });

  test("a token the server refuses never starts the watch", async () => {
    const watch = fakeWatch();
    const { helper, send } = harness(undefined, watch);
    await send(init("999999.not-a-real-token-at-all-aaaaaaaaaaaaaaaaa"));
    expect(watch.starts).toBe(0);
    helper.stop();
  });

  test("news that can't be sent is dropped; a server too old for it is asked only once", async () => {
    const u = await signUp("agentsold");
    const watch = fakeWatch();
    const logged: string[] = [];
    const messages: Message[] = [];
    const helper = new Helper({
      statePath: join(dir, "state.v2.json"),
      githubAccounts: null,
      agentWatch: watch.make,
      write: (m) => messages.push(m),
      log: (m) => logged.push(m),
    });
    await helper.handle({ id: 1, ...init(u.token) });
    await helper.tick();
    const failures = [new Error("offline"), Object.assign(new Error("no"), { code: "action_not_found" })];
    const player = spyOn(helper as unknown as { player: () => unknown }, "player").mockImplementation(() => ({
      agentsNow: () => Promise.reject(failures.shift() ?? new Error("asked again")),
    }));
    try {
      watch.say({ running: 1, done: [] });
      await Bun.sleep(10);
      expect(watch.on).toBe(true);
      expect(logged).toEqual([]);
      watch.say({ running: 2, done: [] });
      await eventually(() => expect(watch.on).toBe(false));
      expect(logged).toHaveLength(1);
      expect(helper.state.phase).toBe("ready");
      expect(messages).not.toContainEqual({ event: "token", token: null });
    } finally {
      player.mockRestore();
      helper.stop();
    }
  });

  test("offline: commands fail with `offline`, not a crash", async () => {
    const { helper, send } = harness();
    await send({ ...init("1.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), serverUrl: "http://127.0.0.1:9" });
    expect(await send({ cmd: "openWorld" })).toMatchObject({ ok: false, error: "offline" });
    helper.stop();
  });
});
