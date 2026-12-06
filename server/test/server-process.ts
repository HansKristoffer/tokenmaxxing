/**
 * The real server for tests: `main.ts` in a subprocess with its engine, on a throwaway data dir and free ports,
 * so the proxy, the engine and every actor are the production code paths. `rivet.ts` keeps one per test process;
 * `restart.test.ts` stops and starts its own on a store it keeps.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "rivetkit/client";
import type { registry as Registry } from "../src/actors/registry.ts";
import { stopEngine } from "../src/engine.ts";
import { atExit } from "./cleanup.ts";

/** The admin page's token on the test server. */
export const ADMIN_TOKEN = "test-admin-token-0123456789abcdef";

const canListen = (port: number) => {
  try {
    Bun.listen({ hostname: "127.0.0.1", port, socket: { data() {} } }).stop(true);
    return true;
  } catch {
    return false;
  }
};

/**
 * A port free right now, `port + offset` too for each offset. Below the ephemeral ranges (Linux
 * from 32768, macOS from 49152), so an outgoing connection can't take it before the server does.
 */
function freePort(offsets = [0]): number {
  for (;;) {
    const port = 10_000 + Math.floor(Math.random() * 20_000);
    if (offsets.every((o) => canListen(port + o))) return port;
  }
}

/** A free port for an engine: RivetKit puts its peer API on +1 and its metrics on +10. */
export const enginePort = (): number => freePort([0, 1, 10]);

/** A data dir of its own, removed once the test process is done with its servers. */
export function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), "tokenmaxxing-test-"));
  atExit.push(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return join(dir, "rivet");
}

async function healthy(origin: string, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const ok = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(5_000) }).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) return true;
    await Bun.sleep(50);
  }
  return false;
}

const output = (path: string) =>
  Bun.file(path)
    .text()
    .catch(() => "");

/**
 * The real server on `storage`, its engine on `engine`, once `/health` answers. `stop` ends it as a deploy
 * would, `crash` as a machine that lost power; a start that fails within `ms` crashes it and throws the end of
 * its log. Whatever is still running when the test process is done is crashed then.
 */
export async function spawnServer(storage: string, engine = enginePort(), ms = 60_000) {
  const port = freePort();
  const log = `${storage}.log`;
  const server = Bun.spawn(["bun", join(import.meta.dir, "../src/main.ts")], {
    env: {
      ...process.env,
      PORT: String(port),
      TOKENMAXXING_HOST: "127.0.0.1",
      RIVET_RUN_ENGINE_PORT: String(engine),
      RIVETKIT_STORAGE_PATH: storage,
      RIVET_LOG_LEVEL: "error",
      // Answers each actor call ~40 ms sooner (no wait on a delayed ACK); as in the Dockerfile.
      RIVET__GUARD__TCP_NODELAY: "true",
      // No GitHub reads from tests: the star counter stays blank.
      GITHUB_STARS: "off",
      // Company websites stay on the sign; no scraping or Claude calls from tests.
      FIRECRAWL_API_KEY: "",
      ANTHROPIC_API_KEY: "",
      // Green hours pay coins: the live grid would move balances the tests count.
      GRID_FEED: "off",
      // While Claude's or OpenAI's status page reports an incident the bots sit at a picnic: a test of
      // what bots do would pass or fail with the real world.
      PICNIC_OUTAGE: "off",
      ADMIN_TOKEN,
      // Most tests buy from wherever they stand; the shop rule is tested with `strictShops`.
      SHOPS_ANYWHERE: "1",
      // Test accounts are minutes old; the hall's own tests hold a buyer to the rule in SQL.
      MARKET_ANY_AGE: "1",
      // The statue reads LMArena only where it's asked to: tests pin it from the admin page.
      STATUE_FEED: "off",
      // Every test comes from 127.0.0.1; `signUp` in rivet.ts poses as a new address each time instead.
      GATEWAY_REQUESTS_PER_MIN: "1000000",
      GATEWAY_SOCKETS_PER_MIN: "1000000",
    },
    stdout: Bun.file(log),
    stderr: Bun.file(`${log}.err`),
  });
  // The engine is its own process and outlives the server, so it is stopped by its port.
  const crash = async () => {
    server.kill("SIGKILL");
    await server.exited;
    await stopEngine(engine, 0);
  };
  atExit.push(crash);
  const origin = `http://127.0.0.1:${port}`;
  if (!(await Promise.race([healthy(origin, ms), server.exited.then(() => false)]))) {
    const why = (await output(log)) + (await output(`${log}.err`));
    await crash();
    throw new Error(`test server didn't start:\n${why.slice(-2_000)}`);
  }
  return {
    origin,
    client: createClient<typeof Registry>({ endpoint: `${origin}/api/rivet` }),
    async stop() {
      server.kill("SIGTERM");
      await server.exited;
      await stopEngine(engine);
    },
    crash,
  };
}
