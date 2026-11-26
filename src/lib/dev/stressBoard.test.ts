import { describe, expect, it } from "vitest";
import { getElementBounds } from "@/lib/elements/bounds";
import { visibleSceneBox } from "@/lib/render/culling";
import { makeStressBatch, STRESS_ID_PREFIX, isStressElement } from "./stressBoard";

const viewport = { x: 500, y: -200, zoom: 2 };
const size = { width: 1000, height: 600 };

describe("makeStressBatch", () => {
  it("makes exactly the number of shapes asked for", () => {
    expect(makeStressBatch(1000, viewport, size, "a")).toHaveLength(1000);
    expect(makeStressBatch(5000, viewport, size, "a")).toHaveLength(5000);
  });

  it("spreads the shapes around the middle of what is on screen", () => {
    const view = visibleSceneBox(viewport, size);
    const middle = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    const shapes = makeStressBatch(1000, viewport, size, "a");
    const xs = shapes.map((s) => getElementBounds(s).x);
    const ys = shapes.map((s) => getElementBounds(s).y);
    const centreX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centreY = (Math.min(...ys) + Math.max(...ys)) / 2;
    expect(Math.abs(centreX - middle.x)).toBeLessThan(500);
    expect(Math.abs(centreY - middle.y)).toBeLessThan(500);
  });

  it("gives ids that start with the stress prefix, so the shapes can be found and removed again", () => {
    const shapes = makeStressBatch(50, viewport, size, "a");
    expect(shapes.every((s) => s.id.startsWith(STRESS_ID_PREFIX))).toBe(true);
    expect(shapes.every(isStressElement)).toBe(true);
  });

  it("never repeats an id, not within a batch and not between batches", () => {
    const first = makeStressBatch(500, viewport, size, "first");
    const second = makeStressBatch(500, viewport, size, "second");
    const ids = new Set([...first, ...second].map((s) => s.id));
    expect(ids.size).toBe(1000);
  });

  it("makes the same shapes for the same tag, and different ones for another tag", () => {
    const a = makeStressBatch(30, viewport, size, "x");
    const again = makeStressBatch(30, viewport, size, "x");
    const other = makeStressBatch(30, viewport, size, "y");
    expect(again).toEqual(a);
    expect(other.map((s) => s.x)).not.toEqual(a.map((s) => s.x));
  });
});

describe("isStressElement", () => {
  it("is false for the shapes people draw", () => {
    expect(isStressElement({ id: "k3j2h" })).toBe(false);
    expect(isStressElement({ id: `${STRESS_ID_PREFIX}abc-1` })).toBe(true);
  });
});
