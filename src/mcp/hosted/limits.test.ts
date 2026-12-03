import { describe, expect, it } from "vitest";
import { createLimiter } from "./limits";

describe("createLimiter: how many calls", () => {
  it("lets a person make that many calls a minute, then asks them to wait", () => {
    const now = 1_000_000;
    const limiter = createLimiter({ perMinute: 3, now: () => now });
    for (let i = 0; i < 3; i++) {
      const slot = limiter.start("ann");
      expect(slot.ok).toBe(true);
      if (slot.ok) slot.finish();
    }
    const refused = limiter.start("ann");
    expect(refused).toMatchObject({ ok: false, reason: "rate" });
    if (!refused.ok) {
      expect(refused.retryAfterSeconds).toBeGreaterThan(0);
      expect(refused.retryAfterSeconds).toBeLessThanOrEqual(60);
    }
  });

  it("lets them in again once the minute has passed, one call at a time as the old ones age out", () => {
    let now = 1_000_000;
    const limiter = createLimiter({ perMinute: 2, now: () => now });
    for (const step of [0, 30_000]) {
      now = 1_000_000 + step;
      const slot = limiter.start("ann");
      if (slot.ok) slot.finish();
    }
    expect(limiter.start("ann").ok).toBe(false);
    now = 1_000_000 + 61_000; // the first call is more than a minute old, the second is not
    const slot = limiter.start("ann");
    expect(slot.ok).toBe(true);
    if (slot.ok) slot.finish();
    expect(limiter.start("ann").ok).toBe(false);
  });

  it("counts every person on their own", () => {
    const limiter = createLimiter({ perMinute: 1 });
    expect(limiter.start("ann").ok).toBe(true);
    expect(limiter.start("ann").ok).toBe(false);
    expect(limiter.start("bob").ok).toBe(true);
  });
});

describe("createLimiter: how many at once", () => {
  it("refuses a call while that many are running, and lets the next in when one finishes", () => {
    const limiter = createLimiter({ perMinute: 100, inFlight: 2 });
    const first = limiter.start("ann");
    const second = limiter.start("ann");
    expect(first.ok && second.ok).toBe(true);
    expect(limiter.start("ann")).toMatchObject({ ok: false, reason: "busy" });
    if (first.ok) first.finish();
    const third = limiter.start("ann");
    expect(third.ok).toBe(true);
  });

  it("does not count a call that was refused for being busy against the minute", () => {
    const limiter = createLimiter({ perMinute: 2, inFlight: 1 });
    const running = limiter.start("ann");
    for (let i = 0; i < 5; i++) expect(limiter.start("ann")).toMatchObject({ reason: "busy" });
    if (running.ok) running.finish();
    expect(limiter.start("ann").ok).toBe(true);
  });

  it("finishing twice does not free two places", () => {
    const limiter = createLimiter({ perMinute: 100, inFlight: 1 });
    const slot = limiter.start("ann");
    if (!slot.ok) throw new Error("should be ok");
    slot.finish();
    slot.finish();
    const next = limiter.start("ann");
    expect(next.ok).toBe(true);
    expect(limiter.start("ann")).toMatchObject({ ok: false, reason: "busy" });
  });
});

describe("createLimiter: memory", () => {
  it("does not keep growing when many different people call once", () => {
    const limiter = createLimiter({ perMinute: 5, maxPeople: 50 });
    for (let i = 0; i < 500; i++) {
      const slot = limiter.start(`person-${i}`);
      if (slot.ok) slot.finish();
    }
    expect(limiter.size()).toBeLessThanOrEqual(50);
  });
});
