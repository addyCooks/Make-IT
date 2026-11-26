# Performance (Phase 6)

This page has the real numbers for how fast the board pans and zooms with many shapes, measured **before**
and **after** the Phase 6 work. Nothing here is estimated or rounded in our favour: every number comes from the
two raw files `docs/benchmarks/before.json` and `docs/benchmarks/after.json`, which hold every single run.

## The short version

| Scenario                    | Shapes | FPS before | FPS after | JS work per frame (ms), before → after | p95 frame (ms), before → after |
| --------------------------- | ------ | ---------- | --------- | -------------------------------------- | ------------------------------ |
| Pan at 100%                 | 1,000  | 59.3       | 60.0      | 5.9 → 1.8                              | 16.8 → 16.7                    |
| Pan at 100%                 | 5,000  | 39.5       | 60.0      | 17.8 → 1.7                             | 33.4 → 16.7                    |
| Zoom in and out             | 1,000  | 60.0       | 60.0      | 3.9 → 1.6                              | 16.7 → 16.7                    |
| Zoom in and out             | 5,000  | 38.3       | 60.0      | 17.4 → 1.7                             | 33.4 → 16.8                    |
| Pan with everything in view | 1,000  | 50.0       | 50.8      | 5.8 → 6.3                              | 33.4 → 33.4                    |
| Pan with everything in view | 5,000  | 15.0       | 20.9      | 24.9 → 17.6                            | 109.2 → 66.7                   |

In words:

- **With 5,000 shapes, panning and zooming at normal zoom went from about 39 FPS to a steady 60 FPS** (60 is the
  most the test browser ever shows, see "How to read these numbers"). The page's own JavaScript work for each
  frame fell from about 17–18 ms to about 1.7 ms, roughly 10 times less.
- With 1,000 shapes it already ran at about 60 FPS before; the work per frame still fell from 5.9 to 1.8 ms
  (panning) and from 3.9 to 1.6 ms (zooming).
- **Not solved:** when you zoom out until _every_ shape is on screen, nothing can be skipped, so there is no
  gain with 1,000 shapes (50.0 → 50.8 FPS is inside the run-to-run noise) and only a modest one with 5,000
  (15.0 → 20.9 FPS, because the 10% zoom limit still pushes some shapes off screen). That case is still slow;
  see "What is left".

## What was changed

1. **Viewport culling** (`src/lib/render/culling.ts`, used by the element renderer). Only shapes whose drawing
   can touch the visible part of the scene are drawn. Each shape counts with its line width, the wobble of the
   hand-drawn look and its arrowheads, so a shape that is only partly on screen is never cut off. Shapes that
   are off screen do not get a drawing built, and keep the one they already have, so panning back is free.
2. **A spatial index** (`src/lib/spatial/grid.ts`): a uniform grid that remembers which shapes touch which
   square of the scene. Asking "what is in this box?" or "what is near this point?" now looks at a few cells
   instead of every shape. It updates itself from the scene by object identity, so unchanged shapes cost
   nothing. It is used for finding what is on screen, for hit-testing (clicks and the hover cursor), for the
   selection box and for finding the shape an arrow end sticks to. Boards with fewer than 128 shapes skip it.
3. **Throttling** (`src/lib/perf/frameThrottle.ts`). While dragging, resizing, rotating, box-selecting or just
   hovering, the first mouse move of a frame is applied at once and the rest of that frame's moves are replaced
   by the latest one. Letting go applies the last position first, so a drag always ends exactly where the
   pointer did. Redrawing was already limited to once per frame (`createRenderScheduler`).
4. **Less data published.** The canvas used to write a description of every shape into a data attribute after
   every change (that is thousands of objects per frame while dragging). Above 500 shapes it now publishes only
   a count and the selected shapes.
5. **Dev-only tools.** A small panel (development builds only, `?devtools=off` hides it) shows the frame rate
   and how many shapes are drawn out of how many there are, and has buttons that add 1,000 or 5,000 random
   shapes (one undo step each) or remove them again. It is not part of the production build (checked by
   searching the built files).

How we know it still draws the same picture: a seeded board of 600 shapes was drawn before and after the
culling change at the centre, panned, far panned, zoomed in, zoomed out and in the dark theme, and the pictures
were compared pixel by pixel: **0 of 921,600 pixels differed** in each of the 6 views. The grid is also tested
against plain "look at every shape" code for hundreds of random points and boxes on a 2,500-shape board, and
the answers are identical.

