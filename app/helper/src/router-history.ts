import { Database, constants as sqlite } from "bun:sqlite";
import {
  closeSync,
  existsSync,
  fchmodSync,
  constants as fs,
  fstatSync,
  lstatSync,
  openSync,
  realpathSync,
  statSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import type { Router, RouterProgress, RouterTotals } from "./router.ts";

const ROUTER_HISTORY_LIMIT = 20;
type Selection = Pick<RouterTotals, "source" | "from" | "until" | "requests" | "tokens">;
interface Receipt extends RouterProgress, Omit<Selection, "from" | "until"> {
  startedAt: string;
  outcome: string;
  fromUtc: string;
  untilUtc: string | null;
}

export const routerCounts = (p: RouterProgress) =>
  `Inserted ${p.inserted}, replay duplicates ${p.duplicates}, router overlaps ${p.routerOverlaps}`;

// SQLite's no-follow mode rejects symlinked parents too. Resolve the directory, then guard the leaf.
const historyFilePath = (path: string) => join(realpathSync(dirname(path)), basename(path));

/** The local receipt path must never point at the source SQLite file. */
function openRouterHistory(path: string, snapshotPath: string): Database {
  const source = statSync(snapshotPath, { bigint: true });
  const file = historyFilePath(path);
  let fd: number;
  try {
    fd = openSync(file, fs.O_RDWR | fs.O_CREAT | fs.O_NOFOLLOW | fs.O_NONBLOCK, 0o600);
  } catch {
    throw new Error("Could not safely open local router history.");
  }
  try {
    const target = fstatSync(fd, { bigint: true });
    if (!target.isFile() || target.nlink !== 1n || (target.dev === source.dev && target.ino === source.ino))
      throw new Error("Local router history must be a separate regular file with no hard links.");
    const db = new Database(file, sqlite.SQLITE_OPEN_READWRITE | sqlite.SQLITE_OPEN_NOFOLLOW);
    try {
      const named = lstatSync(file, { bigint: true });
      if (named.dev !== target.dev || named.ino !== target.ino || named.nlink !== 1n)
        throw new Error("Local router history changed while opening it.");
      fchmodSync(fd, 0o600);
      return db;
    } catch (err) {
      db.close();
      throw err;
    }
  } finally {
    closeSync(fd);
  }
}

export function startRouterHistory(path: string, snapshotPath: string, totals: Selection, batches: number) {
  const db = openRouterHistory(path, snapshotPath);
  try {
    db.exec(`PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS attempts(
        id INTEGER PRIMARY KEY, startedAt TEXT NOT NULL, source TEXT NOT NULL, outcome TEXT NOT NULL,
        fromUtc TEXT NOT NULL, untilUtc TEXT, requests INTEGER NOT NULL, tokens INTEGER NOT NULL,
        batches INTEGER NOT NULL, acknowledgedBatches INTEGER NOT NULL DEFAULT 0,
        inserted INTEGER NOT NULL DEFAULT 0, duplicates INTEGER NOT NULL DEFAULT 0,
        routerOverlaps INTEGER NOT NULL DEFAULT 0
      )`);
    const id = db.transaction(() => {
      const row = db
        .query<{ id: number }, [string, Router, string, string | null, number, number, number]>(
          `INSERT INTO attempts(startedAt, source, fromUtc, untilUtc, requests, tokens, batches, outcome)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending') RETURNING id`,
        )
        .get(
          new Date().toISOString(),
          totals.source,
          totals.from,
          totals.until,
          totals.requests,
          totals.tokens,
          batches,
        );
      db.run("DELETE FROM attempts WHERE id NOT IN (SELECT id FROM attempts ORDER BY id DESC LIMIT ?)", [
        ROUTER_HISTORY_LIMIT,
      ]);
      if (!row) throw new Error("Could not start the local router history entry.");
      return row.id;
    })();
    return {
      record(p: RouterProgress, outcome = "pending") {
        db.run(
          "UPDATE attempts SET acknowledgedBatches=?, inserted=?, duplicates=?, routerOverlaps=?, outcome=? WHERE id=?",
          [p.acknowledgedBatches, p.inserted, p.duplicates, p.routerOverlaps, outcome, id],
        );
      },
      close: () => db.close(),
    };
  } catch (err) {
    db.close();
    throw err;
  }
}

export function routerHistory(path: string) {
  if (!existsSync(path)) return console.log("No local router upload history.");
  const db = new Database(historyFilePath(path), sqlite.SQLITE_OPEN_READONLY | sqlite.SQLITE_OPEN_NOFOLLOW);
  try {
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=3000");
    const rows = db.query<Receipt, []>("SELECT * FROM attempts ORDER BY id DESC").all();
    for (const row of rows) {
      const outcome = row.outcome === "pending" ? "in progress or interrupted" : row.outcome;
      console.log(
        `${row.startedAt} ${row.source} ${outcome}. ${row.acknowledgedBatches}/${row.batches} batches acknowledged. ${routerCounts(row)}. ${row.requests} selected requests, ${row.tokens} gross tokens. UTC window [${row.fromUtc}, ${row.untilUtc ?? "unbounded"}).`,
      );
    }
  } finally {
    db.close();
  }
}
