import { describe, expect, it } from "vitest";
import { cornerRadius, diamondCornerRadius, roundedPolygonPath } from "./roundedPath";

describe("diamondCornerRadius", () => {
  it("is much smaller than a rectangle's, so a diamond keeps its pointed look", () => {
    expect(diamondCornerRadius(120, 120)).toBe(15);
    expect(diamondCornerRadius(120, 120)).toBeLessThan(cornerRadius(120, 120));
  });

  it("is an eighth of the shorter side, at most 16", () => {
    expect(diamondCornerRadius(200, 80)).toBe(10);
    expect(diamondCornerRadius(1000, 1000)).toBe(16);
  });

  it("is 0 for a flat shape", () => {
    expect(diamondCornerRadius(100, 0)).toBe(0);
  });
});

const square = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

describe("roundedPolygonPath", () => {
  it("is a plain closed polygon when the radius is 0", () => {
    expect(roundedPolygonPath(square, 0)).toBe("M 0 0 L 100 0 L 100 100 L 0 100 Z");
  });

  it("cuts each corner short and curves round it", () => {
    expect(roundedPolygonPath(square, 10)).toBe(
      "M 10 0 L 90 0 Q 100 0 100 10 L 100 90 Q 100 100 90 100 L 10 100 Q 0 100 0 90 L 0 10 Q 0 0 10 0 Z",
    );
  });

  it("never rounds more than half of an edge", () => {
    // 20 x 20 square with a radius of 50: the radius is limited to 10
    const small = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
    ];
    expect(roundedPolygonPath(small, 50)).toBe(roundedPolygonPath(small, 10));
  });

  it("works for a diamond", () => {
    const diamond = [
      { x: 50, y: 0 },
      { x: 100, y: 50 },
      { x: 50, y: 100 },
      { x: 0, y: 50 },
    ];
    const path = roundedPolygonPath(diamond, 10);
    expect(path.startsWith("M ")).toBe(true);
    expect(path.endsWith(" Z")).toBe(true);
    expect(path.match(/Q/g)).toHaveLength(4); // one curve per corner
  });

  it("rounds numbers so there is no floating point noise", () => {
    const diamond = [
      { x: 50, y: 0 },
      { x: 100, y: 50 },
      { x: 50, y: 100 },
      { x: 0, y: 50 },
    ];
    expect(roundedPolygonPath(diamond, 10)).not.toMatch(/\d\.\d{4,}/);
  });

  it("gives an empty path for no points", () => {
    expect(roundedPolygonPath([], 10)).toBe("");
  });
});

describe("cornerRadius", () => {
  it("is a quarter of the shorter side, up to 32", () => {
    expect(cornerRadius(100, 40)).toBe(10);
    expect(cornerRadius(40, 100)).toBe(10);
    expect(cornerRadius(1000, 1000)).toBe(32);
  });

  it("is 0 for a flat shape", () => {
    expect(cornerRadius(100, 0)).toBe(0);
  });
});
