import { describe, expect, it } from "vitest";
import { arrowheadBarbs, arrowheadLength } from "./arrowhead";

const deg = (angle: number) => (angle * Math.PI) / 180;

describe("arrowheadBarbs", () => {
  it("gives the two tips of an arrowhead, swept back from the arrow's tip", () => {
    // an arrow pointing right, tip at (100, 0), head 10 long, opening 30 degrees each side
    const barbs = arrowheadBarbs({ x: 0, y: 0 }, { x: 100, y: 0 }, 10, deg(30));
    expect(barbs).not.toBeNull();
    const [a, b] = barbs!;
    expect(a.x).toBeCloseTo(100 - 10 * Math.cos(deg(30)), 9);
    expect(b.x).toBeCloseTo(100 - 10 * Math.cos(deg(30)), 9);
    expect(Math.abs(a.y)).toBeCloseTo(5, 9);
    expect(a.y).toBeCloseTo(-b.y, 9); // one above, one below
  });

  it("has both barbs the same distance from the tip", () => {
    const tip = { x: 40, y: 70 };
    const [a, b] = arrowheadBarbs({ x: 10, y: 10 }, tip, 12, deg(25))!;
    expect(Math.hypot(a.x - tip.x, a.y - tip.y)).toBeCloseTo(12, 9);
    expect(Math.hypot(b.x - tip.x, b.y - tip.y)).toBeCloseTo(12, 9);
  });

  it("points along the last segment whatever its direction", () => {
    // an arrow pointing straight down: the barbs are above the tip, to the left and the right
    const [a, b] = arrowheadBarbs({ x: 0, y: 0 }, { x: 0, y: 100 }, 10, deg(30))!;
    expect(a.y).toBeLessThan(100);
    expect(b.y).toBeLessThan(100);
    expect(a.x).toBeCloseTo(-b.x, 9);
  });

  it("is null when the arrow has no direction (start and tip on the same spot)", () => {
    expect(arrowheadBarbs({ x: 5, y: 5 }, { x: 5, y: 5 }, 10)).toBeNull();
  });
});

describe("arrowheadLength", () => {
  it("grows with the stroke width", () => {
    expect(arrowheadLength(2, 500)).toBe(16);
    expect(arrowheadLength(4, 500)).toBe(22);
  });

  it("never takes up more than half of a short segment", () => {
    expect(arrowheadLength(2, 20)).toBe(10);
    expect(arrowheadLength(2, 0)).toBe(0);
  });
});
