import { summarizeRuns, type RunSummary } from "./stats";

/** What one run of one scenario measured (one run is one fresh page and one stretch of input). */
export interface RunResult {
  /** Frames per second the browser managed while the input was going on. */
  fps: number;
  /** How long the 95th-percentile and 99th-percentile slowest frames took, and the very slowest, in milliseconds. */
  p95FrameMs: number;
  p99FrameMs: number;
  maxFrameMs: number;
  /** How many frames took longer than 33 ms. */
  slowFrames: number;
  frames: number;
  /**
   * How long the page's own code ran in each frame (time spent inside animation-frame callbacks, which
   * is where the board draws), on average and for the 95th-percentile frame, in milliseconds. Unlike
   * FPS it has no 60 limit, so it still shows a difference between two versions that both reach 60.
   * It does not count the browser's work after the callbacks (putting the picture on screen).
   */
  workMeanMs: number;
  workP95Ms: number;
  /** The page's JavaScript memory after the run, when the browser reports it (Chromium does). */
  heapMB: number | null;
}

export type ScenarioName = "pan" | "pan-zoomed-out" | "zoom";

export interface ScenarioResult {
  scenario: ScenarioName;
  shapes: number;
  runs: RunResult[];
}

/** Everything one benchmark run writes to a file: the results and enough to know how they were made. */
export interface BenchFile {
  label: string;
  /** The git commit the code was at, and whether there were uncommitted changes. */
  commit: string;
  dirty: boolean;
  date: string;
  environment: Record<string, string | number>;
  settings: Record<string, string | number>;
  results: ScenarioResult[];
}

const SCENARIO_NAMES: Record<ScenarioName, string> = {
  pan: "Pan at 100%",
  "pan-zoomed-out": "Pan with everything in view",
  zoom: "Zoom in and out",
};

export interface ScenarioSummary {
  scenario: ScenarioName;
  shapes: number;
  fps: RunSummary;
  p95FrameMs: RunSummary;
  p99FrameMs: RunSummary;
  maxFrameMs: RunSummary;
  slowFrames: RunSummary;
  workMeanMs: RunSummary;
  workP95Ms: RunSummary;
  heapMB: RunSummary | null;
}

/** The middle result and the range over the runs, for each measurement. */
export function aggregateScenario(result: ScenarioResult): ScenarioSummary {
  const of = (pick: (run: RunResult) => number) => summarizeRuns(result.runs.map(pick));
  const heap = result.runs
    .map((run) => run.heapMB)
    .filter((value): value is number => value !== null);
  return {
    scenario: result.scenario,
    shapes: result.shapes,
    fps: of((run) => run.fps),
    p95FrameMs: of((run) => run.p95FrameMs),
    p99FrameMs: of((run) => run.p99FrameMs),
    maxFrameMs: of((run) => run.maxFrameMs),
    slowFrames: of((run) => run.slowFrames),
    workMeanMs: of((run) => run.workMeanMs),
    workP95Ms: of((run) => run.workP95Ms),
    heapMB: heap.length > 0 ? summarizeRuns(heap) : null,
  };
}

/** One decimal place; "n/a" for a number that is not a real measurement (no frames at all, for example). */
const one = (value: number) => (Number.isFinite(value) ? value.toFixed(1) : "n/a");
const range = (summary: RunSummary) =>
  `${one(summary.median)} (${one(summary.min)}–${one(summary.max)})`;
const shapesText = (shapes: number) => shapes.toLocaleString("en-US");

/** A markdown table of what was measured: the middle FPS with the range of the runs, and frame times. */
export function resultsTable(file: BenchFile): string {
  const rows = file.results
    .map(aggregateScenario)
    .map((s) =>
      [
        SCENARIO_NAMES[s.scenario],
        shapesText(s.shapes),
        range(s.fps),
        one(s.p95FrameMs.median),
        one(s.p99FrameMs.median),
        one(s.slowFrames.median),
        one(s.workMeanMs.median),
        s.heapMB ? one(s.heapMB.median) : "n/a",
      ].join(" | "),
    );
  return [
    "| Scenario | Shapes | FPS, median (range of runs) | p95 frame (ms) | p99 frame (ms) | Frames over 33 ms | Work per frame, mean (ms) | JS heap (MB) |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row} |`),
  ].join("\n");
}

/** Before and after side by side, for the scenarios that were measured both times. */
export function comparisonTable(before: BenchFile, after: BenchFile): string {
  const key = (r: ScenarioResult) => `${r.scenario}:${r.shapes}`;
  const afterByKey = new Map(after.results.map((r) => [key(r), r]));

  const rows: string[] = [];
  for (const result of before.results) {
    const other = afterByKey.get(key(result));
    if (!other) continue;
    const a = aggregateScenario(result);
    const b = aggregateScenario(other);
    const ratio = a.fps.median > 0 ? `${one(b.fps.median / a.fps.median)}×` : "n/a";
    rows.push(
      [
        SCENARIO_NAMES[a.scenario],
        shapesText(a.shapes),
        one(a.fps.median),
        one(b.fps.median),
        ratio,
        `${one(a.p95FrameMs.median)} → ${one(b.p95FrameMs.median)}`,
        `${one(a.workMeanMs.median)} → ${one(b.workMeanMs.median)}`,
      ].join(" | "),
    );
  }
  return [
    "| Scenario | Shapes | FPS before | FPS after | Faster by | p95 frame (ms) before → after | Work per frame, mean (ms) before → after |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row} |`),
  ].join("\n");
}
