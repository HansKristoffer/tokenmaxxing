/**
 * Notices when a coding agent on this computer starts and finishes a turn, from the end of its log: Claude
 * Code's, Claude Cowork's and Codex's. A line is read for what kind it is and why it stopped, then forgotten:
 * only how many are at it, and that one is done, comes out (docs/privacy.md).
 *
 * It has to cost next to nothing: the folders are listed every `LIST_EVERY_MS`, in between only the logs
 * changed lately are asked for their size, and only what was added to them is read.
 */
import { open, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  type AgentDone,
  type AgentsReport,
  DONE_FRESH_MS,
  DONE_MOST,
  REPORT_AGAIN_MS,
  RUNNING_MOST,
  type WatchedSource,
} from "@tokenmaxxing/core/agents-now.ts";
import {
  claudeCodeProjectsDir,
  claudeCoworkDir,
  codexSessionsDir,
} from "@tokenmaxxing/core/sync/log-dirs.ts";

/** How often the recent logs are looked at. */
export const LOOK_EVERY_MS = 3_000;
/** How often every folder is listed again, for logs that are new or have woken up. */
export const LIST_EVERY_MS = 60_000;
/** A log unchanged this long isn't looked at, and whatever turn it left open is no longer running. */
export const QUIET_MS = 10 * 60_000;
/** How much of a log is read the first time: its end. */
export const TAIL_BYTES = 128 * 1024;
/** Further behind than this, it skips to the end again. */
export const READ_MOST_BYTES = 4 * 1024 * 1024;
/** Enough for a Codex rollout's first line, which says whose it is. */
const HEAD_BYTES = 256 * 1024;
/** `parseReport` refuses a whole report with a longer turn in it. */
const LONGEST_TURN_MS = 7 * 86_400_000;

/** Claude Desktop keeps Cowork's sessions under either name, and each one's `.claude` a few folders down. */
const COWORK_ROOTS = ["local-agent-mode-sessions", "claude-code-sessions"];
const COWORK_DEPTH = 4;
/** `sessions/YYYY/MM/DD`. */
const CODEX_DEPTH = 3;

export interface FileStat {
  size: number;
  mtimeMs: number;
  ino: number;
}

/** The part of the file system it uses. Any of them may throw: what can't be read is passed over. */
export interface AgentFiles {
  list(dir: string): Promise<{ name: string; dir: boolean }[]>;
  stat(path: string): Promise<FileStat>;
  /** The bytes from `from` up to `to`. */
  read(path: string, from: number, to: number): Promise<Uint8Array>;
}

const disk: AgentFiles = {
  list: async (dir) =>
    (await readdir(dir, { withFileTypes: true })).map((e) => ({ name: e.name, dir: e.isDirectory() })),
  stat: (path) => stat(path),
  read: async (path, from, to) => {
    const file = await open(path, "r");
    try {
      const bytes = Buffer.alloc(to - from);
      const { bytesRead } = await file.read(bytes, 0, bytes.length, from);
      return bytes.subarray(0, bytesRead);
    } finally {
      await file.close();
    }
  },
};

export interface AgentFolders {
  claude: string;
  cowork: string;
  codex: string;
}

const installed = (): AgentFolders => ({
  claude: claudeCodeProjectsDir(),
  cowork: claudeCoworkDir(),
  codex: codexSessionsDir(),
});

export interface AgentWatchOptions {
  /** When `running` changes or a turn is done, and every `REPORT_AGAIN_MS` while any runs. */
  onChange: (report: AgentsReport) => void;
  now?: () => number;
  folders?: () => AgentFolders;
  files?: AgentFiles;
}

/**
 * What a line of a log says about its turn: a new `prompt`, more `work`, the `end` of it, or that it was
 * `quit` (interrupted), which nobody needs telling.
 */
interface Signal {
  kind: "prompt" | "work" | "end" | "quit";
  at: number | null;
}

interface Session {
  source: WatchedSource;
  /** As it was when last read. */
  file: FileStat | null;
  /** Read up to here, the start of a line not yet whole; null until the first read. */
  read: number | null;
  /** The turn under way: when it began, and when it last said anything. */
  turn: { since: number; last: number } | null;
  /** Where the last turn ended is known, so the next line of work is a new one's first. */
  between: boolean;
  /** A Codex rollout of another session's subagent, which isn't a turn of yours; null until known. */
  subagent: boolean | null;
}

const fresh = (source: WatchedSource): Session => ({
  source,
  file: null,
  read: null,
  turn: null,
  between: false,
  subagent: source === "codex" ? null : false,
});

type Json = Record<string, unknown>;

const object = (v: unknown): Json | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null;

function parse(line: string): Json | null {
  try {
    return object(JSON.parse(line));
  } catch {
    return null;
  }
}

/** Claude's stop reasons that end a turn; `tool_use`, none yet and the rest mean it goes on. */
const OVER = new Set(["end_turn", "stop_sequence", "max_tokens", "refusal"]);
const INTERRUPTED = "[Request interrupted by user";
/** What you run yourself from the prompt: written as your line, but no agent answers it. */
const LOCAL = ["<command-name>", "<local-command-", "<bash-"];

