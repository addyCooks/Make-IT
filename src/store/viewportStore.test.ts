import { beforeEach, describe, expect, it } from "vitest";
import { initialViewportState, useViewportStore } from "./viewportStore";
import { screenToScene } from "@/lib/geometry/viewport";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/geometry/zoom";

const state = () => useViewportStore.getState();

describe("viewportStore", () => {
  beforeEach(() => {
    useViewportStore.setState(initialViewportState);
  });

  it("starts at the scene origin, 100% zoom, with the grid on", () => {
    expect(state().viewport).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(state().gridEnabled).toBe(true);
  });

  it("pans: the content follows the pointer", () => {
    state().panBy(50, 30);
    expect(state().viewport).toEqual({ x: -50, y: -30, zoom: 1 });
  });

  it("adds up several pans and keeps the zoom", () => {
    state().zoomBy(2, { x: 0, y: 0 });
    state().panBy(20, 20);
    state().panBy(20, 0);
    expect(state().viewport).toEqual({ x: -20, y: -10, zoom: 2 });
  });

  it("zooms around the cursor so the point under it stays put", () => {
    const cursor = { x: 300, y: 200 };
    const before = screenToScene(state().viewport, cursor);
    state().zoomBy(2, cursor);
    const after = screenToScene(state().viewport, cursor);
    expect(state().viewport.zoom).toBe(2);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it("never zooms past 10% or 3000%", () => {
    for (let i = 0; i < 50; i++) state().zoomBy(2, { x: 10, y: 10 });
    expect(state().viewport.zoom).toBe(MAX_ZOOM);
    for (let i = 0; i < 50; i++) state().zoomBy(0.5, { x: 10, y: 10 });
    expect(state().viewport.zoom).toBe(MIN_ZOOM);
  });

  it("resets the zoom to 100% around a point (the reset button uses the canvas centre)", () => {
    const center = { x: 400, y: 300 };
    state().zoomBy(4, { x: 50, y: 60 });
    const before = screenToScene(state().viewport, center);
    state().resetZoom(center);
    const after = screenToScene(state().viewport, center);
    expect(state().viewport.zoom).toBe(1);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it("turns the grid on and off", () => {
    state().toggleGrid();
    expect(state().gridEnabled).toBe(false);
    state().toggleGrid();
    expect(state().gridEnabled).toBe(true);
  });

  it("keeps the grid setting when the view is panned or zoomed", () => {
    state().toggleGrid();
    state().panBy(5, 5);
    state().zoomBy(1.5, { x: 0, y: 0 });
    expect(state().gridEnabled).toBe(false);
  });

  describe("setViewport and setGridEnabled (putting a saved view back)", () => {
    it("sets the whole view at once", () => {
      state().setViewport({ x: 120, y: -40, zoom: 2.5 });
      expect(state().viewport).toEqual({ x: 120, y: -40, zoom: 2.5 });
    });

    it("keeps the zoom inside its limits", () => {
      state().setViewport({ x: 0, y: 0, zoom: 1000 });
      expect(state().viewport.zoom).toBe(MAX_ZOOM);
      state().setViewport({ x: 0, y: 0, zoom: 0.0001 });
      expect(state().viewport.zoom).toBe(MIN_ZOOM);
    });

    it("sets the grid on or off", () => {
      state().setGridEnabled(false);
      expect(state().gridEnabled).toBe(false);
      state().setGridEnabled(true);
      expect(state().gridEnabled).toBe(true);
    });
  });
});
