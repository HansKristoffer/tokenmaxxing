/**
 * How many agents each player's computers said are in the middle of a turn (`world.agentsNow`). Held in
 * memory and nowhere else; a computer silent for `REPORT_STALE_MS` says nothing of its agents either.
 */
import { REPORT_STALE_MS, RUNNING_MOST } from "@tokenmaxxing/core/agents-now.ts";

interface Said {
  running: number;
  at: number;
}

export class AgentCounts {
  /** By player, then by computer. Only computers with something running are kept. */
  private readonly players = new Map<number, Map<number, Said>>();

  say(userId: number, computer: number, running: number, now: number): void {
    const computers = this.players.get(userId) ?? new Map<number, Said>();
    if (running > 0) computers.set(computer, { running, at: now });
    else computers.delete(computer);
    if (computers.size > 0) this.players.set(userId, computers);
    else this.players.delete(userId);
  }

  /** Every computer of `userId`'s together. */
  running(userId: number, now: number): number {
    let sum = 0;
    for (const said of this.players.get(userId)?.values() ?? []) {
      if (now - said.at < REPORT_STALE_MS) sum += said.running;
    }
    return Math.min(sum, RUNNING_MOST);
  }

  /** Forgets the computers gone silent, and says whose count that changed. */
  lapse(now: number): number[] {
    const changed: number[] = [];
    for (const [userId, computers] of this.players) {
      const before = computers.size;
      for (const [computer, said] of computers) {
        if (now - said.at >= REPORT_STALE_MS) computers.delete(computer);
      }
      if (computers.size < before) changed.push(userId);
      if (computers.size === 0) this.players.delete(userId);
    }
    return changed;
  }
}
