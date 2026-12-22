import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { appendFile, mkdir, mkdtemp, readdir, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type AgentsReport, parseReport, REPORT_AGAIN_MS } from "@tokenmaxxing/core/agents-now.ts";
import {
  type AgentFiles,
  AgentWatch,
  LIST_EVERY_MS,
  LOOK_EVERY_MS,
  QUIET_MS,
  READ_MOST_BYTES,
  TAIL_BYTES,
} from "../src/agent-watch.ts";

let dir: string;
let now: number;
let reports: AgentsReport[];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "tm-agents-"));
  now = Date.UTC(2026, 0, 15, 12);
  reports = [];
});

afterEach(() => rm(dir, { recursive: true, force: true }));

const folders = () => ({
  claude: join(dir, "claude"),
  cowork: join(dir, "cowork"),
  codex: join(dir, "codex"),
});
const claudeLog = (name = "s1") => join(dir, "claude", "project", `${name}.jsonl`);
const codexLog = (name = "r1") => join(dir, "codex", "2026", "01", "15", `${name}.jsonl`);

const watch = (files?: AgentFiles) =>
  new AgentWatch({
    onChange: (r) => reports.push(r),
    now: () => now,
    folders,
    ...(files ? { files } : {}),
  });

/** Puts text at the end of a log, changed as of the fake clock. */
async function put(path: string, text: string) {
  await mkdir(dirname(path), { recursive: true });
  await appendFile(path, text);
  await utimes(path, now / 1000, now / 1000);
}

const lines = (...rows: object[]) => rows.map((r) => `${JSON.stringify(r)}\n`).join("");
const add = (path: string, ...rows: object[]) => put(path, lines(...rows));

/** Time passes, then it looks. */
async function after(w: AgentWatch, ms = LOOK_EVERY_MS) {
  now += ms;
  await w.look();
}

const stamp = () => new Date(now).toISOString();
const prompt = (content: unknown = "do it", more: object = {}) => ({
  type: "user",
  timestamp: stamp(),
  message: { role: "user", content },
  ...more,
});
const says = (stop_reason: string | null, more: object = {}) => ({
  type: "assistant",
  timestamp: stamp(),
  message: { role: "assistant", stop_reason, content: [] },
  ...more,
});
const toolResult = () => prompt([{ type: "tool_result", tool_use_id: "t", content: "ok" }]);
const noise = () => [
  { type: "attachment", timestamp: stamp() },
  { type: "system", subtype: "stop_hook_summary" },
  { type: "last-prompt" },
  { type: "mode" },
];

const event = (type: string) => ({ timestamp: stamp(), type: "event_msg", payload: { type } });
const item = () => ({ timestamp: stamp(), type: "response_item", payload: { type: "reasoning" } });
const meta = (payload: object = { source: "cli" }) => ({ timestamp: stamp(), type: "session_meta", payload });

/** A watch that has had its first look at an empty computer. */
async function watching() {
  const w = watch();
  await w.look();
  return w;
}

/** Listed again, which is how a log that appeared after the last listing is found. */
const found = (w: AgentWatch) => after(w, LIST_EVERY_MS);

