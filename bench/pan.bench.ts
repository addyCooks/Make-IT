import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type Browser, type Page } from "@playwright/test";
import { generateStressShapes, stressArea } from "../src/lib/dev/stress";
import { serializeScene } from "../src/lib/export/file";
import {
  resultsTable,
  type BenchFile,
  type RunResult,
  type ScenarioName,
  type ScenarioResult,
} from "../src/lib/perf/benchReport";
import { percentile, summarizeFrames } from "../src/lib/perf/stats";

/**
 * How fast the board stays while it is panned and zoomed with lots of shapes on it.
 *
 * What it does, for every scenario and number of shapes, several times over:
 *  1. opens a fresh browser (clean storage) on the production build,
 *  2. imports a file of random shapes (always the same ones: the generator is seeded) through the real
 *     "Open file" path,
 *  3. waits until the board has finished saving, so a save does not land in the middle of the test,
 *  4. sends one wheel event per frame (panning in a smooth wave, or zooming in and out) and writes
 *     down the time of every frame (requestAnimationFrame), then works out frames per second.
 *
 * Settings come from the environment: BENCH_LABEL (the name of the output file), BENCH_COUNTS
 * ("1000,5000"), BENCH_RUNS, BENCH_SECONDS (measured time per run), BENCH_WARMUP (seconds not counted),
 * BENCH_SCENARIOS ("pan,pan-zoomed-out,zoom"). Results are written to docs/benchmarks/<label>.json.
 */

const label = process.env.BENCH_LABEL ?? "run";
const counts = (process.env.BENCH_COUNTS ?? "1000,5000").split(",").map(Number);
const runs = Number(process.env.BENCH_RUNS ?? 5);
const seconds = Number(process.env.BENCH_SECONDS ?? 6);
const warmupSeconds = Number(process.env.BENCH_WARMUP ?? 1);
const scenarios = (process.env.BENCH_SCENARIOS ?? "pan,pan-zoomed-out,zoom").split(
  ",",
) as ScenarioName[];
const SEED = 20260126;

/** The page-side record of how long animation-frame callbacks ran (see `timeFrameCallbacks`). */
interface RafWork {
  recording: boolean;
  byFrame: Map<number, number>;
}

/**
 * Runs in the page before anything else. It wraps requestAnimationFrame so that the time spent inside
 * every callback is written down, added up per frame. The board draws inside such a callback, so this
 * is how long its own code worked in each frame. It needs no change to the app, so the same
 * measurement works on the old and the new code.
 */
function timeFrameCallbacks(): void {
  const work: RafWork = { recording: false, byFrame: new Map() };
  (window as unknown as { __rafWork: RafWork }).__rafWork = work;
  const native = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) =>
    native((time) => {
      const started = performance.now();
      try {
        callback(time);
      } finally {
        if (work.recording) {
          work.byFrame.set(time, (work.byFrame.get(time) ?? 0) + performance.now() - started);
        }
      }
    });
}

interface DriverArgs {
  kind: ScenarioName;
  seconds: number;
  warmup: number;
}

/**
 * Runs inside the page. Every animation frame it sends one wheel event to the canvas. The movement is
 * worked out from the time (not from how many frames there were), so a slow board gets the same
 * movement as a fast one in the same time. Returns the time of every frame after the warm-up.
 */
