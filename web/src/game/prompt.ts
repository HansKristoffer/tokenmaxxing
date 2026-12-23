/**
 * What E would do, in words. Each thing that answers E does its one effect through `act`, so the line at the bottom
 * is read off the very same chain of handlers that the key runs: asked for its name, a handler says it and does
 * nothing.
 */
let probing: { label: string | null } | null = null;

/**
 * A handler's effect: run it, or, while the prompt is asking, only note its name. Returns a truthy "taken", which
 * is the effect's own promise when it has one to wait for.
 */
export function act(label: string, run: () => Promise<void>): Promise<void> | true;
export function act(label: string, run: () => unknown): true;
export function act(label: string, run: () => unknown): unknown {
  if (probing) {
    probing.label = label;
    return true;
  }
  const done = run();
  return done instanceof Promise ? done : true;
}

/** The name of what `chain` would do, or null when nothing in it answers. */
export function labelOf(chain: () => void): string | null {
  const found = { label: null as string | null };
  const before = probing;
  probing = found;
  try {
    chain();
  } finally {
    probing = before;
  }
  return found.label;
}