describe("Claude Code", () => {
  test("a turn begins with a prompt and is done at its end, however many lines it takes", async () => {
    await add(claudeLog(), says("end_turn"));
    const w = await watching();
    expect(reports).toEqual([]);

    await add(claudeLog(), prompt());
    await after(w);
    expect(reports).toEqual([{ running: 1, done: [] }]);

    await after(w);
    await add(claudeLog(), says("tool_use"), toolResult(), says(null), ...noise());
    await after(w);
    expect(reports).toHaveLength(1);

    await add(claudeLog(), says("end_turn"), says("end_turn"), ...noise());
    const ended = now;
    await after(w);
    expect(reports[1]).toEqual({
      running: 0,
      done: [{ source: "claude_code", ranMs: 3 * LOOK_EVERY_MS, at: ended }],
    });
    await after(w);
    expect(reports).toHaveLength(2);
    // What comes out is what the server takes, and nothing of what was said.
    expect(parseReport(reports[1], now)).toEqual(reports[1]!);
  });

  test.each(["stop_sequence", "max_tokens", "refusal"])("%s ends a turn too", async (reason) => {
    await add(claudeLog(), prompt());
    const w = await watching();
    await add(claudeLog(), says(reason));
    await after(w);
    expect(reports.at(-1)).toMatchObject({ running: 0, done: [{ source: "claude_code" }] });
  });

  test("a quick turn, begun and ended between two looks, is still done", async () => {
    await add(claudeLog(), says("end_turn"));
    const w = await watching();
    await add(claudeLog(), prompt(), says("end_turn"));
    await after(w);
    expect(reports).toEqual([{ running: 0, done: [expect.objectContaining({ ranMs: 0 })] }]);
  });

  test("nothing that ended before the watch began is told, nor a log first found already done", async () => {
    await add(claudeLog("old"), prompt(), says("end_turn"));
    const w = await watching();
    await add(claudeLog("new"), prompt(), says("end_turn"));
    await found(w);
    expect(reports).toEqual([]);
  });

  test("subagents are not turns of yours", async () => {
    await add(claudeLog(), says("end_turn"));
    await add(join(dir, "claude", "project", "s1", "subagents", "x.jsonl"), prompt());
    await add(join(dir, "claude", "project", "agent-abc.jsonl"), prompt());
    const w = await watching();
    await add(claudeLog(), prompt("look", { isSidechain: true }), says("tool_use", { isSidechain: true }));
    await after(w);
    expect(reports).toEqual([]);
  });

  test("what you run yourself starts nothing", async () => {
    await add(claudeLog(), says("end_turn"));
    const w = await watching();
    await add(
      claudeLog(),
      prompt("Caveat", { isMeta: true }),
      prompt("<command-name>/model</command-name>"),
      prompt("<local-command-stdout>ok</local-command-stdout>"),
      prompt("<bash-input>ls</bash-input>"),
      prompt("summary of it all", { isCompactSummary: true }),
    );
    await after(w);
    expect(reports).toEqual([]);
  });

  test.each([
    ["a line of yours", "[Request interrupted by user]"],
    ["a block", [{ type: "text", text: "[Request interrupted by user for tool use]" }]],
  ])("interrupted (%s) ends it without a done", async (_, content) => {
    const w = await watching();
    await add(claudeLog(), prompt());
    await found(w);
    await add(claudeLog(), prompt(content), says("stop_sequence"));
    await after(w);
    expect(reports).toEqual([
      { running: 1, done: [] },
      { running: 0, done: [] },
    ]);
  });

  test("a half-written line waits for the rest of it", async () => {
    await add(claudeLog(), prompt());
    const w = await watching();
    const end = lines(says("end_turn"));
    await put(claudeLog(), end.slice(0, 40));
    await after(w);
    expect(reports).toEqual([{ running: 1, done: [] }]);
    await put(claudeLog(), end.slice(40));
    await after(w);
    expect(reports.at(-1)).toMatchObject({ running: 0, done: [{ source: "claude_code" }] });
  });

  test("a long log is read from its end, and a turn already under way counts from when it was seen", async () => {
    const filler = { type: "attachment", text: "x".repeat(1_000) };
    await add(
      claudeLog(),
      prompt(),
      ...Array.from({ length: TAIL_BYTES / 500 }, () => filler),
      says("tool_use"),
    );
    now += 60_000;
    await utimes(claudeLog(), now / 1000, now / 1000);
    const w = await watching();
    const seen = now;
    expect(reports).toEqual([{ running: 1, done: [] }]);
    now += 5_000;
    await add(claudeLog(), says("end_turn"));
    await after(w);
    expect(reports.at(-1)!.done[0]!.ranMs).toBe(now - LOOK_EVERY_MS - seen);
  });

  test("far behind, it skips to the end", async () => {
    await add(claudeLog(), prompt());
    const w = await watching();
    await add(claudeLog(), { type: "attachment", text: "x".repeat(READ_MOST_BYTES) }, says("end_turn"));
    await after(w);
    expect(reports.at(-1)).toMatchObject({ running: 0, done: [{ source: "claude_code" }] });
  });

  test("a log cut short or replaced starts over", async () => {
    await add(claudeLog(), prompt(), says("tool_use"));
    const w = await watching();
    await writeFile(claudeLog(), lines({ type: "mode" }));
    await utimes(claudeLog(), now / 1000, now / 1000);
    await after(w);
    expect(reports.at(-1)).toEqual({ running: 0, done: [] });

    await add(claudeLog(), prompt());
    await after(w);
    await add(join(dir, "other.jsonl"), says("end_turn"), { type: "attachment", text: "x".repeat(2_000) });
    await rename(join(dir, "other.jsonl"), claudeLog());
    await after(w);
    // The replacement's end was never watched: no done.
    expect(reports.at(-1)).toEqual({ running: 0, done: [] });
  });

  test("a turn whose log falls silent stops running, quietly, and is done if it wakes again", async () => {
    const w = await watching();
    await add(claudeLog(), prompt(), says("tool_use"));
    await found(w);
    const began = now - LIST_EVERY_MS;
    await after(w, QUIET_MS);
    expect(reports.at(-1)).toEqual({ running: 0, done: [] });

    // A very long tool call answers at last.
    await add(claudeLog(), toolResult(), says("end_turn"));
    await found(w);
    expect(reports.at(-1)!.done).toEqual([
      { source: "claude_code", ranMs: now - LIST_EVERY_MS - began, at: now - LIST_EVERY_MS },
    ]);
  });

  test("a prompt long after a turn that never ended starts a new one", async () => {
    const w = await watching();
    await add(claudeLog(), prompt());
    await found(w);
    now += 3 * QUIET_MS;
    await add(claudeLog(), prompt());
    await found(w);
    await add(claudeLog(), says("end_turn"));
    await after(w);
    expect(reports.at(-1)!.done[0]!.ranMs).toBe(LIST_EVERY_MS);
  });

  test("two sessions at once, and the count is said again while they run", async () => {
    await add(claudeLog("a"), says("end_turn"));
    await add(claudeLog("b"), says("end_turn"));
    const w = await watching();
    await add(claudeLog("a"), prompt());
    await add(claudeLog("b"), prompt());
    await after(w);
    expect(reports).toEqual([{ running: 2, done: [] }]);
    await after(w, REPORT_AGAIN_MS);
    expect(reports.at(-1)).toEqual({ running: 2, done: [] });
    expect(reports).toHaveLength(2);
    await add(claudeLog("a"), says("end_turn"));
    await after(w);
    expect(reports.at(-1)).toMatchObject({ running: 1, done: [{ source: "claude_code" }] });
  });
});

