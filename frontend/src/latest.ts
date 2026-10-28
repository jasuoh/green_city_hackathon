// Only the newest of several requests counts: older answers arriving late are dropped.

export const STALE = Symbol("stale");

/**
 * A guard for a series of requests: wrap each promise with it, and every promise except the one
 * wrapped last resolves to STALE, whether it succeeds or fails.
 */
export function latest<T>(): (p: Promise<T>) => Promise<T | typeof STALE> {
  let newest = 0;
  return (p) => {
    const id = ++newest;
    return p.then(
      (value) => (id === newest ? value : STALE),
      (error: unknown) => {
        if (id !== newest) return STALE;
        throw error;
      },
    );
  };
}
