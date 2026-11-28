import { describe, expect, it } from "vitest";
import { revealBox } from "./reveal";

const area = { left: 0, top: 80, right: 800, bottom: 700 };

describe("revealBox", () => {
  it("leaves the view alone when the box is already inside the free area", () => {
    const viewport = { x: 0, y: 0, zoom: 1 };
    expect(revealBox(viewport, { x: 100, y: 200, width: 300, height: 100 }, area)).toBe(viewport);
  });

  it("moves the view so the middle of a box that is off to the side is in the middle of the area", () => {
    const view = revealBox(
      { x: 0, y: 0, zoom: 1 },
      { x: 2000, y: 1000, width: 200, height: 100 },
      area,
    );
    expect(view.zoom).toBe(1);
    // the middle of the box (2100, 1050) is now at the middle of the area (400, 390)
    expect((2100 - view.x) * view.zoom).toBeCloseTo(400);
    expect((1050 - view.y) * view.zoom).toBeCloseTo(390);
  });

  it("keeps the zoom, whatever it is", () => {
    const view = revealBox({ x: 0, y: 0, zoom: 2 }, { x: 5000, y: 0, width: 10, height: 10 }, area);
    expect(view.zoom).toBe(2);
    expect((5005 - view.x) * 2).toBeCloseTo(400);
  });

  it("moves the view when the box is partly hidden, for example under a panel", () => {
    const viewport = { x: 0, y: 0, zoom: 1 };
    const view = revealBox(viewport, { x: 700, y: 200, width: 200, height: 100 }, area); // sticks out past x = 800
    expect(view).not.toBe(viewport);
    expect((800 - view.x) * view.zoom).toBeCloseTo(400);
  });

  it("does what it can for a box bigger than the area: shows its middle", () => {
    const view = revealBox(
      { x: 0, y: 0, zoom: 1 },
      { x: 0, y: 0, width: 5000, height: 5000 },
      area,
    );
    expect((2500 - view.x) * view.zoom).toBeCloseTo(400);
  });

  it("takes the area's own corner into account", () => {
    const viewport = { x: 0, y: 0, zoom: 1 };
    const view = revealBox(viewport, { x: 100, y: 10, width: 50, height: 20 }, area); // above the free area
    expect(view).not.toBe(viewport);
    expect((20 - view.y) * view.zoom).toBeCloseTo(390);
  });
});
