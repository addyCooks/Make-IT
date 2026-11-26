import { describe, expect, it, vi } from "vitest";
import { renderBoard, type DrawingContext } from "./renderBoard";
import type { Viewport } from "@/lib/geometry/viewport";

/** A canvas context that only records what we ask it to draw. */
function createFakeContext() {
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  };
  return { ctx, drawing: ctx as unknown as DrawingContext };
}

const baseParams = {
  viewport: { x: 0, y: 0, zoom: 1 } as Viewport,
  width: 100,
  height: 60,
  scale: 1,
  gridEnabled: true,
};

/** The (x, y) centre of every dot that was drawn. */
function dotCentres(ctx: ReturnType<typeof createFakeContext>["ctx"]) {
  return ctx.arc.mock.calls.map(([x, y]) => ({ x: x as number, y: y as number }));
}

describe("renderBoard", () => {
  it("sets up the high-DPI transform and clears the old frame", () => {
    const { ctx, drawing } = createFakeContext();
    renderBoard(drawing, { ...baseParams, scale: 2 });
    expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 100, 60);
  });

  it("draws one dot for every grid position on screen", () => {
    const { ctx, drawing } = createFakeContext();
    renderBoard(drawing, baseParams);
    expect(ctx.arc).toHaveBeenCalledTimes(24); // 6 columns x 4 rows, 20px apart
    expect(ctx.fill).toHaveBeenCalledTimes(1); // all dots are filled in one go (fast)
  });

  it("draws no dots when the grid is off", () => {
    const { ctx, drawing } = createFakeContext();
    renderBoard(drawing, { ...baseParams, gridEnabled: false });
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(ctx.fill).not.toHaveBeenCalled();
  });

  it("keeps every dot inside the screen", () => {
    const { ctx, drawing } = createFakeContext();
    renderBoard(drawing, { ...baseParams, viewport: { x: -33.5, y: 12.25, zoom: 1.5 } });
    const dots = dotCentres(ctx);
    expect(dots.length).toBeGreaterThan(0);
    for (const dot of dots) {
      expect(dot.x).toBeGreaterThanOrEqual(0);
      expect(dot.x).toBeLessThanOrEqual(100);
      expect(dot.y).toBeGreaterThanOrEqual(0);
      expect(dot.y).toBeLessThanOrEqual(60);
    }
  });

  it("moves the dots with the content when panning", () => {
    const { ctx, drawing } = createFakeContext();
    renderBoard(drawing, { ...baseParams, viewport: { x: -5, y: 0, zoom: 1 } });
    const xs = dotCentres(ctx).map((dot) => dot.x);
    expect(Math.min(...xs)).toBe(5); // the dot at scene x = 0 is now 5px from the left edge
  });

  it("thins the dots out when zoomed far out so they never clump together", () => {
    const { ctx, drawing } = createFakeContext();
    renderBoard(drawing, {
      ...baseParams,
      viewport: { x: 0, y: 0, zoom: 0.1 },
      width: 400,
      height: 400,
    });
    const firstRow = dotCentres(ctx).filter((dot) => dot.y === 0);
    expect(firstRow.length).toBeGreaterThan(1);
    expect(firstRow[1].x - firstRow[0].x).toBeGreaterThanOrEqual(12);
  });

  it("marks the scene origin with a small cross when it is on screen", () => {
    const { ctx, drawing } = createFakeContext();
    renderBoard(drawing, { ...baseParams, viewport: { x: -50, y: -30, zoom: 1 } });
    expect(ctx.stroke).toHaveBeenCalledTimes(1);
    const points = [...ctx.moveTo.mock.calls, ...ctx.lineTo.mock.calls] as [number, number][];
    // the cross goes through the screen position of the origin, (50, 30)
    expect(points.some(([x, y]) => x === 50 && y !== 30)).toBe(true);
    expect(points.some(([x, y]) => y === 30 && x !== 50)).toBe(true);
  });

  describe("drawing the scene", () => {
    it("calls drawScene once, with the context set up to draw in scene coordinates", () => {
      const { ctx, drawing } = createFakeContext();
      const drawScene = vi.fn();
      renderBoard(drawing, {
        ...baseParams,
        scale: 2,
        viewport: { x: 10, y: 20, zoom: 2 },
        drawScene,
      });
      expect(drawScene).toHaveBeenCalledTimes(1);
      expect(drawScene).toHaveBeenCalledWith(drawing);
      // screen = (scene - origin) * zoom * scale, so the transform is: scale 4, shifted by -origin * 4
      expect(ctx.setTransform).toHaveBeenLastCalledWith(4, 0, 0, 4, -40, -80);
    });

    it("draws the scene on top of the grid and the origin marker", () => {
      const { ctx, drawing } = createFakeContext();
      let fillsBeforeScene = 0;
      let strokesBeforeScene = 0;
      renderBoard(drawing, {
        ...baseParams,
        drawScene: () => {
          fillsBeforeScene = ctx.fill.mock.calls.length;
          strokesBeforeScene = ctx.stroke.mock.calls.length;
        },
      });
      expect(fillsBeforeScene).toBe(1);
      expect(strokesBeforeScene).toBe(1);
    });

    it("draws the scene even when the grid is off", () => {
      const { drawing } = createFakeContext();
      const drawScene = vi.fn();
      renderBoard(drawing, { ...baseParams, gridEnabled: false, drawScene });
      expect(drawScene).toHaveBeenCalledTimes(1);
    });

    it("only sets the screen transform when there is no scene to draw", () => {
      const { ctx, drawing } = createFakeContext();
      renderBoard(drawing, baseParams);
      expect(ctx.setTransform).toHaveBeenCalledTimes(1);
    });
  });

  describe("drawing the overlay (selection frame and handles)", () => {
    it("is called after the scene, with the context back in screen pixels", () => {
      const { ctx, drawing } = createFakeContext();
      const calls: string[] = [];
      renderBoard(drawing, {
        ...baseParams,
        scale: 2,
        viewport: { x: 10, y: 20, zoom: 3 },
        drawScene: () => calls.push("scene"),
        drawOverlay: (overlayCtx) => {
          calls.push("overlay");
          expect(overlayCtx).toBe(drawing);
          expect(ctx.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
        },
      });
      expect(calls).toEqual(["scene", "overlay"]);
    });

    it("is called even when there is no scene to draw", () => {
      const { drawing } = createFakeContext();
      const drawOverlay = vi.fn();
      renderBoard(drawing, { ...baseParams, drawOverlay });
      expect(drawOverlay).toHaveBeenCalledTimes(1);
    });
  });

  it("skips the origin marker when the origin is far off screen", () => {
    const { ctx, drawing } = createFakeContext();
    renderBoard(drawing, { ...baseParams, viewport: { x: 10000, y: 10000, zoom: 1 } });
    expect(ctx.stroke).not.toHaveBeenCalled();
  });
});