## How it was measured

- **Tool:** `npm run bench` (`bench/pan.bench.ts`, Playwright). It builds the production app (`next build`),
  starts it, and opens a board in headless Chromium.
- **The shapes:** `generateStressShapes` makes seeded random shapes (seed 20260126, so the board is the same
  every time): rectangles 34%, ellipses 18%, diamonds 8%, arrows 14%, texts 12%, pen strokes 14%, about 30%
  of the closed shapes filled with the hand-drawn hatching. The density is the same at any count (each shape
  gets about 130 x 130 scene units). The shapes are loaded through the real "Open file" path.
- **Scenarios:**
  - _Pan at 100%_: zoom is reset to 100%, then the view moves in a wave (one scroll event per frame, swinging
    up to 600 x 300 pixels).
  - _Pan with everything in view_: the zoom is left as the app sets it when it opens a file, which fits the
    whole board on screen (it never zooms out past 10%), then a smaller pan wave (up to 120 x 60 pixels).
  - _Zoom in and out_: from 100%, Ctrl + scroll (one event per frame) swings the zoom between half and double
    size and back.
- **Settings:** 1280 x 720 window, device pixel ratio 1; each scenario is run **5 times** for **6 seconds**
  after 1 second of warm-up; the board is autosaved and the harness waits for "saved" before it measures.
  The tables show the **median** of the 5 runs and, for FPS, the range (lowest to highest run).
- **What is measured:** FPS (frames the browser showed per second), the length of the slowest 5% of frames
  (p95), and **JS work per frame**: how long the page's own `requestAnimationFrame` callbacks (drawing, culling,
  input handling) ran in each frame, added up per frame. That last number keeps showing differences when FPS
  is stuck at its 60 limit.
- **Machine:** Windows 11 (10.0.26300), Intel Core i5-1135G7 @ 2.40 GHz (4 cores, 8 threads), 8 GB RAM, Node
  v22.22.3, Chromium 159.0.8154.6 (headless, from Playwright), production build.
- **Which code:** before = commit `bb082a6` (the benchmark itself and nothing else added), after = commit
  `e1704fd`. Both runs were made on a clean working tree (`"dirty": false` in the JSON files). The benchmark
  file changed once between the two runs: it now waits for the shape count in the new `data-element-count`
  attribute instead of reading the old list of every shape. That only changes how the harness waits for the
  board to finish loading, not what is measured.

### Full tables (median of 5 runs; FPS range in brackets)

**Before (`bb082a6`)**

| Scenario                    | Shapes | FPS, median (range of runs) | p95 frame (ms) | p99 frame (ms) | Frames over 33 ms | Work per frame, mean (ms) | JS heap (MB) |
| --------------------------- | ------ | --------------------------- | -------------- | -------------- | ----------------- | ------------------------- | ------------ |
| Pan at 100%                 | 1,000  | 59.3 (56.7–60.0)            | 16.8           | 24.2           | 1.0               | 5.9                       | 13.6         |
| Pan with everything in view | 1,000  | 50.0 (47.0–52.2)            | 33.4           | 33.4           | 19.0              | 5.8                       | 13.6         |
| Zoom in and out             | 1,000  | 60.0 (59.7–60.0)            | 16.7           | 16.8           | 0.0               | 3.9                       | 12.8         |
| Pan at 100%                 | 5,000  | 39.5 (29.9–41.2)            | 33.4           | 50.0           | 48.0              | 17.8                      | 40.1         |
| Pan with everything in view | 5,000  | 15.0 (9.7–16.5)             | 109.2          | 133.6          | 89.0              | 24.9                      | 33.5         |
| Zoom in and out             | 5,000  | 38.3 (37.3–39.4)            | 33.4           | 50.0           | 52.0              | 17.4                      | 35.6         |

**After (`e1704fd`)**

