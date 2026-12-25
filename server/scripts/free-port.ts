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
export function freePort(offsets = [0]): number {
  for (;;) {
    const port = 10_000 + Math.floor(Math.random() * 20_000);
    if (offsets.every((o) => canListen(port + o))) return port;
  }
}

/** A free port for an engine: RivetKit puts its peer API on +1 and its metrics on +10. */
export const freeEnginePort = (): number => freePort([0, 1, 10]);
