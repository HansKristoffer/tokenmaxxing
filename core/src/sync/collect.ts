import {
  type Source as Extracted,
  type CollectOptions as ExtractOptions,
  collect as extract,
} from "llm-usage-extraction";
import {
  type CapyAccount,
  capyKeyId,
  capyWindow,
  fetchCapyUsage,
  localCapyAccounts,
} from "../sources/capy.ts";
import { fetchPullRequests, type GithubAccount, localGithubAccounts } from "../sources/github.ts";
import type { GithubProblem, Source, SyncState, TokenEvent } from "../types.ts";

const GITHUB_EVERY_MS = 15 * 60_000;
const CAPY_EVERY_MS = 10 * 60_000;

/**
 * What each account answers. One that fails is reported and left out, so it can't hold back the others' events; every
 * one failing throws, so the next sync asks again.
 */
async function fromEach<A, R>(
  accounts: readonly A[],
  ask: (account: A) => Promise<R>,
  onError: (err: unknown) => void,
): Promise<[A, R][]> {
  const errors: unknown[] = [];
  const answers: [A, R][] = [];
  for (const account of accounts)
    try {
      answers.push([account, await ask(account)]);
    } catch (err) {
      errors.push(err);
    }
  if (errors.length > 0 && answers.length === 0) throw errors[0];
  for (const err of errors) onError(err);
  return answers;
}

interface Batch {
  events: TokenEvent[];
  /** Apply to the state only after the server has acked `events`. */
  commit: (state: SyncState) => SyncState;
}

export interface CollectOptions extends Omit<ExtractOptions, "enabled"> {
  enabled: ReadonlySet<Source>;
  /** The GitHub accounts to count PRs for; defaults to `gh`'s, then git's saved login. null skips PRs. */
  githubAccounts?: (() => Promise<GithubAccount[] | GithubProblem>) | null;
  githubFetch?: typeof fetch;
  /** The Capy API keys to read usage with; defaults to `CAPY_API_KEY` and the key file. null skips Capy. */
  capyAccounts?: (() => Promise<CapyAccount[]>) | null;
  capyFetch?: typeof fetch;
}

/**
 * What llm-usage-extraction reads for our sources. Our `cursor_local` is Cursor's dashboard (its
 * `cursor_api`, with Grok Bot), never its local Cursor parsers, which would count the same usage twice.
 * GitHub and Capy are read here. Router histories require an explicit CLI import.
 */
const extracted = (enabled: ReadonlySet<Source>): Set<Extracted> =>
  new Set(
    [...enabled].flatMap((s): Extracted[] => {
      // Cursor's dashboard covers both its own usage and Grok Bot's.
      if (s === "cursor_local") return ["cursor_api", "grok_bot"];
      // Router histories are explicit imports only. GitHub and Capy are collected below.
      if (s === "omniroute" || s === "9router") return [];
      if (s === "github" || s === "capy") return [];
      return [s];
    }),
  );

/**
 * Every enabled source's new events in batches, from the offsets in `state`: the logs, OpenCode's and
 * Antigravity's databases and Cursor's dashboard through llm-usage-extraction, then Capy's usage API, then
 * GitHub PRs. A caller that stops early (send failed) just re-reads the same events next time.
 */
export async function* collect(state: SyncState, opts: CollectOptions): AsyncGenerator<Batch> {
  const { enabled, githubAccounts, githubFetch, capyAccounts, capyFetch, ...rest } = opts;
  for await (const batch of extract(state, { ...rest, enabled: extracted(enabled) })) {
    yield {
      // The server reconciles Cursor estimates against dashboard rows stored as `cursor_local`.
      events: batch.events.map((e) => ({
        ...e,
        source: e.source === "cursor_api" ? "cursor_local" : e.source,
      })),
      commit: batch.commit,
    };
  }

  const now = (opts.now ?? Date.now)();

  // Capy counts usage by the hour, and each read covers the days still settling: asking more often
  // than this would mostly re-read the same buckets.
  if (enabled.has("capy") && capyAccounts !== null && now - (state.capy?.checkedAt ?? 0) >= CAPY_EVERY_MS) {
    try {
      const to = { ...state.capy?.to };
      const events: TokenEvent[] = [];
      const answers = await fromEach(
        await (capyAccounts ?? localCapyAccounts)(),
        (account) => fetchCapyUsage(account, capyWindow(to[capyKeyId(account.key)], now), capyFetch),
        (err) => opts.onError?.(err, "capy"),
      );
      for (const [account, r] of answers) {
        const id = capyKeyId(account.key);
        events.push(...r.events);
        if ("to" in r) to[id] = r.to;
        else opts.onError?.(r.problem, "capy");
      }
      yield { events, commit: (s) => ({ ...s, capy: { to, checkedAt: now } }) };
    } catch (err) {
      opts.onError?.(err, "capy");
    }
  }

  // PRs change a few times a day, and search has a tight rate limit: ask at most every 15 minutes.
  const githubIsDue = now - (state.github?.checkedAt ?? 0) >= GITHUB_EVERY_MS;
  if (!enabled.has("github") || githubAccounts === null || !githubIsDue) return;

  try {
    const found = await (githubAccounts ?? localGithubAccounts)();
    const cursors = { ...state.github?.cursors };
    const events: TokenEvent[] = [];
    let problem: GithubProblem | undefined;

    if (typeof found === "string") {
      problem = found;
    } else {
      let rejected = 0;
      const onError = (err: unknown) => opts.onError?.(err, "github");
      const keyOf = (a: GithubAccount) => `${a.host}/${a.login}`;
      const answers = await fromEach(
        found,
        (account) => fetchPullRequests(account, cursors[keyOf(account)] ?? null, githubFetch, onError),
        onError,
      );
      for (const [account, r] of answers) {
        const key = keyOf(account);
        events.push(...r.events);
        if (r.since) cursors[key] = r.since;
        if (r.rejected) rejected++;
      }

      // Every account refused us: the token is gone, not just one account's.
      if (rejected === found.length) problem = "signed_out";
    }

    yield {
      events,
      commit: (s) => ({ ...s, github: { cursors, checkedAt: now, ...(problem ? { problem } : {}) } }),
    };
  } catch (err) {
    opts.onError?.(err, "github");
  }
}
