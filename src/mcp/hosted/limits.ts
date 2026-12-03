/** What a request gets from the limiter: a place to run in (and to give back), or a reason to wait. */
export type Slot =
  { ok: true; finish(): void } | { ok: false; reason: "rate" | "busy"; retryAfterSeconds: number };

export interface Limiter {
  /** Asks for a place for one call by this person. Call `finish` when the call is over. */
  start(key: string): Slot;
  /** How many people are being remembered. */
  size(): number;
}

export interface LimiterOptions {
  /** How many calls a person may start in a minute. Default 120. */
  perMinute?: number;
  /** How many calls of one person may run at the same time. Default 4. */
  inFlight?: number;
  /** How many people are remembered at most. Default 5000. */
  maxPeople?: number;
  now?: () => number;
}

const MINUTE_MS = 60_000;

/**
 * Keeps one person's agent from hammering the sync server and the database: a number of calls a minute, and a number at
 * the same time. A call that is refused for being busy does not use up the minute. This remembers in the memory of one
 * running copy of the connector, so on a host that runs several copies each has its own count: it bounds a runaway agent,
 * it is not an exact quota.
 */
export function createLimiter(options: LimiterOptions = {}): Limiter {
  const { perMinute = 120, inFlight = 4, maxPeople = 5000, now = Date.now } = options;
  const people = new Map<string, { calls: number[]; running: number }>();

  /** Makes room for one more person: forgets people who are not doing anything, then the longest remembered. */
  function makeRoom() {
    const cutoff = now() - MINUTE_MS;
    for (const [key, state] of people) {
      if (state.running === 0 && state.calls.every((time) => time <= cutoff)) people.delete(key);
    }
    for (const [key, state] of people) {
      if (people.size < maxPeople) break;
      if (state.running === 0) people.delete(key);
    }
  }

  return {
    size: () => people.size,

    start(key) {
      const time = now();
      let state = people.get(key);
      if (!state) {
        if (people.size >= maxPeople) makeRoom();
        state = { calls: [], running: 0 };
        people.set(key, state);
      }
      state.calls = state.calls.filter((started) => started > time - MINUTE_MS);
      if (state.running >= inFlight) return { ok: false, reason: "busy", retryAfterSeconds: 1 };
      if (state.calls.length >= perMinute) {
        const wait = Math.ceil((state.calls[0] + MINUTE_MS - time) / 1000);
        return { ok: false, reason: "rate", retryAfterSeconds: Math.max(1, wait) };
      }
      state.calls.push(time);
      state.running++;
      const mine = state;
      let finished = false;
      return {
        ok: true,
        finish() {
          if (finished) return;
          finished = true;
          mine.running = Math.max(0, mine.running - 1);
        },
      };
    },
  };
}
