export interface RateLimitResult {
  allowed: boolean;
  /** How many more tries fit in the window after this one. */
  remaining: number;
  /** When refused: how many seconds until a try is allowed again (at least 1). 0 when allowed. */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  /** Counts a try by this visitor (when it is allowed) and says whether it may go ahead. */
  check: (key: string) => RateLimitResult;
  /** How many visitors are being remembered (for the tests). */
  size: () => number;
}

interface Options {
  /** How many tries one visitor gets in a window. */
  limit: number;
  windowMs: number;
  /** The clock, in milliseconds. Replaced in tests. */
  now?: () => number;
  /** Above this many remembered visitors, the ones with nothing left in the window are forgotten. */
  maxKeys?: number;
}

/**
 * A sliding-window limit: each visitor may try `limit` times in any `windowMs`. Places free up one at a time as
 * old tries leave the window. It lives in the memory of one server process, so it is a brake and not a wall: a
 * restart starts the counts again, and several server copies each count on their own.
 */
export function createRateLimiter({
  limit,
  windowMs,
  now = Date.now,
  maxKeys = 1000,
}: Options): RateLimiter {
  if (!Number.isInteger(limit) || limit < 1)
    throw new Error("The limit must be a whole number of 1 or more.");
  if (!(windowMs > 0)) throw new Error("The window must be longer than 0.");

  const tries = new Map<string, number[]>();

  /** Forgets visitors with nothing left in the window; if that is not enough, the longest-quiet ones. */
  function tidy(time: number) {
    for (const [key, times] of tries) {
      if (times.every((t) => time - t >= windowMs)) tries.delete(key);
    }
    for (const key of tries.keys()) {
      if (tries.size <= maxKeys * 4) break;
      tries.delete(key);
    }
  }

  return {
    check(key) {
      const time = now();
      const recent = (tries.get(key) ?? []).filter((t) => time - t < windowMs);
      if (recent.length >= limit) {
        tries.set(key, recent);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - time) / 1000)),
        };
      }
      recent.push(time);
      tries.delete(key); // so that the longest-quiet visitors come first when tidying
      tries.set(key, recent);
      if (tries.size > maxKeys) tidy(time);
      return { allowed: true, remaining: limit - recent.length, retryAfterSeconds: 0 };
    },
    size: () => tries.size,
  };
}