| Scenario                    | Shapes | FPS, median (range of runs) | p95 frame (ms) | p99 frame (ms) | Frames over 33 ms | Work per frame, mean (ms) | JS heap (MB) |
| --------------------------- | ------ | --------------------------- | -------------- | -------------- | ----------------- | ------------------------- | ------------ |
| Pan at 100%                 | 1,000  | 60.0 (59.0–60.0)            | 16.7           | 16.8           | 0.0               | 1.8                       | 16.3         |
| Pan with everything in view | 1,000  | 50.8 (43.5–52.3)            | 33.4           | 33.4           | 21.0              | 6.3                       | 13.6         |
| Zoom in and out             | 1,000  | 60.0 (59.7–60.0)            | 16.7           | 16.8           | 0.0               | 1.6                       | 12.8         |
| Pan at 100%                 | 5,000  | 60.0 (59.8–60.0)            | 16.7           | 16.8           | 0.0               | 1.7                       | 51.0         |
| Pan with everything in view | 5,000  | 20.9 (19.0–21.1)            | 66.7           | 66.7           | 108.0             | 17.6                      | 37.8         |
| Zoom in and out             | 5,000  | 60.0 (59.8–60.0)            | 16.8           | 16.8           | 0.0               | 1.7                       | 57.5         |

The same two tables are printed by `npm run bench` (`resultsTable`), and the before/after table by
`comparisonTable` in `src/lib/perf/benchReport.ts`.

## How to read these numbers (read this before quoting them)

- **60 FPS is a ceiling, not a result.** The browser never shows more than 60 frames a second here, so "60.0
  after" only means "at least 60". The "faster by" factor in the FPS columns is therefore a **lower bound**
  whenever the after value is 60. The _work per frame_ column is not capped, and is the better way to see
  how much faster the drawing itself got (5,000 shapes: 17.8 → 1.7 ms, about 10 times less).
- **Software rendering.** Headless Chromium on this laptop draws with a software renderer (SwiftShader), not
  the graphics card. Absolute FPS in a normal Chrome with a GPU will be different (usually better). The
  _before versus after_ comparison is fair because both runs used exactly the same browser and settings, but
  do not present the absolute numbers as "what users will see".
- **Work per frame leaves out some browser work.** It counts the page's own JavaScript only. Painting the
  canvas to the screen happens outside it, which is why "Pan with everything in view" with 1,000 shapes has
  small work numbers (about 6 ms) and still only 50 FPS: the cost there is the browser rasterising a thousand
  hand-drawn shapes in software, not our code.
- **Run-to-run noise.** The ranges show how much the 5 runs differed. Differences smaller than the range (for
  example 50.0 → 50.8 with ranges 47.0–52.2 and 43.5–52.3) are not real improvements or regressions.
- **Memory went up a little.** JS heap after the runs: 13.6 → 16.3 MB (1,000 shapes, pan) and 40.1 → 51.0 MB
  (5,000 shapes, pan). The grid keeps a record for every shape, and shapes that came into view keep their
  drawing. One reading is taken after each run and depends on when the browser last cleaned up, so treat
  it as a rough size, not as a precise cost.
- **One machine, one browser.** Nothing here was measured on a phone, on a laptop with a GPU, or in
  Firefox or Safari.

## What was not measured

- Dragging a shape on a big board (the throttling and the smaller published data are meant for this) has
  tests for being correct but no before/after frame-rate number.
- How long the very first click on a big board takes while the grid is built (one time), and how long
  hover hit-testing takes per mouse move, were not timed. A first attempt at a small timing script was dropped
  because the test runner added overhead that made its numbers unreliable, and we do not publish numbers we
  do not trust.

## What is left

- **Everything in view** is still slow (5,000 shapes: about 21 FPS; 1,000 shapes: about 50 FPS in this
  browser). Culling cannot help when every shape is visible. Ideas for a later pass, each to be measured the
  same way: cache each shape's drawing as a `Path2D` so the browser replays it instead of rebuilding it every
  frame; draw a cheaper version of the shapes (no hatching) while panning a zoomed-out board; or keep a bitmap
  of the board and only redraw it when the zoom stops.
- Autosave still writes the whole board each time (the benchmark waits for "saved" before measuring so it does
  not interfere, but a big board does cost time to save).

## How to run it again

```
npm run bench                          # 1,000 and 5,000 shapes, all 3 scenarios, 5 runs each (about 5 minutes)
BENCH_LABEL=mytry npm run bench        # writes docs/benchmarks/mytry.json
BENCH_COUNTS=1000 BENCH_RUNS=3 npm run bench
```

Close other programs first and do not touch the repository while it runs (the result records the commit and
whether the working tree was clean). Settings: `BENCH_COUNTS`, `BENCH_RUNS`, `BENCH_SECONDS`, `BENCH_WARMUP`,
`BENCH_SCENARIOS`, `BENCH_HEADED=1` (shows the browser).
