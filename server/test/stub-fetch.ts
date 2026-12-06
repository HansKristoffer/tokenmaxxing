import { spyOn } from "bun:test";

/**
 * Answers every `fetch` with `reply(url, init)`: a JSON body, or an Error to throw; `ok: false` makes
 * it an error page. Returns the spy; the test file's `afterEach(() => mock.restore())` puts fetch back.
 */
export const stubFetch = (reply: (url: string, init?: RequestInit) => unknown, ok = true) =>
  spyOn(globalThis, "fetch").mockImplementation((async (url: string, init?: RequestInit) => {
    const body = reply(url, init);
    if (body instanceof Error) throw body;
    return { ok, json: async () => body };
  }) as unknown as typeof fetch);
