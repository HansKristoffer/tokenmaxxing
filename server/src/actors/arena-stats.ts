/**
 * How everybody has done in the shooter, a row a player a day. What happens is counted in memory and written now and
 * then: a kill in the middle of a fight waits for no disk.
 */
import { addStats, type FpsStats, noStats, STAT_KEYS } from "@tokenmaxxing/core/fps/stats.ts";
import { addColumns, all, type Sql, type TxSql } from "./shared.ts";

export const STATS_TABLE = `CREATE TABLE IF NOT EXISTS fps_daily (
  day TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  ${STAT_KEYS.map((k) => `${k} INTEGER NOT NULL DEFAULT 0`).join(",\n  ")},
  PRIMARY KEY (user_id, day)
) WITHOUT ROWID`;

/** The table, and what it has gained since some databases made theirs. */
export async function migrateStats(sql: Sql): Promise<void> {
  await sql.execute(STATS_TABLE);
  await addColumns(sql, "fps_daily", { bosses: "INTEGER NOT NULL DEFAULT 0" });
}

/** The most rows a scoreboard has: today's best. */
const BOARD_MOST = 40;

interface Counted {
  day: string;
  userId: number;
  stats: FpsStats;
}
export interface Standing {
  id: number;
  today: FpsStats;
  ever: FpsStats;
}

export class Tally {
  private waiting = new Map<string, Counted>();
  /** Writes one after the other. */
  private writing: Promise<void> = Promise.resolve();

  /** `part` more for `userId` on `day`. */
  add(day: string, userId: number, part: Partial<FpsStats>): void {
    const key = `${day}:${userId}`;
    const was = this.waiting.get(key)?.stats ?? noStats();
    this.waiting.set(key, { day, userId, stats: addStats(was, part) });
  }

  /** Writes what has been counted. What fails to be written is counted still, for the next time. */
  flush(sql: TxSql): Promise<void> {
    const next = this.writing.then(async () => {
      if (this.waiting.size === 0) return;
      const taken = this.waiting;
      this.waiting = new Map();
      try {
        await sql.transaction(async (tx) => {
          for (const { day, userId, stats } of taken.values())
            await tx.execute(
              `INSERT INTO fps_daily (day, user_id, ${STAT_KEYS.join(", ")})
               VALUES (?, ?, ${STAT_KEYS.map(() => "?").join(", ")})
               ON CONFLICT (user_id, day) DO UPDATE SET ${STAT_KEYS.map((k) => `${k} = ${k} + excluded.${k}`).join(", ")}`,
              day,
              userId,
              ...STAT_KEYS.map((k) => stats[k]),
            );
        });
      } catch (err) {
        for (const { day, userId, stats } of taken.values()) this.add(day, userId, stats);
        throw err;
      }
    });
    // One that failed doesn't stop the next.
    this.writing = next.catch(() => {});
    return next;
  }

  /** Everybody who has done anything on `day`, and `also`, with all they ever did. */
  async standings(sql: TxSql, day: string, also: readonly number[]): Promise<Standing[]> {
    await this.flush(sql);
    const sum = (name: string, value: (k: string) => string) =>
      STAT_KEYS.map((k) => `SUM(${value(k)}) AS ${name}_${k}`).join(", ");
    const rows = await all<Record<string, number>>(
      sql,
      `SELECT user_id AS id, ${sum("ever", (k) => k)}, ${sum("today", (k) => `CASE WHEN day = ?1 THEN ${k} ELSE 0 END`)}
       FROM fps_daily
       WHERE user_id IN (SELECT user_id FROM fps_daily WHERE day = ?1)
          OR user_id IN (SELECT value FROM json_each(?2))
       GROUP BY user_id
       ORDER BY today_kills DESC, today_deaths, ever_kills DESC
       LIMIT ${BOARD_MOST}`,
      day,
      JSON.stringify(also),
    );
    const read = (r: Record<string, number>, name: string) =>
      Object.fromEntries(STAT_KEYS.map((k) => [k, r[`${name}_${k}`] ?? 0])) as unknown as FpsStats;
    const known: Standing[] = rows.map((r) => ({
      id: r.id!,
      today: read(r, "today"),
      ever: read(r, "ever"),
    }));
    // In the fight for the first time, with nothing to show for it yet.
    const missing = also.filter((id) => !known.some((r) => r.id === id));
    return [...known, ...missing.map((id) => ({ id, today: noStats(), ever: noStats() }))];
  }

  /** Nothing is kept of a deleted account. */
  async forget(sql: Sql, userId: number): Promise<void> {
    for (const key of [...this.waiting.keys()]) if (key.endsWith(`:${userId}`)) this.waiting.delete(key);
    await sql.execute("DELETE FROM fps_daily WHERE user_id = ?", userId);
  }
}
