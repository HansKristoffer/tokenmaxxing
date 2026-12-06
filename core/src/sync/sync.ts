import { chunkArray } from "hanzio";
import { type IngestResponse, SOURCES, type SyncState, type TokenEvent } from "../types.ts";
import { type CollectOptions, collect } from "./collect.ts";
import { saveState } from "./state.ts";

/**
 * Every source is read unless `enabled` narrows it (tests); `githubAccounts: null` skips GitHub.
 * `dirs` replaces a source's default folders (tests).
 */
interface SyncOptions extends Partial<CollectOptions> {
  statePath: string;
  send: (events: TokenEvent[]) => Promise<IngestResponse>;
}

interface SyncResult {
  state: SyncState;
  sent: number;
  inserted: number;
}

/** Server rejects bodies above this; batches are split to fit. */
const MAX_EVENTS_PER_REQUEST = 1000;

/**
 * Read new events and send them. State is saved after every acked batch, so
 * an interrupted first sync resumes where it stopped. A send failure throws
 * with the state up to the last acked batch already persisted.
 */
export async function sync(state: SyncState, opts: SyncOptions): Promise<SyncResult> {
  let sent = 0;
  let inserted = 0;

  const { statePath, send, enabled = new Set(SOURCES), ...rest } = opts;

  for await (const batch of collect(state, { ...rest, enabled })) {
    // A batch is acked piece by piece; the state moves on only once every piece is in.
    for (const events of chunkArray(batch.events, MAX_EVENTS_PER_REQUEST)) {
      const r = await send(events);
      inserted += r.inserted;
    }

    sent += batch.events.length;
    state = batch.commit(state);
    await saveState(statePath, state);
  }

  return { state, sent, inserted };
}
