import { describe, expect, it } from "vitest";
import { createFpsMeter, median, percentile, summarizeFrames, summarizeRuns } from "./stats";

describe("percentile", () => {
  it("is the value that many percent of the numbers are below (in between when it falls between two)", () => {
    const values = [10, 20, 30, 40, 50];
    expect(percentile(values, 0)).toBe(10);
    expect(percentile(values, 50)).toBe(30);
    expect(percentile(values, 100)).toBe(50);
    expect(percentile(values, 25)).toBe(20);
    expect(percentile(values, 90)).toBeCloseTo(46);
  });

  it("does not need the numbers to be in order, and does not change the list", () => {
    const values = [50, 10, 40, 20, 30];
    expect(percentile(values, 50)).toBe(30);
    expect(values).toEqual([50, 10, 40, 20, 30]);
  });

  it("stays Infinity, not NaN, when the number it lands on is Infinity", () => {
    expect(percentile([Infinity], 95)).toBe(Infinity);
    expect(percentile([1, Infinity], 100)).toBe(Infinity);
  });

  it("is NaN for no numbers, and the number itself for one", () => {
    expect(percentile([], 50)).toBeNaN();
    expect(percentile([7], 99)).toBe(7);
  });
});

describe("median", () => {
  it("is the middle number, or the average of the two in the middle", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([9])).toBe(9);
  });
});

describe("summarizeFrames", () => {
  it("works out frames per second from the times the frames happened", () => {
    // 61 frames, 1000 / 60 ms apart: one second long
    const times = Array.from({ length: 61 }, (_, i) => (i * 1000) / 60);
    const summary = summarizeFrames(times)!;
    expect(summary.frames).toBe(61);
    expect(summary.durationMs).toBeCloseTo(1000);
    expect(summary.fps).toBeCloseTo(60, 5);
    expect(summary.frameMs.p50).toBeCloseTo(16.667, 2);
    expect(summary.frameMs.max).toBeCloseTo(16.667, 2);
    expect(summary.slowFrames).toBe(0);
  });

  it("shows slow frames: the worst, the 95th and 99th percentile, and how many took over 33 ms", () => {
    // 98 quick frames of 10 ms, one of 50 ms and one of 200 ms
    const intervals = [...Array(98).fill(10), 50, 200];
    const times = [0];
    for (const interval of intervals) times.push(times.at(-1)! + interval);
    const summary = summarizeFrames(times)!;
    expect(summary.frames).toBe(101);
    expect(summary.frameMs.p50).toBe(10);
    expect(summary.frameMs.max).toBe(200);
    expect(summary.frameMs.p99).toBeGreaterThan(50);
    expect(summary.frameMs.p95).toBe(10);
    expect(summary.slowFrames).toBe(2);
    expect(summary.fps).toBeCloseTo(100 / ((980 + 250) / 1000), 5);
  });

  it("is null when there are fewer than two frames, because there is nothing to measure", () => {
    expect(summarizeFrames([])).toBeNull();
    expect(summarizeFrames([5])).toBeNull();
  });
});

describe("summarizeRuns", () => {
  it("gives the middle result and the range, so one lucky or unlucky run does not decide", () => {
    expect(summarizeRuns([58, 61, 20, 59, 60])).toEqual({
      runs: 5,
      median: 59,
      min: 20,
      max: 61,
    });
  });
});

describe("createFpsMeter", () => {
  it("counts the frames in the last second", () => {
    const meter = createFpsMeter(1000);
    for (let t = 0; t <= 2000; t += 20) meter.tick(t); // 50 frames a second
    expect(meter.fps()).toBeCloseTo(50, 0);
  });

  it("forgets frames older than the window, so it follows changes in speed", () => {
    const meter = createFpsMeter(1000);
    for (let t = 0; t < 2000; t += 10) meter.tick(t); // fast: 100 a second
    for (let t = 2000; t <= 4000; t += 100) meter.tick(t); // then slow: 10 a second
    expect(meter.fps()).toBeCloseTo(10, 0);
  });

  it("says 0 before it has seen two frames", () => {
    const meter = createFpsMeter(1000);
    expect(meter.fps()).toBe(0);
    meter.tick(0);
    expect(meter.fps()).toBe(0);
  });

  it("says 0 once frames stop, instead of repeating the last speed", () => {
    const meter = createFpsMeter(1000);
    for (let t = 0; t <= 1000; t += 16) meter.tick(t);
    expect(meter.fps(1000)).toBeGreaterThan(50);
    expect(meter.fps(5000)).toBe(0); // four seconds with no frame
  });
});