describe("Cowork", () => {
  test("its sessions, a few folders down, are told apart from Claude Code's", async () => {
    const log = join(
      dir,
      "cowork",
      "local-agent-mode-sessions",
      "a",
      "b",
      "local_c",
      ".claude",
      "projects",
      "p",
      "s.jsonl",
    );
    await add(log, says("end_turn"));
    const w = await watching();
    await add(log, prompt());
    await after(w);
    await add(log, says("end_turn"));
    await after(w);
    expect(reports.at(-1)).toMatchObject({ running: 0, done: [{ source: "claude_cowork" }] });
  });
});

describe("Codex", () => {
  test("a task starts and completes", async () => {
    await add(codexLog(), meta());
    const w = await watching();
    await add(codexLog(), event("task_started"), item(), event("token_count"));
    await after(w);
    expect(reports).toEqual([{ running: 1, done: [] }]);
    await add(codexLog(), item(), event("task_complete"), event("thread_settings_applied"));
    await after(w);
    expect(reports.at(-1)).toEqual({
      running: 0,
      done: [{ source: "codex", ranMs: LOOK_EVERY_MS, at: now - LOOK_EVERY_MS }],
    });
  });

  test("an aborted turn ends quietly", async () => {
    await add(codexLog(), meta(), event("task_started"));
    const w = await watching();
    await add(codexLog(), event("turn_aborted"));
    await after(w);
    expect(reports).toEqual([
      { running: 1, done: [] },
      { running: 0, done: [] },
    ]);
  });

  test("a turn whose start is further back than what is read is still seen", async () => {
    await add(codexLog(), meta(), event("task_started"));
    await add(
      codexLog(),
      ...Array.from({ length: TAIL_BYTES / 500 }, () => ({ ...item(), text: "x".repeat(1_000) })),
    );
    await watching();
    expect(reports).toEqual([{ running: 1, done: [] }]);
  });

  test.each([{ source: { subagent: { thread_spawn: {} } } }, { source: "cli", thread_source: "subagent" }])(
    "a subagent's rollout is left alone: %o",
    async (payload) => {
      await add(codexLog(), meta(payload), event("task_started"), item());
      const w = await watching();
      await add(codexLog(), event("task_complete"));
      await after(w);
      expect(reports).toEqual([]);
    },
  );
});

describe("cheap and unbothered", () => {
  test("between listings only the recent logs are looked at, and unchanged ones are not read", async () => {
    await add(claudeLog("old"), prompt());
    await utimes(claudeLog("old"), (now - QUIET_MS) / 1000, (now - QUIET_MS) / 1000);
    await add(claudeLog("new"), says("end_turn"));
    const calls: string[] = [];
    const files: AgentFiles = {
      list: async (d) => {
        calls.push("list");
        return (await readdir(d, { withFileTypes: true })).map((e) => ({
          name: e.name,
          dir: e.isDirectory(),
        }));
      },
      stat: (path) => {
        calls.push(`stat ${path.split("/").at(-1)}`);
        return stat(path);
      },
      read: async (path, from, to) => {
        calls.push("read");
        return (await Bun.file(path).bytes()).subarray(from, to);
      },
    };
    const w = watch(files);
    await w.look();
    calls.length = 0;
    await after(w);
    await after(w);
    expect(calls).toEqual(["stat new.jsonl", "stat new.jsonl"]);
    expect(reports).toEqual([]);
  });

  test("no folders, and files it may not read, say nothing", async () => {
    await expect(watch().look()).resolves.toBeUndefined();
    const nope = async (): Promise<never> => {
      throw Object.assign(new Error("EACCES"), { code: "EACCES" });
    };
    await watch({ list: nope, stat: nope, read: nope }).look();
    await add(claudeLog(), prompt());
    const listed: AgentFiles = {
      list: async (d) =>
        (await readdir(d, { withFileTypes: true })).map((e) => ({ name: e.name, dir: e.isDirectory() })),
      stat: (path) => stat(path),
      read: nope,
    };
    await watch(listed).look();
    expect(reports).toEqual([]);
  });

  test("lines that aren't JSON are passed over", async () => {
    await put(claudeLog(), '{"type":"user" this is not\n"type":"assistant"\n');
    await add(claudeLog(), prompt());
    await watching();
    expect(reports).toEqual([{ running: 1, done: [] }]);
  });

  test("stopped, it says nothing more", async () => {
    const w = await watching();
    await add(claudeLog(), prompt());
    w.stop();
    await found(w);
    expect(reports).toEqual([]);
  });
});
