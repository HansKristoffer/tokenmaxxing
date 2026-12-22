/**
 * Whose turn it is, yours or your agent's: what a computer says about the agents on it while they work, so the shooter
 * can tell you to come back. Only how many are at it, and that one is done: never which project, or a word of what was
 * said (docs/privacy.md). The server passes it on to your own tabs and keeps nothing.
 */
import type { Source } from "./types.ts";

/** The tools whose logs say when a turn ends. */
export const WATCHED_SOURCES = ["claude_code", "claude_cowork", "codex"] as const satisfies readonly Source[];
export type WatchedSource = (typeof WATCHED_SOURCES)[number];

/** An agent that has just finished its turn and waits for you. */
export interface AgentDone {
  source: WatchedSource;
  /** How long the turn took, ms. */
  ranMs: number;
  /** When it was done, ms. */
  at: number;
}

/** What one computer sends (`player.agentsNow`), when it changes. */
export interface AgentsReport {
  /** Agents in the middle of a turn. */
  running: number;
  /** Those that finished since the last report. */
  done: AgentDone[];
}

/** What your tabs hear (`agents`): every computer of yours together. */
export type AgentsNow = AgentsReport;

export const RUNNING_MOST = 99;
/** The most a report may carry, and how old news may be. */
export const DONE_MOST = 8;
export const DONE_FRESH_MS = 60_000;
/** A computer that has said nothing this long says nothing of its agents either; so it repeats itself in good time. */
export const REPORT_STALE_MS = 3 * 60_000;
export const REPORT_AGAIN_MS = 60_000;

const isSource = (v: unknown): v is WatchedSource => WATCHED_SOURCES.some((s) => s === v);
const isCount = (v: unknown, most: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= most;

/** A report off the wire, or null for anything that isn't one. News too old, or from the future, is left out. */
export function parseReport(raw: unknown, now: number): AgentsReport | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { running, done } = raw as Record<string, unknown>;
  if (!isCount(running, RUNNING_MOST) || !Array.isArray(done) || done.length > DONE_MOST) return null;
  const out: AgentDone[] = [];
  for (const d of done as unknown[]) {
    if (typeof d !== "object" || d === null) return null;
    const { source, ranMs, at } = d as Record<string, unknown>;
    if (!isSource(source) || !isCount(ranMs, 7 * 86_400_000) || typeof at !== "number") return null;
    if (Math.abs(now - at) <= DONE_FRESH_MS) out.push({ source, ranMs, at });
  }
  return { running, done: out };
}
