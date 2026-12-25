/**
 * What an actor keeps between wakes: one plain object, held in `c.vars` and written to the actor's own
 * SQLite as JSON. It replaces RivetKit's `c.state`, which RivetKit 3 deprecates: that saved the whole
 * object about once a second, and handed it out behind a proxy that made every read a trap.
 *
 * A row holds one top-level key, or, under a key named in `byEntry` (`world`'s players), one entry: a
 * save writes the rows that changed, not the object. Which those are, `save` works out by comparing each
 * row's JSON with what it last wrote. For a plain key nothing that changes it has to say so; an entry is
 * only looked at once it is marked (`markDirty`), so a save doesn't serialize every player.
 *
 * So the object holds only what JSON does: no `Infinity`, `Map`, `Date` or bigint.
 */
import type { Sql, TxSql } from "./shared.ts";

/** Run in each actor's `onMigrate`. */
export const KEPT_TABLE =
  "CREATE TABLE IF NOT EXISTS kept (name TEXT PRIMARY KEY, json TEXT NOT NULL) WITHOUT ROWID";

/** Rows in one statement: two parameters each, far under SQLite's limit. */
const BATCH = 200;

/** The keys of `value` that get a row: not one that is `undefined`, as JSON has no `undefined`. */
function keptKeys(value: object): [string, unknown][] {
  const keys = Object.entries(value).filter(([, v]) => v !== undefined);
  // A row reads back as `key/entry` when it is an entry, so a plain key cannot hold a slash.
  for (const [key] of keys) if (key.includes("/")) throw new Error(`kept: the key ${key} has a slash`);
  return keys;
}

export class Kept<T extends object> {
  /** Each row's JSON as last written. */
  private readonly written: Map<string, string>;
  /** Rows not under a `byEntry` key: each save looks for every one of them. */
  private readonly scannedWritten = new Set<string>();
  /** Entries changed since the last save, per `byEntry` key. */
  private readonly dirtyEntries: Map<string, Set<string>>;
  /** `byEntry` keys needing a full reconciliation on the next save (e.g. initial write or bulk mutation). */
  private readonly fullScan: Set<string>;
  /** A save asked for that hasn't started: whoever asks before it does shares it. */
  private queued: Promise<void> | null = null;
  private tail: Promise<void> = Promise.resolve();

  private constructor(
    readonly value: T,
    private readonly db: TxSql,
    byEntry: readonly string[],
    written: Map<string, string>,
  ) {
    this.written = written;
    this.dirtyEntries = new Map(byEntry.map((key) => [key, new Set()]));
    // A key with no entry on disk may have some to write.
    this.fullScan = new Set(byEntry);
    for (const name of written.keys()) {
      const key = name.split("/", 1)[0]!;
      if (name.includes("/") && this.dirtyEntries.has(key)) this.fullScan.delete(key);
      else this.scannedWritten.add(name);
    }
  }

  /** Marks one entry under a `byEntry` key as changed or removed: a save writes no other. */
  markDirty(key: string, entry: string | number): void {
    this.dirtyEntries.get(key)?.add(String(entry));
  }

  /** Forces the next save to scan every entry under a `byEntry` key. */
  markAllDirty(key: string): void {
    if (this.dirtyEntries.has(key)) this.fullScan.add(key);
  }

  /**
   * What `db` has kept, or `fresh()` when it has kept nothing (written by the first `save`). Without
   * `fresh`, nothing kept is an error: an actor made with its input (`Kept.create`) always has rows.
   */
  static async load<T extends object>(
    db: TxSql,
    byEntry: readonly string[] = [],
    fresh?: () => T,
  ): Promise<Kept<T>> {
    const rows = (await db.execute("SELECT name, json FROM kept")) as { name: string; json: string }[];
    if (rows.length === 0) {
      if (!fresh) throw new Error("kept: nothing was kept for this actor");
      return new Kept(fresh(), db, byEntry, new Map());
    }
    const value: Record<string, unknown> = {};
    for (const { name, json } of rows) {
      const slash = name.indexOf("/");
      if (slash < 0) {
        value[name] = JSON.parse(json);
        continue;
      }

      const key = name.slice(0, slash);
      const entry = name.slice(slash + 1);
      value[key] ??= {};
      (value[key] as Record<string, unknown>)[entry] = JSON.parse(json);
    }
    // With no entries there are no rows to say the key was there.
    for (const key of byEntry) value[key] ??= {};
    return new Kept(value as T, db, byEntry, new Map(rows.map((r) => [r.name, r.json])));
  }

  /** Writes a new actor's first `value`, in its `onCreate`: `load` reads it back. */
  static async create(db: Sql, value: object): Promise<void> {
    await upsert(
      db,
      keptKeys(value).map(([key, v]) => [key, JSON.stringify(v)]),
    );
  }

