/** A frame that took longer than this (in milliseconds) is felt as a stutter: it is slower than 30 frames a second. */
export const SLOW_FRAME_MS = 1000 / 30;

/**
 * The value that `p` percent of the numbers are at or below, in between two numbers when it falls
 * between them (0 = the smallest, 50 = the middle, 100 = the largest). NaN for no numbers.
 */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = (Math.min(100, Math.max(0, p)) / 100) * (sorted.length - 1);
  const below = Math.floor(rank);
  const above = Math.ceil(rank);
  if (below === above) return sorted[below]; // exactly on a number (also keeps Infinity from turning into NaN)
  return sorted[below] + (sorted[above] - sorted[below]) * (rank - below);
}

export const median = (values: readonly number[]): number => percentile(values, 50);

export interface FrameSummary {
  /** How many frames were seen. */
  frames: number;
  /** From the first frame to the last, in milliseconds. */
  durationMs: number;
  /** Frames per second over that time. */
  fps: number;
  /** How long frames took (the time from one frame to the next), in milliseconds. */
  frameMs: { p50: number; p95: number; p99: number; max: number };
  /** How many frames took longer than SLOW_FRAME_MS. */
  slowFrames: number;
}

/**
 * Summarises a run from the times (in milliseconds) at which frames happened, such as the timestamps
 * of requestAnimationFrame callbacks. Null with fewer than two frames: nothing can be measured then.
 */
export function summarizeFrames(times: readonly number[]): FrameSummary | null {
  if (times.length < 2) return null;
  const intervals = times.slice(1).map((time, i) => time - times[i]);
  const durationMs = times[times.length - 1] - times[0];
  return {
    frames: times.length,
    durationMs,
    fps: (times.length - 1) / (durationMs / 1000),
    frameMs: {
      p50: percentile(intervals, 50),
      p95: percentile(intervals, 95),
      p99: percentile(intervals, 99),
      max: Math.max(...intervals),
    },
    slowFrames: intervals.filter((interval) => interval > SLOW_FRAME_MS).length,
  };
}

export interface RunSummary {
  runs: number;
  median: number;
  min: number;
  max: number;
}

/** The middle result and the range of several runs, so that one lucky or unlucky run does not decide. */
export function summarizeRuns(values: readonly number[]): RunSummary {
  return {
    runs: values.length,
    median: median(values),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

export interface FpsMeter {
  /** Call once per frame with the time (milliseconds, like performance.now()). */
  tick: (now: number) => void;
  /** Frames per second over the last window; 0 until two frames were seen, and when frames have stopped. */
  fps: (now?: number) => number;
}

/** Counts frames per second over a sliding window (one second by default), for the on-screen counter. */
export function createFpsMeter(windowMs = 1000): FpsMeter {
  let times: number[] = [];

  return {
    tick(now) {
      times.push(now);
      const keep = now - windowMs;
      if (times.length > 2 && times[0] < keep) times = times.filter((time) => time >= keep);
    },
    fps(now) {
      const last = times[times.length - 1];
      if (last === undefined) return 0;
      const from = (now ?? last) - windowMs;
      const recent = times.filter((time) => time >= from);
      if (recent.length < 2) return 0;
      return ((recent.length - 1) / (recent[recent.length - 1] - recent[0])) * 1000;
    },
  };
}
