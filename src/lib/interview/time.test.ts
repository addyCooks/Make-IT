import { describe, expect, it } from "vitest";
import { formatClock, minutesLeft, secondsLeft } from "./time";

describe("secondsLeft", () => {
  it("counts the whole seconds until the end, rounding up, so the clock shows 00:00 only when time is up", () => {
    expect(secondsLeft(10_000, 0)).toBe(10);
    expect(secondsLeft(10_000, 500)).toBe(10); // 9.5 s left still shows 10
    expect(secondsLeft(10_000, 9_001)).toBe(1);
    expect(secondsLeft(10_000, 10_000)).toBe(0);
  });

  it("never goes below zero", () => {
    expect(secondsLeft(10_000, 99_999)).toBe(0);
  });
});

describe("minutesLeft", () => {
  it("is the time until the end in minutes, not rounded", () => {
    expect(minutesLeft(45 * 60_000, 0)).toBe(45);
    expect(minutesLeft(45 * 60_000, 15 * 60_000)).toBe(30);
    expect(minutesLeft(60_000, 30_000)).toBe(0.5);
  });

  it("never goes below zero", () => {
    expect(minutesLeft(1_000, 5_000)).toBe(0);
  });
});

describe("formatClock", () => {
  it("shows minutes and seconds with two digits each", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(5)).toBe("00:05");
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(45 * 60)).toBe("45:00");
    expect(formatClock(60 * 60)).toBe("60:00");
  });

  it("shows nothing odd for a bad number", () => {
    expect(formatClock(-4)).toBe("00:00");
    expect(formatClock(Number.NaN)).toBe("00:00");
    expect(formatClock(59.9)).toBe("00:59");
  });
});
