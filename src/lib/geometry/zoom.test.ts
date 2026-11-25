import { describe, expect, it } from "vitest";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
  formatZoom,
  resetZoomAt,
  wheelZoomFactor,
  zoomAt,
  zoomByAt,
} from "./zoom";
import { defaultViewport, screenToScene, type Viewport } from "./viewport";

describe("zoom limits", () => {
  it("allows 10% to 3000%", () => {
    expect(MIN_ZOOM).toBe(0.1);
    expect(MAX_ZOOM).toBe(30);
  });

  it("clamps a zoom level into the limits", () => {
    expect(clampZoom(0.01)).toBe(0.1);
    expect(clampZoom(1)).toBe(1);
    expect(clampZoom(500)).toBe(30);
  });

  it("falls back to 100% for values that are not numbers", () => {
    expect(clampZoom(Number.NaN)).toBe(1);
    expect(clampZoom(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

describe("zoomAt", () => {
  it("keeps the scene point under the cursor in the same place", () => {
    const vp: Viewport = { x: 40, y: -20, zoom: 1 };
    const cursor = { x: 300, y: 200 };
    const before = screenToScene(vp, cursor);
    const zoomed = zoomAt(vp, cursor, 2.5);
    const after = screenToScene(zoomed, cursor);
    expect(zoomed.zoom).toBe(2.5);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it("zooming at the top-left corner keeps the origin", () => {
    expect(zoomAt({ x: 5, y: 6, zoom: 1 }, { x: 0, y: 0 }, 2)).toEqual({ x: 5, y: 6, zoom: 2 });
  });

  it("never goes beyond the limits", () => {
    expect(zoomAt(defaultViewport, { x: 10, y: 10 }, 1000).zoom).toBe(30);
    expect(zoomAt(defaultViewport, { x: 10, y: 10 }, 0.0001).zoom).toBe(0.1);
  });

  it("keeps the cursor point fixed even when the limit stops the zoom", () => {
    const cursor = { x: 120, y: 80 };
    const before = screenToScene(defaultViewport, cursor);
    const zoomed = zoomAt(defaultViewport, cursor, 1000);
    const after = screenToScene(zoomed, cursor);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });
});

describe("zoomByAt", () => {
  it("multiplies the current zoom", () => {
    expect(zoomByAt({ x: 0, y: 0, zoom: 2 }, { x: 0, y: 0 }, 1.5).zoom).toBe(3);
  });

  it("stops at the limits when zooming by a factor", () => {
    expect(zoomByAt({ x: 0, y: 0, zoom: 29 }, { x: 0, y: 0 }, 2).zoom).toBe(30);
    expect(zoomByAt({ x: 0, y: 0, zoom: 0.12 }, { x: 0, y: 0 }, 0.5).zoom).toBe(0.1);
  });
});

describe("resetZoomAt", () => {
  it("goes back to 100% around the given screen point", () => {
    const vp: Viewport = { x: 10, y: 10, zoom: 4 };
    const center = { x: 400, y: 300 };
    const before = screenToScene(vp, center);
    const reset = resetZoomAt(vp, center);
    const after = screenToScene(reset, center);
    expect(reset.zoom).toBe(1);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });
});

describe("wheelZoomFactor", () => {
  it("zooms in when the wheel goes up (negative delta) and out when it goes down", () => {
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(100)).toBeLessThan(1);
  });

  it("does nothing for a zero delta", () => {
    expect(wheelZoomFactor(0)).toBe(1);
  });

  it("is symmetrical: zooming in then out by the same delta returns to the start", () => {
    expect(wheelZoomFactor(80) * wheelZoomFactor(-80)).toBeCloseTo(1, 12);
  });

  it("gives small steps for small trackpad deltas and a big step for a mouse notch", () => {
    expect(Math.abs(wheelZoomFactor(-4) - 1)).toBeLessThan(0.02);
    expect(wheelZoomFactor(-100)).toBeCloseTo(Math.exp(0.2), 9);
  });

  it("limits a huge delta so one flick cannot jump the whole range", () => {
    expect(wheelZoomFactor(-100000)).toBe(wheelZoomFactor(-300));
    expect(wheelZoomFactor(100000)).toBe(wheelZoomFactor(300));
  });
});

describe("formatZoom", () => {
  it("shows a whole percentage", () => {
    expect(formatZoom(1)).toBe("100%");
    expect(formatZoom(0.1)).toBe("10%");
    expect(formatZoom(30)).toBe("3000%");
    expect(formatZoom(1.256)).toBe("126%");
  });
});
