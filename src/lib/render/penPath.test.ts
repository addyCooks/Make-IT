import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { normalizePoints } from "@/lib/elements/linear";
import type { PenElement } from "@/lib/elements/types";
import { getPenOutline, outlineToPath } from "./penPath";

function stroke(absolute: { x: number; y: number }[], props: Partial<PenElement> = {}): PenElement {
  return createElement("pen", { ...normalizePoints(absolute), ...props });
}

const horizontal = [
  { x: 0, y: 0 },
  { x: 25, y: 0 },
  { x: 50, y: 0 },
  { x: 75, y: 0 },
  { x: 100, y: 0 },
];

const extent = (outline: readonly (readonly number[])[], axis: 0 | 1) => {
  const values = outline.map((p) => p[axis]);
  return { min: Math.min(...values), max: Math.max(...values) };
};

describe("getPenOutline", () => {
  it("gives no outline for a stroke with no points", () => {
    expect(getPenOutline(createElement("pen", { x: 0, y: 0 }))).toEqual([]);
  });

  it("makes an outline that wraps the whole stroke, with a little extra for its thickness", () => {
    const outline = getPenOutline(stroke(horizontal));
    expect(outline.length).toBeGreaterThan(4);
    const x = extent(outline, 0);
    const y = extent(outline, 1);
    expect(x.max - x.min).toBeGreaterThanOrEqual(100);
    expect(x.max - x.min).toBeLessThan(120);
    expect(y.max - y.min).toBeGreaterThan(0);
    expect(y.max - y.min).toBeLessThan(20);
  });

  it("makes a thicker outline for a thicker stroke", () => {
    const thin = extent(getPenOutline(stroke(horizontal, { strokeWidth: 1 })), 1);
    const thick = extent(getPenOutline(stroke(horizontal, { strokeWidth: 8 })), 1);
    expect(thick.max - thick.min).toBeGreaterThan(thin.max - thin.min);
  });

  it("uses scene coordinates: moving the element moves the outline", () => {
    const here = getPenOutline(stroke(horizontal));
    const there = getPenOutline(stroke(horizontal.map((p) => ({ x: p.x + 500, y: p.y }))));
    expect(extent(there, 0).min).toBeCloseTo(extent(here, 0).min + 500, 6);
  });

  it("makes a small round dot from a single point", () => {
    const outline = getPenOutline(stroke([{ x: 40, y: 40 }]));
    expect(outline.length).toBeGreaterThan(3);
    const x = extent(outline, 0);
    expect(x.max - x.min).toBeGreaterThan(0);
    expect(x.max - x.min).toBeLessThan(20);
    expect((x.min + x.max) / 2).toBeCloseTo(40, 0);
  });

  it("gives the same outline every time for the same stroke", () => {
    const el = stroke(horizontal);
    expect(getPenOutline(el)).toEqual(getPenOutline(el));
  });
});

describe("outlineToPath", () => {
  it("makes a closed path of smooth curves through the middles of the outline's sides", () => {
    expect(
      outlineToPath([
        [0, 0],
        [10, 0],
        [10, 10],
      ]),
    ).toBe("M 5 5 Q 0 0 5 0 Q 10 0 10 5 Q 10 10 5 5 Z");
  });

  it("gives an empty path for an empty outline", () => {
    expect(outlineToPath([])).toBe("");
  });

  it("rounds numbers to 2 decimals", () => {
    const path = outlineToPath([
      [0.123456, 0.987654],
      [10.5555, 0.1],
      [3.14159, 9.99999],
    ]);
    expect(path).not.toMatch(/\d\.\d{3,}/);
  });
});
