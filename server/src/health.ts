import { getErrorMessage } from "hanzio";

/**
 * `probe`, one at a time, given `timeoutMs` to answer: null when it did, otherwise what went wrong.
 * A probe that hasn't returned is shared: after its timeout every call fails at once without sending
 * another, so a stuck engine never collects a backlog of probes.
 */
export function coalescedProbe(
  probe: () => Promise<unknown>,
  timeoutMs: number,
): () => Promise<string | null> {
  let pending: Promise<string | null> | undefined;
  return () =>
    (pending ??= new Promise((resolve) => {
      const started = performance.now();
      const ms = () => Math.round(performance.now() - started);
      const timer = setTimeout(() => resolve(`no answer in ${ms()} ms`), timeoutMs);
      void Promise.resolve()
        .then(probe)
        .then(
          () => null,
          (err) => `error after ${ms()} ms: ${getErrorMessage(err)}`,
        )
        .then((failure) => {
          clearTimeout(timer);
          resolve(failure);
          pending = undefined;
        });
    }));
}

/** The `/health` route: 200 once `probe` answers, 503 when it fails or is stuck. */
export function healthCheck(probe: () => Promise<unknown>, version: string, timeoutMs = 5_000) {
  const check = coalescedProbe(probe, timeoutMs);
  return async (): Promise<Response> => {
    const ok = (await check()) === null;
    return Response.json({ ok, version }, { status: ok ? 200 : 503 });
  };
}
