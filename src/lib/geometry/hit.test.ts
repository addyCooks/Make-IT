import { describe, expect, it } from "vitest";
import {
  distanceToEllipseOutline,
  distanceToPolygonOutline,
  distanceToPolyline,
  distanceToRectOutline,
  isInsideBox,
  isInsideEllipse,
} from "./hit";

const box = { x: 0, y: 0, width: 100, height: 50 };

describe("isInsideBox", () => {
  it("is true inside and on the edge, false outside", () => {
    expect(isInsideBox({ x: 50, y: 25 }, box)).toBe(true);
    expect(isInsideBox({ x: 0, y: 0 }, box)).toBe(true);
    expect(isInsideBox({ x: 100, y: 50 }, box)).toBe(true);
    expect(isInsideBox({ x: 101, y: 25 }, box)).toBe(false);
    expect(isInsideBox({ x: 50, y: -1 }, box)).toBe(false);
  });
});

describe("distanceToRectOutline", () => {
  it("is 0 on the edge", () => {
    expect(distanceToRectOutline({ x: 50, y: 0 }, box)).toBe(0);
    expect(distanceToRectOutline({ x: 100, y: 20 }, box)).toBe(0);
  });

  it("measures to the nearest edge from inside", () => {
    expect(distanceToRectOutline({ x: 50, y: 5 }, box)).toBe(5);
    expect(distanceToRectOutline({ x: 97, y: 25 }, box)).toBe(3);
    // the middle is 25 from the top and bottom and 50 from the sides
    expect(distanceToRectOutline({ x: 50, y: 25 }, box)).toBe(25);
  });

  it("measures to the nearest edge from outside", () => {
    expect(distanceToRectOutline({ x: 110, y: 25 }, box)).toBe(10);
    expect(distanceToRectOutline({ x: 50, y: -7 }, box)).toBe(7);
  });

  it("measures to the nearest corner from outside a corner", () => {
    expect(distanceToRectOutline({ x: 103, y: 54 }, box)).toBe(5);
  });
});

describe("distanceToPolygonOutline", () => {
  const diamond = [
    { x: 50, y: 0 },
    { x: 100, y: 25 },
    { x: 50, y: 50 },
    { x: 0, y: 25 },
  ];

  it("is 0 on an edge", () => {
    expect(distanceToPolygonOutline({ x: 75, y: 12.5 }, diamond)).toBeCloseTo(0, 9);
  });

  it("measures from the middle of a diamond to its slanted edges", () => {
    // distance from (50, 25) to the line through (50, 0) and (100, 25)
    expect(distanceToPolygonOutline({ x: 50, y: 25 }, diamond)).toBeCloseTo(
      1250 / Math.hypot(50, 25),
      9,
    );
  });

  it("measures to the nearest corner from outside", () => {
    expect(distanceToPolygonOutline({ x: 110, y: 25 }, diamond)).toBe(10);
  });
});

describe("isInsideEllipse / distanceToEllipseOutline", () => {
  it("knows inside from outside", () => {
    expect(isInsideEllipse({ x: 50, y: 25 }, box)).toBe(true);
    expect(isInsideEllipse({ x: 99, y: 25 }, box)).toBe(true);
    expect(isInsideEllipse({ x: 101, y: 25 }, box)).toBe(false);
    // the corners of the box are outside the ellipse
    expect(isInsideEllipse({ x: 2, y: 2 }, box)).toBe(false);
  });

  it("is 0 on the outline", () => {
    expect(distanceToEllipseOutline({ x: 100, y: 25 }, box)).toBeCloseTo(0, 9);
    expect(distanceToEllipseOutline({ x: 50, y: 0 }, box)).toBeCloseTo(0, 9);
    const t = 0.7;
    const onOutline = { x: 50 + 50 * Math.cos(t), y: 25 + 25 * Math.sin(t) };
    expect(distanceToEllipseOutline(onOutline, box)).toBeCloseTo(0, 9);
  });

  it("measures close to the outline along an axis", () => {
    expect(distanceToEllipseOutline({ x: 104, y: 25 }, box)).toBeCloseTo(4, 6);
    expect(distanceToEllipseOutline({ x: 96, y: 25 }, box)).toBeCloseTo(4, 6);
    // (50, 45) is 20 below the centre (50, 25); the bottom of the outline is at y = 50
    expect(distanceToEllipseOutline({ x: 50, y: 45 }, box)).toBeCloseTo(5, 6);
  });

  it("is exact for a circle at any distance", () => {
    const circle = { x: 0, y: 0, width: 100, height: 100 };
    expect(distanceToEllipseOutline({ x: 150, y: 50 }, circle)).toBeCloseTo(50, 9);
    expect(distanceToEllipseOutline({ x: 50, y: 50 }, circle)).toBeCloseTo(50, 9);
  });

  it("copes with a flat ellipse (it is just a line)", () => {
    const flat = { x: 0, y: 0, width: 100, height: 0 };
    expect(distanceToEllipseOutline({ x: 50, y: 3 }, flat)).toBe(3);
    expect(isInsideEllipse({ x: 50, y: 0 }, flat)).toBe(false);
  });
});

describe("distanceToPolyline", () => {
  const path = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];

  it("measures to the nearest segment", () => {
    expect(distanceToPolyline({ x: 5, y: 3 }, path)).toBe(3);
    expect(distanceToPolyline({ x: 12, y: 5 }, path)).toBe(2);
  });

  it("is 0 on the path", () => {
    expect(distanceToPolyline({ x: 10, y: 4 }, path)).toBe(0);
  });

  it("works for a single point", () => {
    expect(distanceToPolyline({ x: 3, y: 4 }, [{ x: 0, y: 0 }])).toBe(5);
  });

  it("is infinite for no points, so nothing is ever hit", () => {
    expect(distanceToPolyline({ x: 0, y: 0 }, [])).toBe(Infinity);
  });
});