/** Claude Code's and Cowork's lines. A subagent's are marked `isSidechain`. */
function claudeKind(line: Json): Signal["kind"] | null {
  const message = object(line.message);
  if (!message || line.isSidechain === true) return null;
  if (line.type === "assistant") return OVER.has(String(message.stop_reason)) ? "end" : "work";
  if (line.type !== "user") return null;
  // Written for the transcript, not said by you: `isMeta`, and the summary a compaction leaves.
  if (line.isMeta === true || line.isCompactSummary === true || line.isVisibleInTranscriptOnly === true)
    return null;
  const { content } = message;
  const parts: unknown[] = Array.isArray(content) ? content : [{ type: "text", text: content }];
  const blocks = parts.map(object).filter((b) => b !== null);
  const texts = blocks.flatMap((b) => (typeof b.text === "string" ? [b.text] : []));
  if (texts.some((t) => t.startsWith(INTERRUPTED))) return "quit";
  if (blocks.some((b) => b.type === "tool_result")) return "work";
  if (texts.some((t) => LOCAL.some((start) => t.startsWith(start)))) return null;
  return content ? "prompt" : null;
}

const CODEX_EVENTS: Partial<Record<string, Signal["kind"]>> = {
  task_started: "prompt",
  task_complete: "end",
  turn_aborted: "quit",
};

/**
 * Codex says when a task starts and ends. Its `response_item`s only come inside one, which is how a turn
 * whose start is further back than the tail is still seen.
 */
function codexKind(line: Json): Signal["kind"] | null {
  if (line.type === "response_item") return "work";
  if (line.type !== "event_msg") return null;
  return CODEX_EVENTS[String(object(line.payload)?.type)] ?? null;
}

/** Looked for before parsing: most of a log's bytes are in lines that say nothing about a turn. */
const MARKS = {
  claude: ['"type":"user"', '"type":"assistant"'],
  codex: ['"type":"event_msg"', '"type":"response_item"'],
};

function signalOf(source: WatchedSource, text: string): Signal | null {
  const marks = source === "codex" ? MARKS.codex : MARKS.claude;
  if (!marks.some((mark) => text.includes(mark))) return null;
  const line = parse(text);
  if (!line) return null;
  const kind = source === "codex" ? codexKind(line) : claudeKind(line);
  if (!kind) return null;
  const at = typeof line.timestamp === "string" ? Date.parse(line.timestamp) : Number.NaN;
  return { kind, at: Number.isFinite(at) ? at : null };
}

const decoder = new TextDecoder();
const NEWLINE = 10;

export class AgentWatch {
  private readonly now: () => number;
  private readonly folders: () => AgentFolders;
  private readonly files: AgentFiles;
  /** Every log looked at since it started, by path: kept when one goes quiet, so it picks up where it was. */
  private readonly sessions = new Map<string, Session>();
  /** The logs changed lately, as of the last listing. */
  private recent = new Map<string, WatchedSource>();
  private listAt = 0;
  private said = 0;
  private saidAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  constructor(private readonly opts: AgentWatchOptions) {
    this.now = opts.now ?? Date.now;
    this.folders = opts.folders ?? installed;
    this.files = opts.files ?? disk;
  }

