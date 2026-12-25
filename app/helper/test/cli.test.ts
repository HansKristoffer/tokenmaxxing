import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { chmod, link, mkdir, mkdtemp, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_EVENTS_PER_REQUEST } from "@tokenmaxxing/core/types.ts";
import { as, origin, signUp } from "../../../server/test/rivet.ts";
import { launchAgent, serviceEnv, systemdUnit } from "../src/service.ts";

const CLI = join(import.meta.dir, "../src/cli.ts");
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "tm-cli-"));
  await mkdir(join(dir, "claude", "projects", "p"), { recursive: true });
  await writeFile(join(dir, "claude", "projects", "p", "w1.jsonl"), line(`w1${Date.now()}`));
  // Stand-ins that note any call, in case one slips past TOKENMAXXING_NO_SERVICE.
  await mkdir(join(dir, "fakebin"));
  for (const name of ["systemctl", "launchctl"])
    await writeFile(join(dir, "fakebin", name), `#!/bin/sh\necho "$0 $*" >> "${dir}/service-calls"\n`, {
      mode: 0o755,
    });
});

/** One Claude Code assistant turn of 15 tokens, now. */
const line = (id: string) =>
  `${JSON.stringify({
    type: "assistant",
    sessionId: id,
    timestamp: new Date().toISOString(),
    message: { id, model: "claude-haiku-4-5-20251001", usage: { input_tokens: 10, output_tokens: 5 } },
  })}\n`;

afterEach(async () => {
  // Each test's own run, never this computer's real service.
  const serviceCalls = existsSync(join(dir, "service-calls"));
  await rm(dir, { recursive: true, force: true });
  expect(serviceCalls).toBe(false);
});

/** This test's logs, config and home, and never this computer's real service. */
const env = () => ({
  ...process.env,
  TOKENMAXXING_NO_SERVICE: "1",
  PATH: `${join(dir, "fakebin")}:${process.env.PATH}`,
  HOME: join(dir, "home"),
  TOKENMAXXING_CLI_DIR: join(dir, "cli"),
  CLAUDE_CONFIG_DIR: join(dir, "claude"),
  CODEX_HOME: join(dir, "codex"),
  CODEX_SQLITE_HOME: join(dir, "codex"),
  CURSOR_DATA_DIR: join(dir, "cursor"),
  CLAUDE_COWORK_DIR: join(dir, "cowork"),
  POSTHOG_DESKTOP_DIR: join(dir, "posthog"),
  ANTIGRAVITY_DATA_DIR: join(dir, "antigravity"),
  ANTIGRAVITY_CLI_DATA_DIR: join(dir, "antigravity-cli"),
  T3_CODE_DIR: join(dir, "t3"),
  OPENCODE_DB: "",
  XDG_CONFIG_HOME: join(dir, "config"),
  XDG_DATA_HOME: join(dir, "data"),
  CAPY_DATA_DIR: join(dir, "capy"),
  CAPY_API_KEY: "",
});

/** Runs the CLI as its own process. */
const spawnCli = (...args: string[]) =>
  Bun.spawn(["bun", CLI, ...args], {
    env: env(),
    stdout: "pipe",
    stderr: "pipe",
  });
async function cli(...args: string[]) {
  const p = spawnCli(...args);
  const [out, err, code] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
    p.exited,
  ]);
  return { out, err, code };
}

async function linkedUser(prefix: string) {
  const u = await signUp(prefix);
  const code = await as(u.token).player(u.userId).mintLinkCode();
  const r = await cli("link", code, "--server", origin, "--name", "box", "--no-service");
  return { u, r };
}

