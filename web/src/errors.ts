/** Failed server calls, for the game and the admin page alike (no connection of its own). */

/** What a failed call says: the server's own words, whole. */
export const errorText = (err: unknown): string =>
  (err as { message?: string } | null)?.message || "Something went wrong.";

/** What a failed call says went wrong: "unauthorized", "forbidden"… */
export const errorCode = (err: unknown): string | undefined => (err as { code?: string } | null)?.code;
