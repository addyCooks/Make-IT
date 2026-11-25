import { describe, expect, it } from "vitest";
import { defaultViewport, panBy, screenToScene, sceneToScreen, type Viewport } from "./viewport";

// A viewport says which scene point sits at the top-left corner of the screen (x, y)
// and how much the scene is magnified (zoom). screen = (scene - origin) * zoom.

describe("defaultViewport", () => {
  it("starts at the scene origin with 100% zoom", () => {
    expect(defaultViewport).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});

describe("sceneToScreen / screenToScene", () => {
  it("is the identity for the default viewport", () => {
    expect(sceneToScreen(defaultViewport, { x: 12, y: 34 })).toEqual({ x: 12, y: 34 });
    expect(screenToScene(defaultViewport, { x: 12, y: 34 })).toEqual({ x: 12, y: 34 });
  });

  it("takes the scroll position into account", () => {
    const vp: Viewport = { x: 100, y: 50, zoom: 1 };
    // the scene point (100, 50) is at the top-left corner of the screen
    expect(sceneToScreen(vp, { x: 100, y: 50 })).toEqual({ x: 0, y: 0 });
    expect(sceneToScreen(vp, { x: 130, y: 90 })).toEqual({ x: 30, y: 40 });
  });

  it("scales by the zoom", () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 2 };
    expect(sceneToScreen(vp, { x: 10, y: 20 })).toEqual({ x: 20, y: 40 });
    expect(screenToScene(vp, { x: 20, y: 40 })).toEqual({ x: 10, y: 20 });
  });

  it("round-trips for any viewport", () => {
    const viewports: Viewport[] = [
      { x: 0, y: 0, zoom: 1 },
      { x: -250.5, y: 40.25, zoom: 0.1 },
      { x: 1e6, y: -1e6, zoom: 30 },
      { x: 12, y: -7, zoom: 1.37 },
    ];
    const scenePoint = { x: 321.5, y: -98.75 };
    for (const vp of viewports) {
      const back = screenToScene(vp, sceneToScreen(vp, scenePoint));
      expect(back.x).toBeCloseTo(scenePoint.x, 6);
      expect(back.y).toBeCloseTo(scenePoint.y, 6);
    }
  });
});

describe("panBy", () => {
  it("moves the content with the pointer (dragging right moves the scene right)", () => {
    const before = screenToScene(defaultViewport, { x: 100, y: 100 });
    const vp = panBy(defaultViewport, 50, 30);
    // the same scene point is now 50px to the right and 30px lower on screen
    expect(sceneToScreen(vp, before)).toEqual({ x: 150, y: 130 });
  });

  it("moves less scene distance when zoomed in", () => {
    const vp = panBy({ x: 0, y: 0, zoom: 2 }, 50, 20);
    expect(vp).toEqual({ x: -25, y: -10, zoom: 2 });
  });

  it("moves more scene distance when zoomed out", () => {
    const vp = panBy({ x: 0, y: 0, zoom: 0.5 }, 10, 10);
    expect(vp).toEqual({ x: -20, y: -20, zoom: 0.5 });
  });

  it("does not change the zoom and does not modify the original", () => {
    const original: Viewport = { x: 5, y: 5, zoom: 1.5 };
    const moved = panBy(original, 3, 4);
    expect(moved.zoom).toBe(1.5);
    expect(original).toEqual({ x: 5, y: 5, zoom: 1.5 });
  });
});