describe("tokenmaxxing CLI", () => {
  test("router previews offline and imports through the linked server exactly once", async () => {
    const path = join(dir, "router.sqlite");
    const timestamp = new Date().toISOString();
    const db = new Database(path);
    db.run(
      "CREATE TABLE usageHistory(id INTEGER PRIMARY KEY, timestamp, model, status, promptTokens, completionTokens, tokens)",
    );
    db.run("INSERT INTO usageHistory VALUES (1, ?, 'example(high)', 'success', 20, 5, ?)", [
      timestamp,
      JSON.stringify({ cached_tokens: 15 }),
    ]);
    db.run(
      "CREATE TABLE usage_history(id INTEGER PRIMARY KEY, timestamp, model, success, tokens_input, tokens_output, tokens_cache_read, tokens_cache_creation, tokens_reasoning)",
    );
    db.run("INSERT INTO usage_history VALUES (1, ?, 'provider~model', 1, 40, 5, 10, 5, 3)", [timestamp]);
    db.run("INSERT INTO usage_history VALUES (2, ?, 'example(high)', 1, 20, 5, 0, 0, 0)", [timestamp]);
    db.close();
    const preview = await cli("router", "9router", path);
    expect(preview.code).toBe(0);
    expect(preview.out).toContain("25 tokens");
    expect(preview.out).toContain("Nothing sent");
    expect(preview.out).toContain("UTC window");
    expect(existsSync(join(dir, "cli"))).toBe(false);
    const { u } = await linkedUser("clirouter");
    const player = as(u.token).player(u.userId);
    const wrongServer = await cli(
      "router",
      "9router",
      path,
      "--send-untracked",
      "--server",
      "http://127.0.0.1:1",
    );
    expect(wrongServer.code).toBe(1);
    expect(wrongServer.err).toContain("--server");
    expect((await player.todayBySource()).sources.some((r) => r.source === "9router")).toBe(false);
    for (const [source, tokens] of [
      ["9router", 25],
      ["omniroute", 45],
    ] as const) {
      const args = ["router", source, path, "--send-untracked"];
      const first = await cli(...args);
      expect(first.code, first.err).toBe(0);
      expect(first.out).toContain(
        `Inserted 1, replay duplicates 0, router overlaps ${source === "omniroute" ? 1 : 0}`,
      );
      expect((await cli(...args)).out).toContain("Inserted 0");
      expect((await player.todayBySource()).sources).toContainEqual({ source, tokens });
    }
    const edited = new Database(path);
    edited.run("UPDATE usageHistory SET completionTokens = 6");
    edited.close();
    const conflict = await cli("router", "9router", path, "--send-untracked");
    expect(conflict.code).toBe(1);
    expect(conflict.err).toContain("Router usage conflict");
    expect(conflict.err).toContain("0/1 batches acknowledged");
    expect(conflict.out).not.toContain("batches acknowledged");
    expect((await cli("router", "history")).out).toContain("9router failed. 0/1 batches acknowledged.");
    expect((await player.todayBySource()).sources).toContainEqual({ source: "9router", tokens: 25 });
  }, 30_000);

  test("an interrupted upload records only acknowledged batches and replays safely", async () => {
    const path = join(dir, "private-filename.sqlite");
    const db = new Database(path);
    db.run(
      "CREATE TABLE usageHistory(id INTEGER PRIMARY KEY, timestamp, model, status, promptTokens, completionTokens, tokens, apiKey)",
    );
    db.run(
      `WITH RECURSIVE ids(id) AS (
        SELECT 1 UNION ALL SELECT id + 1 FROM ids WHERE id <= ${MAX_EVENTS_PER_REQUEST}
      ) INSERT INTO usageHistory SELECT id, ?, 'private-model', 'success', 1, 1, '{}', 'private-secret' FROM ids`,
      [new Date().toISOString()],
    );
    db.close();
    const { u, r } = await linkedUser("cliinterrupted");
    expect(r.code, r.err).toBe(0);
    const realConfig = join(dir, "real-cli");
    await rename(join(dir, "cli"), realConfig);
    await symlink(realConfig, join(dir, "cli"), "dir");
    const from = "2025-01-01T00:00:00.000Z";
    const until = "2099-01-01T00:00:00.000Z";
    const args = ["router", "9router", path, "--from", from, "--until", until, "--send-untracked"];
    const p = spawnCli(...args);
    const reader = p.stdout.getReader();
    let out = "";
    try {
      const decoder = new TextDecoder();
      while (!out.includes("Batch 1/2 acknowledged")) {
        const next = await reader.read();
        if (next.done) break;
        out += decoder.decode(next.value, { stream: true });
      }
      expect(out).toContain("Batch 1/2 acknowledged");
    } finally {
      p.kill("SIGTERM");
      await p.exited;
      await reader.cancel();
    }
    const player = as(u.token).player(u.userId);
    expect((await player.todayBySource()).sources).toContainEqual({
      source: "9router",
      tokens: MAX_EVENTS_PER_REQUEST * 2,
    });
    const partial = await cli("router", "history");
    expect(partial.code, partial.err).toBe(0);
    expect(partial.out).toContain("interrupted");
    expect(partial.out).toContain("1/2 batches acknowledged");
    expect(partial.out).toContain(`${MAX_EVENTS_PER_REQUEST + 1} selected requests`);
    expect(partial.out).toContain(`${(MAX_EVENTS_PER_REQUEST + 1) * 2} gross tokens`);
    expect(partial.out).toContain(`UTC window [${from}, ${until})`);
    await Bun.sleep(1_100);
    const retry = await cli(...args);
    expect(retry.code, retry.err).toBe(0);
    expect(retry.out).toContain(`Inserted 1, replay duplicates ${MAX_EVENTS_PER_REQUEST}, router overlaps 0`);
    expect((await player.todayBySource()).sources).toContainEqual({
      source: "9router",
      tokens: (MAX_EVENTS_PER_REQUEST + 1) * 2,
    });
    const history = await cli("router", "history");
    expect(history.out).toContain("completed");
    expect(history.out).toContain("2/2 batches acknowledged");
    const stored = join(realConfig, "router-history.sqlite");
    expect((await stat(stored)).mode & 0o777).toBe(0o600);
    const raw = await Bun.file(stored).text();
    for (const privateData of ["private-filename", "private-model", "private-secret", origin, u.token]) {
      expect(history.out).not.toContain(privateData);
      expect(raw).not.toContain(privateData);
    }
    expect((await cli("unlink")).code).toBe(0);
    expect(existsSync(stored)).toBe(false);
  }, 30_000);

  test("the history file cannot mutate a router snapshot through a path or inode alias", async () => {
    const { u, r } = await linkedUser("clialias");
    expect(r.code, r.err).toBe(0);
    const history = join(dir, "cli", "router-history.sqlite");
    const db = new Database(history);
    db.run(
      "CREATE TABLE usageHistory(id INTEGER PRIMARY KEY, timestamp, model, status, promptTokens, completionTokens, tokens)",
    );
    db.run("INSERT INTO usageHistory VALUES (1, ?, 'fixture', 'ok', 20, 5, '{}')", [
      new Date().toISOString(),
    ]);
    db.close();
    await chmod(history, 0o640);
    const before = await Bun.file(history).bytes();
    const check = async (source: string) => {
      const attempt = await cli("router", "9router", source, "--send-untracked");
      expect(attempt.code, attempt.err).toBe(1);
      expect(attempt.err).toContain("router history");
      expect((await stat(source)).mode & 0o777).toBe(0o640);
      expect(await Bun.file(source).bytes()).toEqual(before);
    };
    await check(history);
    const indirect = join(dir, "router-symlink.sqlite");
    await symlink(history, indirect);
    await check(indirect);
    const hard = join(dir, "router-hardlink.sqlite");
    await link(history, hard);
    await check(hard);
    await rm(hard);

    const moved = join(dir, "router-source.sqlite");
    await rename(history, moved);
    await symlink(moved, history);
    await check(moved);
    expect(
      (await as(u.token).player(u.userId).todayBySource()).sources.some((s) => s.source === "9router"),
    ).toBe(false);
  }, 30_000);

  test("link sends this computer's usage to the account, and unlink removes it", async () => {
    const { u, r } = await linkedUser("cli");
    expect(r.code).toBe(0);
    expect(r.out).toContain(`Linked to @${u.name}: 15 tokens today.`);
    const app = as(u.token).player(u.userId);
    expect((await app.devices()).map((d) => [d.kind, d.name])).toEqual([
      ["app", "Desktop app"],
      ["linked", "box"],
    ]);

    const status = await cli("status");
    expect(status.out).toContain("Computer:  box");
    expect(status.out).toContain(`Account:   @${u.name}`);

    const again = await cli("link", await app.mintLinkCode(), "--server", origin);
    expect(again.code).toBe(1);
    expect(again.err).toContain('Already linked as "box"');

    const unlink = await cli("unlink");
    expect(unlink.out).toContain('Unlinked "box"');
    expect((await app.devices()).map((d) => d.kind)).toEqual(["app"]);
    expect(existsSync(join(dir, "cli"))).toBe(false);
  });

  test("a bad or used code is refused, with the server's reason", async () => {
    const u = await signUp("clibad");
    const r = await cli("link", `${u.userId}.${"x".repeat(43)}`, "--server", origin, "--no-service");
    expect(r.code).toBe(1);
    expect(r.err).toContain("That code has expired");
    expect(existsSync(join(dir, "cli"))).toBe(false);
  });

  test("a sync that can't reach the server says so and exits 1", async () => {
    await linkedUser("clioffline");
    const path = join(dir, "cli", "config.json");
    await writeFile(path, JSON.stringify({ ...(await Bun.file(path).json()), server: "http://127.0.0.1:9" }));
    await writeFile(join(dir, "claude", "projects", "p", "w4.jsonl"), line(`w4${Date.now()}`));
    const r = await cli("sync");
    expect(r.code).toBe(1);
    expect(r.err).toContain("sync failed");
    expect(r.out).not.toContain("Synced");
  });

  test("a computer removed in the game forgets its token on the next sync", async () => {
    const { u } = await linkedUser("clirevoked");
    const app = as(u.token).player(u.userId);
    const linked = (await app.devices()).find((d) => d.kind === "linked")!;
    await app.revokeDevice(linked.id);
    // New usage goes to `player`, which checks the token itself (other actors cache it for a minute).
    await writeFile(join(dir, "claude", "projects", "p", "w2.jsonl"), line(`w2${Date.now()}`));
    const r = await cli("sync");
    expect(r.code).toBe(1);
    expect(r.err).toContain("removed from your account");
    expect(existsSync(join(dir, "cli", "config.json"))).toBe(false);
  });

  test("the service stops for good, and cleans up, once the computer is removed", async () => {
    const { u } = await linkedUser("clirun");
    const app = as(u.token).player(u.userId);
    await app.revokeDevice((await app.devices()).find((d) => d.kind === "linked")!.id);
    await writeFile(join(dir, "claude", "projects", "p", "w3.jsonl"), line(`w3${Date.now()}`));
    const r = await cli("run");
    // A clean exit: launchd and systemd restart the service only when it fails.
    expect(r.code).toBe(0);
    expect(r.err).toContain("removed from the account; stopping");
    expect(existsSync(join(dir, "cli"))).toBe(false);
  });

  test("capy refuses something that isn't a Capy key, and saves nothing", async () => {
    const r = await cli("capy", "sk-ant-123");
    expect(r.code).toBe(1);
    expect(r.err).toContain("Settings → API");
    expect(existsSync(join(dir, "config", "tokenmaxxing"))).toBe(false);
  });

  test("the server is required", async () => {
    const r = await cli("link", "1.abc");
    expect(r.code).toBe(1);
    expect(r.err).toContain("--server");
  });
});