async function driveInput(args: DriverArgs): Promise<number[]> {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="board-canvas"]')!;
  const rect = canvas.getBoundingClientRect();
  const clientX = rect.left + rect.width / 2;
  const clientY = rect.top + rect.height / 2;
  const everythingInView = args.kind === "pan-zoomed-out";
  const reach = everythingInView ? { x: 120, y: 60 } : { x: 600, y: 300 }; // how far the pan swings, in pixels

  const panX = (t: number) => reach.x * Math.sin(0.9 * t);
  const panY = (t: number) => reach.y * Math.sin(0.6 * t + 1);
  const zoomLog = (t: number) => 0.7 * Math.sin(1.2 * t); // zoom swings between half and double

  const times: number[] = [];
  const start = performance.now();
  let before = { x: panX(0), y: panY(0), z: zoomLog(0) };

  await new Promise<void>((resolve) => {
    const step = (now: number) => {
      const t = (now - start) / 1000;
      const common = { bubbles: true, cancelable: true, clientX, clientY, deltaMode: 0 };
      if (args.kind === "zoom") {
        const z = zoomLog(t);
        // the app turns a wheel delta into a zoom of exp(-delta * 0.002)
        canvas.dispatchEvent(
          new WheelEvent("wheel", { ...common, ctrlKey: true, deltaY: (before.z - z) / 0.002 }),
        );
        before = { ...before, z };
      } else {
        const x = panX(t);
        const y = panY(t);
        // the app moves the content opposite to the wheel delta
        canvas.dispatchEvent(
          new WheelEvent("wheel", { ...common, deltaX: before.x - x, deltaY: before.y - y }),
        );
        before = { ...before, x, y };
      }
      if (t >= args.warmup) {
        times.push(now);
        (window as unknown as { __rafWork: RafWork }).__rafWork.recording = true;
      }
      if (t >= args.warmup + args.seconds) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  return times;
}

async function waitUntilSaved(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      document.querySelector('[data-testid="save-status"]')?.getAttribute("data-status") ===
      "saved",
    null,
    { timeout: 120_000 },
  );
}

async function oneRun(
  browser: Browser,
  scenario: ScenarioName,
  shapes: number,
  file: Buffer,
): Promise<RunResult> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  try {
    await context.addInitScript(timeFrameCallbacks);
    const page = await context.newPage();
    await page.goto("/board");
    await page.getByTestId("board-canvas").waitFor();
    await page.waitForFunction(() => document.fonts.check('20px "Kalam"'), null, {
      timeout: 30_000,
    });

    await page.getByTestId("import-input").setInputFiles({
      name: `stress-${shapes}.rea`,
      mimeType: "application/json",
      buffer: file,
    });
    await page.waitForFunction(
      (expected) => {
        const canvas = document.querySelector('[data-testid="board-canvas"]');
        // newer builds publish a count; older ones only the list of every element
        const count = canvas?.getAttribute("data-element-count");
        if (count !== null && count !== undefined) return Number(count) === expected;
        const raw = canvas?.getAttribute("data-elements");
        return raw !== null && raw !== undefined && JSON.parse(raw).length === expected;
      },
      shapes,
      { timeout: 120_000 },
    );
    if (scenario !== "pan-zoomed-out") await page.getByTestId("zoom-indicator").click(); // back to 100%
    await waitUntilSaved(page);
    await page.waitForTimeout(500);

    const times = await page.evaluate(driveInput, {
      kind: scenario,
      seconds,
      warmup: warmupSeconds,
    });
    const summary = summarizeFrames(times);
    const frameWork = await page.evaluate(() => {
      const work = (window as unknown as { __rafWork: RafWork }).__rafWork;
      work.recording = false;
      return Array.from(work.byFrame.values());
    });
    const workMeanMs = frameWork.reduce((sum, ms) => sum + ms, 0) / Math.max(1, frameWork.length);
    const workP95Ms = percentile(frameWork, 95);
    const heapBytes = await page.evaluate(
      () =>
        (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? null,
    );
    const heapMB = heapBytes === null ? null : Math.round((heapBytes / 1024 / 1024) * 10) / 10;

    if (!summary) {
      // fewer than two frames in the whole run: the page was stuck
      return {
        fps: 0,
        p95FrameMs: seconds * 1000,
        p99FrameMs: seconds * 1000,
        maxFrameMs: seconds * 1000,
        slowFrames: times.length,
        frames: times.length,
        workMeanMs,
        workP95Ms,
        heapMB,
      };
    }
    return {
      fps: summary.fps,
      p95FrameMs: summary.frameMs.p95,
      p99FrameMs: summary.frameMs.p99,
      maxFrameMs: summary.frameMs.max,
      slowFrames: summary.slowFrames,
      frames: summary.frames,
      workMeanMs,
      workP95Ms,
      heapMB,
    };
  } finally {
    await context.close();
  }
}

function git(command: string): string {
  try {
    return execSync(`git ${command}`, { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

test("pan and zoom frame rate with many shapes", async ({ browser }) => {
  const results: ScenarioResult[] = [];

  // one page just to ask the browser what it is running on
  const probe = await browser.newPage();
  await probe.goto("/board");
  const gpuRenderer = await probe.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  await probe.close();

  for (const shapes of counts) {
    const board = generateStressShapes(shapes, {
      seed: SEED,
      area: stressArea(shapes, { x: 0, y: 0 }),
      idPrefix: "bench-",
    });
    const file = Buffer.from(serializeScene(board, { now: new Date(0) }));

    for (const scenario of scenarios) {
      const result: ScenarioResult = { scenario, shapes, runs: [] };
      for (let i = 1; i <= runs; i++) {
        const run = await oneRun(browser, scenario, shapes, file);
        result.runs.push(run);
        console.log(
          `${scenario} / ${shapes} shapes / run ${i} of ${runs}: ${run.fps.toFixed(1)} fps, ` +
            `p95 frame ${run.p95FrameMs.toFixed(1)} ms, ${run.slowFrames} slow frames`,
        );
      }
      results.push(result);
    }
  }

  const cpus = os.cpus();
  const output: BenchFile = {
    label,
    commit: git("rev-parse --short HEAD"),
    dirty: git("status --porcelain").length > 0,
    date: new Date().toISOString(),
    environment: {
      os: `${os.type()} ${os.release()} (${os.arch()})`,
      cpu: `${cpus[0]?.model.trim() ?? "unknown"} x ${cpus.length}`,
      memoryGB: Math.round(os.totalmem() / 1024 ** 3),
      node: process.version,
      browser: `Chromium ${browser.version()} (${process.env.BENCH_HEADED === "1" ? "visible window" : "headless"}, Playwright)`,
      webglRenderer: gpuRenderer,
      build: "production (next build, next start)",
    },
    settings: {
      viewport: "1280x720, device pixel ratio 1",
      runsPerScenario: runs,
      measuredSeconds: seconds,
      warmupSeconds,
      seed: SEED,
      shapeMix: "rectangles 34%, ellipses 18%, diamonds 8%, arrows 14%, texts 12%, pen strokes 14%",
    },
    results,
  };

  const folder = path.join(process.cwd(), "docs", "benchmarks");
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, `${label}.json`), JSON.stringify(output, null, 2) + "\n");
  console.log("\n" + resultsTable(output) + "\n");
});
