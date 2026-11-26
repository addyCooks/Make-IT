import { describe, expect, it } from "vitest";
import { boxCenter } from "./box";
import { fitViewport } from "./fit";
import { sceneToScreen } from "./viewport";
import { MAX_ZOOM, MIN_ZOOM } from "./zoom";

const screen = { width: 1000, height: 600 };

/** Checks where a scene point lands on screen, allowing for tiny rounding differences. */
const expectOnScreen = (
  view: Parameters<typeof sceneToScreen>[0],
  point: { x: number; y: number },
  x: number,
  y: number,
) => {
  const shown = sceneToScreen(view, point);
  expect(shown.x).toBeCloseTo(x, 6);
  expect(shown.y).toBeCloseTo(y, 6);
};

describe("fitViewport", () => {
  it("centres a small box on the screen without zooming in past 100%", () => {
    const box = { x: 100, y: 100, width: 400, height: 200 }; // centre (300, 200)
    const view = fitViewport(box, screen);
    expect(view.zoom).toBe(1);
    // the centre of the box is the centre of the screen
    expectOnScreen(view, boxCenter(box), 500, 300);
  });

  it("zooms out so a big box fits, with room round it", () => {
    const box = { x: -2000, y: -1000, width: 4000, height: 2000 };
    const view = fitViewport(box, screen, { padding: 50 });
    // the width needs (1000 - 100) / 4000 = 0.225, the height (600 - 100) / 2000 = 0.25: the smaller wins
    expect(view.zoom).toBeCloseTo(0.225);
    const topLeft = sceneToScreen(view, { x: box.x, y: box.y });
    const bottomRight = sceneToScreen(view, { x: box.x + box.width, y: box.y + box.height });
    expect(topLeft.x).toBeGreaterThanOrEqual(50 - 1e-9);
    expect(bottomRight.x).toBeLessThanOrEqual(950 + 1e-9);
    expect(topLeft.y).toBeGreaterThanOrEqual(50 - 1e-9);
    expect(bottomRight.y).toBeLessThanOrEqual(550 + 1e-9);
    expectOnScreen(view, boxCenter(box), 500, 300);
  });

  it("keeps a thin or tall box inside on the side that needs it", () => {
    const view = fitViewport({ x: 0, y: 0, width: 100, height: 3000 }, screen, { padding: 0 });
    expect(view.zoom).toBeCloseTo(600 / 3000);
  });

  it("shows a box with no size (one point) at the largest zoom allowed, centred", () => {
    const view = fitViewport({ x: 10, y: 20, width: 0, height: 0 }, screen);
    expect(view.zoom).toBe(1);
    expectOnScreen(view, { x: 10, y: 20 }, 500, 300);
  });

  it("can be allowed to zoom in further", () => {
    const view = fitViewport({ x: 0, y: 0, width: 100, height: 100 }, screen, {
      padding: 0,
      maxZoom: 4,
    });
    expect(view.zoom).toBe(4);
  });

  it("never goes beyond the zoom limits", () => {
    expect(fitViewport({ x: 0, y: 0, width: 1e9, height: 1e9 }, screen).zoom).toBe(MIN_ZOOM);
    expect(
      fitViewport({ x: 0, y: 0, width: 1, height: 1 }, screen, { padding: 0, maxZoom: 1000 }).zoom,
    ).toBe(MAX_ZOOM);
  });

  it("copes with a screen smaller than the padding", () => {
    const view = fitViewport({ x: 0, y: 0, width: 100, height: 100 }, { width: 50, height: 50 });
    expect(view.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
    expect(Number.isFinite(view.x) && Number.isFinite(view.y)).toBe(true);
  });
});
