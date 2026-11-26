import { describe, expect, it } from "vitest";
import { getElementBounds } from "@/lib/elements/bounds";
import { boundsOfPoints } from "@/lib/geometry/box";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, PenElement } from "@/lib/elements/types";
import { validateElement } from "@/lib/elements/validate";
import { generateStressShapes, stressArea } from "./stress";

const area = { x: -500, y: 200, width: 4000, height: 3000 };

describe("generateStressShapes", () => {
  it("makes exactly the number of shapes asked for, and none for zero", () => {
    expect(generateStressShapes(1000, { seed: 1, area })).toHaveLength(1000);
    expect(generateStressShapes(1, { seed: 1, area })).toHaveLength(1);
    expect(generateStressShapes(0, { seed: 1, area })).toEqual([]);
  });

  it("gives the same shapes for the same seed, so a benchmark can be repeated exactly", () => {
    const a = generateStressShapes(300, { seed: 42, area, idPrefix: "s-" });
    const b = generateStressShapes(300, { seed: 42, area, idPrefix: "s-" });
    expect(a).toEqual(b);
  });

  it("gives different shapes for a different seed", () => {
    const a = generateStressShapes(50, { seed: 1, area, idPrefix: "s-" });
    const b = generateStressShapes(50, { seed: 2, area, idPrefix: "s-" });
    expect(a).not.toEqual(b);
  });

  it("puts every shape inside the area", () => {
    for (const el of generateStressShapes(2000, { seed: 7, area })) {
      const box = getElementBounds(el);
      expect(box.x).toBeGreaterThanOrEqual(area.x - 1e-6);
      expect(box.y).toBeGreaterThanOrEqual(area.y - 1e-6);
      expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width + 1e-6);
      expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height + 1e-6);
    }
  });

  it("makes elements that pass the same checks as a file that is opened", () => {
    for (const el of generateStressShapes(500, { seed: 3, area })) {
      const result = validateElement(JSON.parse(JSON.stringify(el)));
      expect(result.ok).toBe(true);
    }
  });

  it("gives every shape its own id, starting with the prefix", () => {
    const shapes = generateStressShapes(1500, { seed: 5, area, idPrefix: "stress-a-" });
    expect(new Set(shapes.map((s) => s.id)).size).toBe(1500);
    expect(shapes.every((s) => s.id.startsWith("stress-a-"))).toBe(true);
  });

  it("makes a mix of the kinds of element a real board has", () => {
    const shapes = generateStressShapes(2000, { seed: 9, area });
    const count = (type: string) => shapes.filter((s) => s.type === type).length;
    for (const type of ["rectangle", "ellipse", "diamond", "arrow", "text", "pen"]) {
      expect(count(type)).toBeGreaterThan(40);
    }
    expect(count("rectangle")).toBeGreaterThan(count("diamond")); // rectangles are the most common
  });

  it("draws some shapes with a fill, so the slow rough.js hachure work is in the test too", () => {
    const shapes = generateStressShapes(1000, { seed: 11, area });
    const filled = shapes.filter((s) => s.backgroundColor !== "transparent");
    expect(filled.length).toBeGreaterThan(150);
    expect(filled.length).toBeLessThan(600);
  });

  it("makes arrows with two points and a head, and pen strokes with many points", () => {
    const shapes = generateStressShapes(1000, { seed: 13, area });
    const arrows = shapes.filter((s): s is LinearElement => s.type === "arrow");
    expect(arrows.every((a) => a.points.length === 2 && a.endArrowhead === "arrow")).toBe(true);
    const pens = shapes.filter((s): s is PenElement => s.type === "pen");
    expect(pens.every((p) => p.points.length >= 8)).toBe(true);
    // the box of a line or stroke is the box around its points
    for (const el of [...arrows, ...pens].slice(0, 50)) {
      const box = boundsOfPoints(toAbsolutePoints(el));
      expect(el.x).toBeCloseTo(box.x, 6);
      expect(el.width).toBeCloseTo(box.width, 6);
    }
  });

  it("gives text some words to show", () => {
    const texts = generateStressShapes(1000, { seed: 15, area }).filter((s) => s.type === "text");
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.every((t) => t.type === "text" && t.text.length > 0 && t.width > 0)).toBe(true);
  });
});

describe("stressArea", () => {
  it("is a square centred on the point", () => {
    const box = stressArea(1000, { x: 100, y: -50 });
    expect(box.width).toBe(box.height);
    expect(box.x + box.width / 2).toBeCloseTo(100);
    expect(box.y + box.height / 2).toBeCloseTo(-50);
  });

  it("grows with the number of shapes so the density stays the same", () => {
    const small = stressArea(1000, { x: 0, y: 0 });
    const big = stressArea(4000, { x: 0, y: 0 });
    expect(big.width / small.width).toBeCloseTo(2, 5); // 4 times the shapes: twice as wide
  });
});