describe("install.sh", () => {
  /** The server's install script, as `curl … | sh -s --` would run it. */
  const installer = async () => {
    const path = join(dir, "install.sh");
    await writeFile(path, await (await fetch(`${origin}/install.sh`)).text());
    return path;
  };
  // The release asset name the install script downloads for this machine.
  const file = `tokenmaxxing-${process.platform}-${process.arch === "arm64" ? "arm64" : "x64"}`;

  test("installs the checked binary and links with the server it came from", async () => {
    const releases = join(dir, "releases");
    const build = Bun.spawnSync(["bun", "build", CLI, "--compile", "--outfile", join(releases, file)]);
    expect(build.exitCode).toBe(0);
    const sum = new Bun.CryptoHasher("sha256")
      .update(await Bun.file(join(releases, file)).bytes())
      .digest("hex");
    await writeFile(join(releases, "SHA256SUMS"), `${sum}  ${file}\n`);

    const u = await signUp("install");
    const code = await as(u.token).player(u.userId).mintLinkCode();
    const p = Bun.spawn(["sh", await installer(), "link", code, "--name", "installed", "--no-service"], {
      env: {
        ...env(),
        TOKENMAXXING_DOWNLOAD_BASE: `file://${releases}`,
        TOKENMAXXING_INSTALL_DIR: join(dir, "bin"),
      },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [out, err] = [await new Response(p.stdout).text(), await new Response(p.stderr).text()];
    expect(await p.exited, err).toBe(0);
    expect(out).toContain(`Installed ${join(dir, "bin", "tokenmaxxing")}`);
    expect(out).toContain(`Linked to @${u.name}: 15 tokens today.`);
  });

  test("a download that doesn't match its checksum isn't installed", async () => {
    const releases = join(dir, "releases");
    await mkdir(releases, { recursive: true });
    await writeFile(join(releases, file), "#!/bin/sh\necho tampered\n");
    await writeFile(join(releases, "SHA256SUMS"), `${"0".repeat(64)}  ${file}\n`);
    const p = Bun.spawn(["sh", await installer(), "--version"], {
      env: {
        ...env(),
        TOKENMAXXING_DOWNLOAD_BASE: `file://${releases}`,
        TOKENMAXXING_INSTALL_DIR: join(dir, "bin"),
      },
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(await p.exited).toBe(1);
    expect(await new Response(p.stderr).text()).toContain("didn't match its checksum");
    expect(existsSync(join(dir, "bin", "tokenmaxxing"))).toBe(false);
  });
});

describe("service files", () => {
  const program = ["/Users/a b/.local/bin/tokenmaxxing", "run"];
  const serviceVars = { PATH: "/opt/homebrew/bin:/usr/bin", CODEX_HOME: "/x/&y" };

  test("the LaunchAgent runs `tokenmaxxing run` with the environment, restarting only on failure", () => {
    const plist = launchAgent(program, serviceVars, "/tmp/cli.log");
    expect(plist).toContain("<string>/Users/a b/.local/bin/tokenmaxxing</string>\n    <string>run</string>");
    expect(plist).toContain("<key>CODEX_HOME</key>\n    <string>/x/&amp;y</string>");
    expect(plist).toContain("<key>SuccessfulExit</key>\n    <false/>");
  });

  test("the systemd unit quotes its words and escapes what systemd expands", () => {
    const unit = systemdUnit(program, { PATH: "/bin", HOME_ISH: "50%$HOME" });
    expect(unit).toContain('ExecStart="/Users/a b/.local/bin/tokenmaxxing" "run"');
    expect(unit).toContain('Environment="HOME_ISH=50%%$$HOME"');
    expect(unit).toContain("Restart=on-failure");
  });

  test("only the variables that locate logs and tools are passed on", () => {
    const passed = { PATH: "/bin", CODEX_HOME: "/c", XDG_DATA_HOME: "/d", OPENCODE_DB: "o.db" };
    expect(serviceEnv({ ...passed, SECRET: "x" })).toEqual(passed);
  });
});