  /** Looks now and every `LOOK_EVERY_MS` after, never two at once. */
  start(): void {
    const again = async () => {
      await this.look().catch(() => {});
      if (!this.stopped) this.timer = setTimeout(() => void again(), LOOK_EVERY_MS);
    };
    void again();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** One pass over the recent logs, saying what changed. */
  async look(): Promise<void> {
    const now = this.now();
    if (now >= this.listAt) {
      this.recent = await this.list();
      this.listAt = now + LIST_EVERY_MS;
    }
    const done: AgentDone[] = [];
    for (const [path, source] of this.recent) await this.follow(path, source, done);
    this.report(done);
  }

  private report(done: AgentDone[]): void {
    const now = this.now();
    const atWork = [...this.sessions.values()].filter(
      (s) => s.turn && s.file && now - s.file.mtimeMs < QUIET_MS,
    );
    const running = Math.min(atWork.length, RUNNING_MOST);
    const again = running > 0 && now - this.saidAt >= REPORT_AGAIN_MS;
    if (this.stopped || (running === this.said && done.length === 0 && !again)) return;
    this.said = running;
    this.saidAt = now;
    this.opts.onChange({ running, done: done.slice(-DONE_MOST) });
  }

  /** Takes in what was added to one log since last time. */
  private async follow(path: string, source: WatchedSource, done: AgentDone[]): Promise<void> {
    const file = await this.files.stat(path).catch(() => null);
    if (!file) {
      this.sessions.delete(path);
      return;
    }
    let session = this.sessions.get(path);
    const before = session?.file;
    // Another file under the same name, or one cut short, starts over.
    if (!session || (before && (file.ino !== before.ino || file.size < before.size))) session = fresh(source);
    else if (before && file.size === before.size && file.mtimeMs === before.mtimeMs) return;
    this.sessions.set(path, session);
    try {
      await this.takeIn(path, session, file, done);
      session.file = file;
    } catch {
      // Not readable just now: the next look tries again.
    }
  }

  private async takeIn(path: string, session: Session, file: FileStat, done: AgentDone[]): Promise<void> {
    session.subagent ??= await this.isSubagent(path, file.size);
    if (session.subagent !== false) return;
    const first = session.read === null;
    let from = session.read ?? Math.max(0, file.size - TAIL_BYTES);
    const skipped = file.size - from > READ_MOST_BYTES;
    if (skipped) from = file.size - TAIL_BYTES;
    // Landing inside a file is most likely inside a line: read from the byte before, and drop up to a newline.
    const torn = from > 0 && (first || skipped);
    const start = torn ? from - 1 : from;
    const bytes = await this.files.read(path, start, file.size);
    const begin = torn ? bytes.indexOf(NEWLINE) + 1 : 0;
    const end = bytes.lastIndexOf(NEWLINE) + 1;
    // No whole line yet.
    if (end === 0) return;
    session.read = start + end;
    if (first && from === 0) session.between = true;
    for (const line of decoder.decode(bytes.subarray(begin, end)).split("\n")) {
      // What a log already held when first read ended before anyone was watching it: nothing to tell.
      this.hear(session, line, first ? null : done);
    }
  }

  private hear(session: Session, line: string, done: AgentDone[] | null): void {
    const signal = signalOf(session.source, line);
    if (!signal) return;
    const now = this.now();
    const at = Math.min(signal.at ?? now, now);
    const { turn } = session;
    if (signal.kind === "end" || signal.kind === "quit") {
      if (signal.kind === "end" && turn && done && now - at <= DONE_FRESH_MS) {
        const ranMs = Math.round(Math.min(Math.max(0, at - turn.since), LONGEST_TURN_MS));
        done.push({ source: session.source, ranMs, at });
      }
      session.turn = null;
      session.between = true;
      return;
    }
    // A prompt after a long silence is a new turn: the last one never said it ended (killed, say).
    if (!turn || (signal.kind === "prompt" && at - turn.last > QUIET_MS)) {
      const itsFirst = signal.kind === "prompt" || session.between;
      session.turn = { since: itsFirst ? at : now, last: at };
    } else turn.last = at;
  }

  /** Whether a Codex rollout's first line says it is another session's subagent; null until it has one. */
  private async isSubagent(path: string, size: number): Promise<boolean | null> {
    const head = await this.files.read(path, 0, Math.min(size, HEAD_BYTES));
    const end = head.indexOf(NEWLINE);
    if (end < 0) return size > HEAD_BYTES ? false : null;
    const meta = object(parse(decoder.decode(head.subarray(0, end)))?.payload);
    return meta?.thread_source === "subagent" || object(meta?.source)?.subagent !== undefined;
  }

  /**
   * Every log changed lately. Folders are all opened, however old: adding to a log doesn't touch its folder,
   * and an old session can be picked up again.
   */
  private async list(): Promise<Map<string, WatchedSource>> {
    const { claude, cowork, codex } = this.folders();
    const found = new Map<string, WatchedSource>();
    await this.projects(claude, "claude_code", found);
    for (const root of COWORK_ROOTS) await this.cowork(join(cowork, root), COWORK_DEPTH, found);
    await this.rollouts(codex, CODEX_DEPTH, found);
    return found;
  }

  private entries(dir: string) {
    return this.files.list(dir).catch(() => []);
  }

  /** The recent logs right in `dir`. `agent-*` ones are subagents'. */
  private async logs(dir: string, source: WatchedSource, found: Map<string, WatchedSource>): Promise<void> {
    const now = this.now();
    const paths = (await this.entries(dir))
      .filter((e) => !e.dir && e.name.endsWith(".jsonl") && !e.name.startsWith("agent-"))
      .map((e) => join(dir, e.name));
    await Promise.all(
      paths.map(async (path) => {
        const file = await this.files.stat(path).catch(() => null);
        if (file && now - file.mtimeMs < QUIET_MS) found.set(path, source);
      }),
    );
  }

  /**
   * A Claude `projects` folder: a folder for each project, its sessions' logs right in it. Deeper down are
   * only subagents' logs and tool output.
   */
  private async projects(
    dir: string,
    source: WatchedSource,
    found: Map<string, WatchedSource>,
  ): Promise<void> {
    for (const e of await this.entries(dir)) if (e.dir) await this.logs(join(dir, e.name), source, found);
  }

  private async cowork(dir: string, depth: number, found: Map<string, WatchedSource>): Promise<void> {
    const entries = await this.entries(dir);
    if (entries.some((e) => e.dir && e.name === ".claude"))
      return this.projects(join(dir, ".claude", "projects"), "claude_cowork", found);
    if (depth === 0) return;
    for (const e of entries) if (e.dir) await this.cowork(join(dir, e.name), depth - 1, found);
  }

  private async rollouts(dir: string, depth: number, found: Map<string, WatchedSource>): Promise<void> {
    await this.logs(dir, "codex", found);
    if (depth === 0) return;
    for (const e of await this.entries(dir)) {
      if (e.dir) await this.rollouts(join(dir, e.name), depth - 1, found);
    }
  }
}
