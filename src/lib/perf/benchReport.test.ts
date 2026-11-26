import { describe, expect, it } from "vitest";
import {
  aggregateScenario,
  comparisonTable,
  resultsTable,
  type BenchFile,
  type RunResult,
} from "./benchReport";

// NOTE: every number in this file is made up for the tests. Real results come from running the benchmark.
const run = (fps: number, extra: Partial<RunResult> = {}): RunResult => ({
  fps,
  p95FrameMs: 1000 / fps,
  p99FrameMs: 1200 / fps,
  maxFrameMs: 2000 / fps,
  slowFrames: 0,
  frames: Math.round(fps * 5),
  workMeanMs: 100 / fps, // e.g. 10 fps -> 10 ms of work in each frame
  workP95Ms: 150 / fps,
  heapMB: 50,
  ...extra,
});

const file = (label: string, fpsByScenario: Record<string, number[]>): BenchFile => ({
  label,
  commit: "abc1234",
  dirty: false,
  date: "2026-01-01T00:00:00.000Z",
  environment: { cpu: "Test CPU" },
  settings: { seconds: 5, warmupSeconds: 1, runs: 3, viewport: "1280x720" },
  results: Object.entries(fpsByScenario).map(([key, fps]) => {
    const [scenario, shapes] = key.split(":");
    return {
      scenario: scenario as BenchFile["results"][number]["scenario"],
      shapes: Number(shapes),
      runs: fps.map((f) => run(f)),
    };
  }),
});

describe("aggregateScenario", () => {
  it("takes the middle result and the range of each measurement over the runs", () => {
    const summary = aggregateScenario({
      scenario: "pan",
      shapes: 1000,
      runs: [run(30), run(10), run(20)],
    });
    expect(summary.fps).toEqual({ runs: 3, median: 20, min: 10, max: 30 });
    expect(summary.p95FrameMs.median).toBeCloseTo(50);
    expect(summary.shapes).toBe(1000);
  });

  it("also summarises how much time each frame's work took", () => {
    const summary = aggregateScenario({
      scenario: "pan",
      shapes: 1000,
      runs: [run(50, { workMeanMs: 2 }), run(50, { workMeanMs: 4 }), run(50, { workMeanMs: 3 })],
    });
    expect(summary.workMeanMs).toEqual({ runs: 3, median: 3, min: 2, max: 4 });
    expect(summary.workP95Ms.runs).toBe(3);
  });

  it("leaves out the memory figure when the browser did not report it", () => {
    const summary = aggregateScenario({
      scenario: "pan",
      shapes: 1000,
      runs: [run(30, { heapMB: null }), run(30, { heapMB: null })],
    });
    expect(summary.heapMB).toBeNull();
  });
});

describe("resultsTable", () => {
  const table = resultsTable(file("before", { "pan:1000": [20, 22, 21], "pan:5000": [4, 5, 4] }));

  it("is a markdown table with one row per scenario and number of shapes", () => {
    const lines = table.trim().split("\n");
    expect(lines[0]).toMatch(/^\| Scenario \| Shapes \| FPS/);
    expect(lines[1]).toMatch(/^\|[-| ]+\|$/);
    expect(lines).toHaveLength(4);
  });

  it("shows the median FPS with the range of the runs", () => {
    expect(table).toContain("21.0 (20.0–22.0)");
    expect(table).toContain("4.0 (4.0–5.0)");
  });

  it("shows how much main-thread work each frame took, which keeps showing differences once FPS hits its 60 limit", () => {
    const withWork = resultsTable(file("x", { "pan:1000": [60] }));
    expect(withWork).toContain("Work per frame");
    expect(withWork).toContain("1.7"); // made-up fixture: 100 / 60 ms
  });

  it("names the scenarios in words", () => {
    expect(table).toContain("Pan at 100%");
    const more = resultsTable(file("x", { "pan-zoomed-out:1000": [30], "zoom:1000": [30] }));
    expect(more).toContain("Pan with everything in view");
    expect(more).toContain("Zoom in and out");
  });
});

describe("comparisonTable", () => {
  const before = file("before", { "pan:1000": [10, 10, 10], "pan:5000": [2, 2, 2] });
  const after = file("after", { "pan:1000": [60, 60, 60], "pan:5000": [55, 50, 58] });
  const table = comparisonTable(before, after);

  it("puts the before and after side by side with how many times faster it got", () => {
    expect(table).toMatch(/\| Pan at 100% \| 1,000 \| 10\.0 \| 60\.0 \| 6\.0× \|/);
    expect(table).toMatch(/\| Pan at 100% \| 5,000 \| 2\.0 \| 55\.0 \| 27\.5× \|/);
  });

  it("also compares how long the slowest 5% of frames took", () => {
    expect(table).toContain("p95 frame (ms)");
    // before: 1000 / 10 = 100 ms, after: 1000 / 60 = 16.7 ms
    expect(table).toContain("100.0");
    expect(table).toContain("16.7");
  });

  it("compares the work each frame took, not only the frame rate", () => {
    const capped = comparisonTable(
      file("before", { "pan:1000": [60] }), // made-up: 100 / 60 = 1.7 ms of work per frame
      file("after", { "pan:1000": [60] }),
    );
    expect(capped).toContain("Work per frame");
    expect(capped).toContain("1.7 → 1.7");
  });

  it("only compares what was measured both times, and says so about the rest", () => {
    const partial = comparisonTable(
      file("before", { "pan:1000": [10] }),
      file("after", { "pan:1000": [20], "zoom:1000": [30] }),
    );
    expect(partial).toContain("Pan at 100%");
    expect(partial).not.toContain("Zoom in and out");
  });

  it("does not divide by zero when the before result was no frames at all", () => {
    const table2 = comparisonTable(
      file("before", { "pan:1000": [0] }),
      file("after", { "pan:1000": [30] }),
    );
    expect(table2).not.toContain("Infinity");
    expect(table2).not.toContain("NaN");
  });
});
