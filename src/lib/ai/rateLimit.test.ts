import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rateLimit";

function setup(limit = 3, windowMs = 60_000) {
  let time = 1_000_000;
  const limiter = createRateLimiter({ limit, windowMs, now: () => time });
  return { limiter, advance: (ms: number) => (time += ms) };
}

describe("createRateLimiter", () => {
  it("lets a visitor in until the limit is reached, and counts down what is left", () => {
    const { limiter } = setup(3);
    expect(limiter.check("a")).toMatchObject({ allowed: true, remaining: 2 });
    expect(limiter.check("a")).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.check("a")).toMatchObject({ allowed: true, remaining: 0 });
    expect(limiter.check("a")).toMatchObject({ allowed: false, remaining: 0 });
  });

  it("says how long to wait: until the oldest use leaves the window", () => {
    const { limiter, advance } = setup(2, 60_000);
    limiter.check("a");
    advance(10_000);
    limiter.check("a");
    advance(5_000);
    // the first use was 15 s ago and leaves the window in 45 s
    expect(limiter.check("a")).toEqual({ allowed: false, remaining: 0, retryAfterSeconds: 45 });
  });

  it("never says to wait for less than a second", () => {
    const { limiter, advance } = setup(1, 1_000);
    limiter.check("a");
    advance(999.5);
    expect(limiter.check("a").retryAfterSeconds).toBe(1);
  });

  it("lets the visitor in again once the old uses have left the window", () => {
    const { limiter, advance } = setup(2, 60_000);
    limiter.check("a");
    limiter.check("a");
    expect(limiter.check("a").allowed).toBe(false);
    advance(60_001);
    expect(limiter.check("a")).toMatchObject({ allowed: true, remaining: 1 });
  });

  it("frees one place at a time, not the whole limit at once", () => {
    const { limiter, advance } = setup(2, 60_000);
    limiter.check("a"); // t = 0
    advance(30_000);
    limiter.check("a"); // t = 30 s
    advance(30_001); // the first has left, the second has not
    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(false);
  });

  it("does not count a refused try", () => {
    const { limiter, advance } = setup(1, 60_000);
    limiter.check("a");
    for (let i = 0; i < 10; i++) limiter.check("a");
    advance(60_001);
    expect(limiter.check("a").allowed).toBe(true);
  });

  it("keeps visitors apart", () => {
    const { limiter } = setup(1);
    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("b").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(false);
  });

  it("does not remember every visitor for ever", () => {
    let time = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1_000, now: () => time, maxKeys: 50 });
    for (let i = 0; i < 500; i++) {
      limiter.check(`visitor-${i}`);
      time += 10;
    }
    expect(limiter.size()).toBeLessThanOrEqual(150);
  });

  it("refuses limits that make no sense", () => {
    expect(() => createRateLimiter({ limit: 0, windowMs: 1000 })).toThrow();
    expect(() => createRateLimiter({ limit: 1.5, windowMs: 1000 })).toThrow();
    expect(() => createRateLimiter({ limit: 1, windowMs: 0 })).toThrow();
  });
});