  /**
   * Writes what changed since the last save; resolves when it is on disk. Saves run one at a time, and a
   * save that hasn't started yet covers every change made until it does.
   */
  save(): Promise<void> {
    if (this.queued) return this.queued;
    const run = this.tail.then(() => {
      this.queued = null;
      return this.write();
    });
    this.queued = run;
    // The next save waits for this one to settle, failed or not, so one failure does not block the queue.
    // The caller still gets the error, through `run`.
    this.tail = run.catch(() => {});
    return run;
  }

  /** Writes the rows in one transaction, so a failure leaves the disk as it was. */
  private persist(changed: [string, string][], gone: string[]): Promise<void> {
    return this.db.transaction(
      async (tx) => {
        await upsert(tx, changed);
        await deleteRows(tx, gone);
      },
      { name: "keep" },
    );
  }

  private async write(): Promise<void> {
    const changed: [string, string][] = [];
    const gone: string[] = [];
    const scannedSeen = new Set<string>();
    const retriedFull: string[] = [];
    const retriedDirty: [string, Set<string>][] = [];

    for (const [key, v] of keptKeys(this.value)) {
      const dirty = this.dirtyEntries.get(key);
      if (!dirty) {
        scannedSeen.add(key);
        const json = JSON.stringify(v);
        if (this.written.get(key) !== json) changed.push([key, json]);
        continue;
      }

      const map = v as Record<string, unknown>;
      if (this.fullScan.has(key)) {
        this.fullScan.delete(key);
        retriedFull.push(key);
        dirty.clear();
        const present = new Set<string>();
        for (const [entry, e] of Object.entries(map)) {
          if (e === undefined) continue;
          const name = `${key}/${entry}`;
          present.add(name);
          const json = JSON.stringify(e);
          if (this.written.get(name) !== json) changed.push([name, json]);
        }
        const prefix = `${key}/`;
        for (const name of this.written.keys()) {
          if (name.startsWith(prefix) && !present.has(name)) gone.push(name);
        }
        continue;
      }

      if (dirty.size === 0) continue;
      const batch = new Set(dirty);
      dirty.clear();
      retriedDirty.push([key, batch]);
      for (const entry of batch) {
        const name = `${key}/${entry}`;
        const e = map[entry];
        if (e === undefined) {
          if (this.written.has(name)) gone.push(name);
        } else {
          const json = JSON.stringify(e);
          if (this.written.get(name) !== json) changed.push([name, json]);
        }
      }
    }

    for (const name of this.scannedWritten) {
      if (!scannedSeen.has(name)) gone.push(name);
    }

    if (changed.length === 0 && gone.length === 0) return;

    try {
      await this.persist(changed, gone);
    } catch (err) {
      // Restore dirty state so a failed write is retried in full on the next save.
      for (const key of retriedFull) this.fullScan.add(key);
      for (const [key, batch] of retriedDirty) {
        const dirty = this.dirtyEntries.get(key)!;
        for (const entry of batch) dirty.add(entry);
      }
      throw err;
    }

    for (const [name, json] of changed) {
      this.written.set(name, json);
      if (!name.includes("/")) this.scannedWritten.add(name);
    }
    for (const name of gone) {
      this.written.delete(name);
      this.scannedWritten.delete(name);
    }
  }
}

async function upsert(db: Sql, rows: [string, string][]): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await db.execute(
      `INSERT INTO kept (name, json) VALUES ${batch.map(() => "(?, ?)").join(", ")}
       ON CONFLICT (name) DO UPDATE SET json = excluded.json`,
      ...batch.flat(),
    );
  }
}

async function deleteRows(db: Sql, names: string[]): Promise<void> {
  for (let i = 0; i < names.length; i += BATCH) {
    const batch = names.slice(i, i + BATCH);
    const placeholders = batch.map(() => "?").join(", ");
    await db.execute(`DELETE FROM kept WHERE name IN (${placeholders})`, ...batch);
  }
}

type Definition = { config: { actions?: Record<string, unknown> } };

/**
 * Makes every action of `definition` save before it answers, in place: what an action changed is on disk
 * when its caller hears of it, and after one that threw halfway, the disk still matches the memory. For
 * actors whose object is small; `world` saves from its loop instead.
 */
export function saveAfterActions(definition: Definition): void {
  const actions = definition.config.actions ?? {};
  for (const [name, handler] of Object.entries(actions)) {
    if (typeof handler !== "function") continue;
    actions[name] = async (c: { vars: { kept: Kept<object> } }, ...args: unknown[]) => {
      try {
        return await handler(c, ...args);
      } finally {
        await c.vars.kept.save();
      }
    };
  }
}
