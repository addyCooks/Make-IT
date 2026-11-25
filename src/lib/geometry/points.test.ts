import { describe, expect, it } from "vitest";
import { distance, distanceToSegment, pointInPolygon, rotatePoint, snapToAngle } from "./points";

describe("rotatePoint", () => {
  it("turns a point a quarter turn around the origin", () => {
    const p = rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, Math.PI / 2);
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.y).toBeCloseTo(1, 9);
  });

  it("turns around any centre, not just the origin", () => {
    const p = rotatePoint({ x: 11, y: 10 }, { x: 10, y: 10 }, Math.PI / 2);
    expect(p.x).toBeCloseTo(10, 9);
    expect(p.y).toBeCloseTo(11, 9);
  });

  it("leaves the point alone for angle 0", () => {
    expect(rotatePoint({ x: 3, y: 4 }, { x: 1, y: 1 }, 0)).toEqual({ x: 3, y: 4 });
  });

  it("is undone by rotating the opposite way", () => {
    const center = { x: 7, y: -3 };
    const start = { x: 20, y: 5 };
    const back = rotatePoint(rotatePoint(start, center, 0.8), center, -0.8);
    expect(back.x).toBeCloseTo(start.x, 9);
    expect(back.y).toBeCloseTo(start.y, 9);
  });

  it("keeps the distance to the centre", () => {
    const center = { x: 2, y: 2 };
    const start = { x: 5, y: 6 };
    const turned = rotatePoint(start, center, 1.234);
    expect(distance(turned, center)).toBeCloseTo(distance(start, center), 9);
  });
});

describe("distance", () => {
  it("measures a 3-4-5 triangle", () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});

describe("distanceToSegment", () => {
  const a = { x: 0, y: 0 };
  const b = { x: 10, y: 0 };

  it("is the straight-down distance beside the middle of the segment", () => {
    expect(distanceToSegment({ x: 5, y: 3 }, a, b)).toBe(3);
  });

  it("is the distance to the nearest end when the point is beyond it", () => {
    expect(distanceToSegment({ x: 14, y: 3 }, a, b)).toBe(5);
    expect(distanceToSegment({ x: -3, y: -4 }, a, b)).toBe(5);
  });

  it("is zero on the segment", () => {
    expect(distanceToSegment({ x: 4, y: 0 }, a, b)).toBe(0);
  });

  it("works when the segment is a single point", () => {
    expect(distanceToSegment({ x: 3, y: 4 }, a, a)).toBe(5);
  });

  it("works for a slanted segment", () => {
    // the line y = x; the point (0, 2) is sqrt(2) away from it
    expect(distanceToSegment({ x: 0, y: 2 }, { x: -10, y: -10 }, { x: 10, y: 10 })).toBeCloseTo(
      Math.SQRT2,
      9,
    );
  });
});

describe("pointInPolygon", () => {
  const square = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];

  it("finds points inside and outside a square", () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: -1, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: 5, y: 11 }, square)).toBe(false);
  });

  it("works for a diamond (the corners of the box are outside)", () => {
    const diamond = [
      { x: 5, y: 0 },
      { x: 10, y: 5 },
      { x: 5, y: 10 },
      { x: 0, y: 5 },
    ];
    expect(pointInPolygon({ x: 5, y: 5 }, diamond)).toBe(true);
    expect(pointInPolygon({ x: 1, y: 1 }, diamond)).toBe(false);
    expect(pointInPolygon({ x: 9, y: 9 }, diamond)).toBe(false);
  });

  it("works for an L shape (not convex)", () => {
    const l = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(pointInPolygon({ x: 2, y: 8 }, l)).toBe(true);
    expect(pointInPolygon({ x: 8, y: 2 }, l)).toBe(true);
    expect(pointInPolygon({ x: 8, y: 8 }, l)).toBe(false); // the notch of the L
  });

  it("is false for fewer than 3 points", () => {
    expect(pointInPolygon({ x: 0, y: 0 }, [])).toBe(false);
    expect(pointInPolygon({ x: 0, y: 0 }, [{ x: 0, y: 0 }])).toBe(false);
  });
});

describe("snapToAngle", () => {
  const origin = { x: 0, y: 0 };
  const deg = (angle: number) => (angle * Math.PI) / 180;

  it("snaps a nearly horizontal line to exactly horizontal, keeping its length", () => {
    const p = snapToAngle(origin, { x: 100, y: 3 });
    expect(p.x).toBeCloseTo(Math.hypot(100, 3), 9);
    expect(p.y).toBeCloseTo(0, 9);
  });

  it("snaps a nearly vertical line to exactly vertical", () => {
    const p = snapToAngle(origin, { x: 2, y: -100 });
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.y).toBeCloseTo(-Math.hypot(2, 100), 9);
  });

  it("snaps a roughly diagonal line to 45 degrees", () => {
    const p = snapToAngle(origin, { x: 50, y: 52 });
    expect(p.x).toBeCloseTo(p.y, 9);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(Math.hypot(50, 52), 9);
  });

  it("snaps to the nearest multiple of 15 degrees", () => {
    // 20 degrees is closer to 15 than to 30
    const p = snapToAngle(origin, { x: Math.cos(deg(20)) * 100, y: Math.sin(deg(20)) * 100 });
    expect(Math.atan2(p.y, p.x)).toBeCloseTo(deg(15), 9);
    // -50 degrees is closer to -45 than to -60
    const q = snapToAngle(origin, { x: Math.cos(deg(-50)) * 100, y: Math.sin(deg(-50)) * 100 });
    expect(Math.atan2(q.y, q.x)).toBeCloseTo(deg(-45), 9);
  });

  it("works relative to the start point, not the scene origin", () => {
    const p = snapToAngle({ x: 100, y: 100 }, { x: 200, y: 103 });
    expect(p.y).toBeCloseTo(100, 9);
    expect(p.x).toBeGreaterThan(199);
  });

  it("works in every direction (left)", () => {
    const p = snapToAngle(origin, { x: -100, y: 2 });
    expect(p.y).toBeCloseTo(0, 9);
    expect(p.x).toBeLessThan(-99);
  });

  it("returns the same point when there is no distance", () => {
    expect(snapToAngle({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ x: 5, y: 5 });
  });

  it("accepts another step size", () => {
    const p = snapToAngle(origin, { x: 100, y: 30 }, Math.PI / 2); // only right angles
    expect(p.y).toBeCloseTo(0, 9);
  });
});
