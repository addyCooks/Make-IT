import { describe, expect, it } from "vitest";
import { GRID_SIZE, gridStep, visibleGrid } from "./grid";
import { MAX_ZOOM, MIN_ZOOM } from "./zoom";

describe("gridStep", () => {
  it("uses the base spacing at normal zoom levels", () => {
    expect(GRID_SIZE).toBe(20);
    expect(gridStep(1)).toBe(20);
    expect(gridStep(2)).toBe(20);
    expect(gridStep(MAX_ZOOM)).toBe(20);
  });

  it("doubles the spacing when the dots would get too close together", () => {
    expect(gridStep(0.5)).toBe(40); // 20 * 0.5 = 10px is too tight, 40 * 0.5 = 20px is fine
    expect(gridStep(0.25)).toBe(80);
    expect(gridStep(MIN_ZOOM)).toBe(160);
  });

  it("always keeps the dots at least 12 screen pixels apart", () => {
    for (let zoom = MIN_ZOOM; zoom <= MAX_ZOOM; zoom *= 1.07) {
      expect(gridStep(zoom) * zoom).toBeGreaterThanOrEqual(12);
    }
  });

  it("only ever uses the base spacing times a power of two, so the dots stay lined up", () => {
    for (let zoom = MIN_ZOOM; zoom <= MAX_ZOOM; zoom *= 1.07) {
      const ratio = gridStep(zoom) / GRID_SIZE;
      expect(Math.log2(ratio) % 1).toBe(0);
    }
  });

  it("accepts a custom base spacing and minimum screen spacing", () => {
    expect(gridStep(1, 10, 25)).toBe(40);
  });

  it("falls back to the base spacing for a zoom that is not a positive number", () => {
    expect(gridStep(0)).toBe(20);
    expect(gridStep(-3)).toBe(20);
    expect(gridStep(Number.NaN)).toBe(20);
  });
});

describe("visibleGrid", () => {
  const size = { width: 100, height: 60 };

  it("starts at the top-left corner when the scene origin is there", () => {
    expect(visibleGrid({ x: 0, y: 0, zoom: 1 }, size, 20)).toEqual({
      firstX: 0,
      firstY: 0,
      spacing: 20,
      columns: 6, // x = 0, 20, 40, 60, 80, 100
      rows: 4, // y = 0, 20, 40, 60
    });
  });

  it("finds the first dot after the scroll position", () => {
    // the screen shows scene x from 10 to 110, so the first dot (scene x = 20) is 10px in
    const grid = visibleGrid({ x: 10, y: 0, zoom: 1 }, size, 20);
    expect(grid.firstX).toBe(10);
    expect(grid.firstY).toBe(0);
    expect(grid.columns).toBe(5); // 10, 30, 50, 70, 90
  });

  it("works with negative scene coordinates", () => {
    // the screen starts at scene x = -45, so the first dot (scene x = -40) is 5px in
    const grid = visibleGrid({ x: -45, y: -45, zoom: 1 }, size, 20);
    expect(grid.firstX).toBe(5);
    expect(grid.firstY).toBe(5);
  });

  it("spreads the dots out when zoomed in", () => {
    const grid = visibleGrid({ x: 0, y: 0, zoom: 2 }, { width: 100, height: 100 }, 20);
    expect(grid.spacing).toBe(40);
    expect(grid.columns).toBe(3); // 0, 40, 80
    expect(grid.rows).toBe(3);
  });

  it("puts a dot exactly where a scene point that is a multiple of the step is drawn", () => {
    const vp = { x: -33.5, y: 12.25, zoom: 1.5 };
    const grid = visibleGrid(vp, { width: 400, height: 300 }, 20);
    // scene (0, 20) should be drawn at the screen position of one of the dots
    const screenX = (0 - vp.x) * vp.zoom;
    const screenY = (20 - vp.y) * vp.zoom;
    expect(((screenX - grid.firstX) / grid.spacing) % 1).toBeCloseTo(0, 9);
    expect(((screenY - grid.firstY) / grid.spacing) % 1).toBeCloseTo(0, 9);
  });

  it("never returns a negative number of dots", () => {
    const grid = visibleGrid({ x: 0, y: 0, zoom: 1 }, { width: 0, height: 0 }, 20);
    expect(grid.columns).toBeGreaterThanOrEqual(0);
    expect(grid.rows).toBeGreaterThanOrEqual(0);
  });

  it("returns no dots for a step that is not a positive number", () => {
    const grid = visibleGrid({ x: 0, y: 0, zoom: 1 }, size, 0);
    expect(grid.columns).toBe(0);
    expect(grid.rows).toBe(0);
  });
});
