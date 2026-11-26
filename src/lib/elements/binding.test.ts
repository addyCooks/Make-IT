import { describe, expect, it } from "vitest";
import { applyPatches } from "@/lib/scene/patch";
import {
  bindArrowEnds,
  detachArrows,
  findBindTarget,
  isBindable,
  outlineEntry,
  updateBoundArrows,
} from "./binding";
import { createElement } from "./create";
import { normalizePoints, toAbsolutePoints } from "./linear";
import type { LinearElement, SceneElement } from "./types";

type Pt = { x: number; y: number };

const rect = (id: string, x: number, y: number, props = {}) =>
  createElement("rectangle", { id, x, y, width: 100, height: 100, ...props });

const arrow = (id: string, from: Pt, to: Pt, props: Partial<LinearElement> = {}) =>
  createElement("arrow", { id, ...normalizePoints([from, to]), ...props });

/** Compares a point with the expected one, allowing for tiny rounding differences. */
const expectPoint = (actual: Pt | null | undefined, x: number, y: number) => {
  expect(actual).not.toBeNull();
  expect(actual!.x).toBeCloseTo(x, 6);
  expect(actual!.y).toBeCloseTo(y, 6);
};

const get = (list: readonly SceneElement[], id: string) => list.find((el) => el.id === id)!;
const ends = (a: SceneElement) => {
  const points = toAbsolutePoints(a as LinearElement);
  return { start: points[0], end: points[points.length - 1] };
};

describe("isBindable", () => {
  it("is true for shapes and text, false for lines, arrows, pen strokes and deleted elements", () => {
    expect(isBindable(rect("r", 0, 0))).toBe(true);
    expect(isBindable(createElement("diamond", { x: 0, y: 0 }))).toBe(true);
    expect(isBindable(createElement("ellipse", { x: 0, y: 0 }))).toBe(true);
    expect(isBindable(createElement("text", { x: 0, y: 0 }))).toBe(true);
    expect(isBindable(createElement("arrow", { x: 0, y: 0 }))).toBe(false);
    expect(isBindable(createElement("line", { x: 0, y: 0 }))).toBe(false);
    expect(isBindable(createElement("pen", { x: 0, y: 0 }))).toBe(false);
    expect(isBindable(rect("r", 0, 0, { isDeleted: true }))).toBe(false);
  });
});

describe("findBindTarget", () => {
  const a = rect("a", 0, 0);
  const b = rect("b", 300, 0);

  it("finds the shape the point is inside, even when the shape has no fill", () => {
    expect(findBindTarget([a, b], { x: 50, y: 50 }, 6)?.id).toBe("a");
  });

  it("finds a shape when the point is just outside its outline, within the tolerance", () => {
    expect(findBindTarget([a, b], { x: 295, y: 50 }, 6)?.id).toBe("b");
    expect(findBindTarget([a, b], { x: 280, y: 50 }, 6)).toBeNull();
  });

  it("prefers the shape on top", () => {
    const top = rect("top", 20, 20);
    expect(findBindTarget([a, top], { x: 50, y: 50 }, 6)?.id).toBe("top");
  });

  it("can leave some shapes out, and never finds lines or deleted shapes", () => {
    const gone = rect("gone", 0, 0, { isDeleted: true });
    expect(findBindTarget([gone, a], { x: 50, y: 50 }, 6, ["a"])).toBeNull();
    expect(
      findBindTarget([arrow("l", { x: 0, y: 50 }, { x: 100, y: 50 })], { x: 50, y: 50 }, 6),
    ).toBeNull();
  });
});

describe("outlineEntry: where a line toward a shape's centre meets its outline", () => {
  it("finds the edge of a rectangle", () => {
    const r = rect("r", 100, 100); // centre (150, 150)
    expectPoint(outlineEntry(r, { x: 0, y: 150 }, 0), 100, 150);
  });

  it("stays a few units short of the outline when there is a gap", () => {
    const r = rect("r", 100, 100);
    expectPoint(outlineEntry(r, { x: 0, y: 150 }, 4), 96, 150);
  });

  it("finds the edge of an ellipse", () => {
    const e = createElement("ellipse", { id: "e", x: 0, y: 0, width: 200, height: 100 });
    const entry = outlineEntry(e, { x: -100, y: 50 }, 0);
    expect(entry?.x).toBeCloseTo(0);
    expect(entry?.y).toBeCloseTo(50);
    // from diagonally above: the point must lie on the ellipse
    const diagonal = outlineEntry(e, { x: 300, y: -100 }, 0)!;
    const onOutline = ((diagonal.x - 100) / 100) ** 2 + ((diagonal.y - 50) / 50) ** 2;
    expect(onOutline).toBeCloseTo(1);
  });

  it("finds the corner point of a diamond", () => {
    const d = createElement("diamond", { id: "d", x: 0, y: 0, width: 100, height: 100 });
    const entry = outlineEntry(d, { x: -50, y: 50 }, 0);
    expect(entry?.x).toBeCloseTo(0);
    expect(entry?.y).toBeCloseTo(50);
  });

  it("works for a rotated shape", () => {
    // 100 x 50, turned a quarter: it now spans x 25..75 and y -25..75
    const r = createElement("rectangle", {
      id: "r",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      angle: Math.PI / 2,
    });
    const entry = outlineEntry(r, { x: 50, y: -100 }, 0)!;
    expect(entry.x).toBeCloseTo(50);
    expect(entry.y).toBeCloseTo(-25);
  });

  it("is null when the point is inside the shape", () => {
    expect(outlineEntry(rect("r", 0, 0), { x: 30, y: 40 }, 0)).toBeNull();
  });

  it("is null when the point is exactly the centre", () => {
    expect(outlineEntry(rect("r", 0, 0), { x: 50, y: 50 }, 0)).toBeNull();
  });
});

describe("updateBoundArrows", () => {
  const a = rect("a", 0, 0);
  const b = rect("b", 300, 0);
  const bound = (from: Pt, to: Pt) =>
    arrow("arr", from, to, { startBinding: { elementId: "a" }, endBinding: { elementId: "b" } });

  it("makes both ends meet the outlines of their shapes, on the line between the two centres", () => {
    const moved = rect("b", 300, 200); // b has moved down: its centre is (350, 250)
    const list = [a, moved, bound({ x: 100, y: 50 }, { x: 300, y: 50 })];
    const next = applyPatches(list, updateBoundArrows(list, new Set(["b"]), 0));
    const { start, end } = ends(get(next, "arr"));
    expect(start.x).toBeCloseTo(100);
    expect(start.y).toBeCloseTo(250 / 3); // 83.33: where the line to (350, 250) leaves a
    expect(end.x).toBeCloseTo(300);
    expect(end.y).toBeCloseTo(50 + (200 * 250) / 300); // 216.67: where it enters b
  });

  it("only touches the arrows that are attached to a shape that changed", () => {
    const other = arrow(
      "other",
      { x: 100, y: 500 },
      { x: 300, y: 500 },
      {
        startBinding: { elementId: "x" },
        endBinding: { elementId: "y" },
      },
    );
    const list = [a, b, other, bound({ x: 100, y: 50 }, { x: 300, y: 50 })];
    const patches = updateBoundArrows(list, new Set(["a"]), 0);
    expect(patches.map((p) => p.id)).not.toContain("other");
  });

  it("looks at every bound arrow when no changed shapes are given", () => {
    const moved = rect("b", 300, 200);
    const list = [a, moved, bound({ x: 100, y: 50 }, { x: 300, y: 50 })];
    expect(updateBoundArrows(list, null, 0).map((p) => p.id)).toEqual(["arr"]);
  });

  it("leaves a free end where it is and aims the bound end at it", () => {
    const list = [
      a,
      arrow(
        "arr",
        { x: 100, y: 50 },
        { x: 250, y: 150 },
        {
          startBinding: { elementId: "a" },
        },
      ),
    ];
    const next = applyPatches(list, updateBoundArrows(list, new Set(["a"]), 0));
    const { start, end } = ends(get(next, "arr"));
    expect(end).toEqual({ x: 250, y: 150 });
    // the line from (250, 150) to the centre (50, 50) leaves the right edge of a at (100, 75)
    expect(start.x).toBeCloseTo(100);
    expect(start.y).toBeCloseTo(75);
  });

  it("changes nothing when the ends are already in the right place", () => {
    const list = [a, b, bound({ x: 100, y: 50 }, { x: 300, y: 50 })];
    expect(updateBoundArrows(list, new Set(["a", "b"]), 0)).toEqual([]);
  });

  it("lets go of a shape that was deleted, and keeps the arrow where it is", () => {
    const gone = rect("b", 300, 0, { isDeleted: true });
    const list = [a, gone, bound({ x: 100, y: 50 }, { x: 300, y: 50 })];
    const next = applyPatches(list, updateBoundArrows(list, new Set(["b"]), 0));
    const result = get(next, "arr") as LinearElement;
    expect(result.endBinding).toBeNull();
    expect(result.startBinding).toEqual({ elementId: "a" });
    expect(ends(result).end).toEqual({ x: 300, y: 50 });
  });

  it("works for an arrow that has itself been turned", () => {
    const turned = bound({ x: 100, y: 50 }, { x: 300, y: 50 });
    turned.angle = Math.PI; // upside down around its own centre (200, 50)
    const list = [a, b, turned];
    const next = applyPatches(list, updateBoundArrows(list, null, 0));
    const result = get(next, "arr") as LinearElement;
    expect(result.angle).toBe(0); // the points are stored in scene positions again
    const { start, end } = ends(result);
    expect(start.x).toBeCloseTo(100);
    expect(end.x).toBeCloseTo(300);
  });
});

describe("bindArrowEnds (a new arrow is let go)", () => {
  const a = rect("a", 0, 0);
  const b = rect("b", 300, 0);

  it("sticks both ends to the shapes they are on, and moves them onto the outlines", () => {
    const list = [a, b, arrow("arr", { x: 50, y: 50 }, { x: 350, y: 50 })];
    const next = applyPatches(list, bindArrowEnds(list, "arr", 6, 0));
    const result = get(next, "arr") as LinearElement;
    expect(result.startBinding).toEqual({ elementId: "a" });
    expect(result.endBinding).toEqual({ elementId: "b" });
    expectPoint(ends(result).start, 100, 50);
    expectPoint(ends(result).end, 300, 50);
  });

  it("sticks only the end that is on a shape", () => {
    const list = [a, b, arrow("arr", { x: 50, y: 50 }, { x: 200, y: 50 })];
    const next = applyPatches(list, bindArrowEnds(list, "arr", 6, 0));
    const result = get(next, "arr") as LinearElement;
    expect(result.startBinding).toEqual({ elementId: "a" });
    expect(result.endBinding).toBeNull();
    expect(ends(result).end).toEqual({ x: 200, y: 50 });
  });

  it("does not stick anywhere when both ends are on the same shape", () => {
    const list = [a, arrow("arr", { x: 20, y: 50 }, { x: 80, y: 50 })];
    expect(bindArrowEnds(list, "arr", 6, 0)).toEqual([]);
  });

  it("does nothing for an arrow that is not on any shape, or for an unknown id", () => {
    const list = [a, arrow("arr", { x: 150, y: 300 }, { x: 250, y: 300 })];
    expect(bindArrowEnds(list, "arr", 6, 0)).toEqual([]);
    expect(bindArrowEnds(list, "nope", 6, 0)).toEqual([]);
  });

  it("does not stick a plain line (only arrows connect shapes)", () => {
    const line = createElement("line", {
      id: "ln",
      ...normalizePoints([
        { x: 50, y: 50 },
        { x: 350, y: 50 },
      ]),
    });
    expect(bindArrowEnds([a, b, line], "ln", 6, 0)).toEqual([]);
  });
});

describe("detachArrows (an arrow is moved, resized or turned)", () => {
  const a = rect("a", 0, 0);
  const b = rect("b", 300, 0);
  const bound = () =>
    arrow(
      "arr",
      { x: 100, y: 50 },
      { x: 300, y: 50 },
      {
        startBinding: { elementId: "a" },
        endBinding: { elementId: "b" },
      },
    );

  it("lets go of shapes that are not moving along with the arrow", () => {
    const list = [a, b, bound()];
    const next = applyPatches(list, detachArrows(list, new Set(["arr"])));
    const result = get(next, "arr") as LinearElement;
    expect(result.startBinding).toBeNull();
    expect(result.endBinding).toBeNull();
  });

  it("keeps the shapes that move along with it", () => {
    const list = [a, b, bound()];
    const next = applyPatches(list, detachArrows(list, new Set(["arr", "a"])));
    const result = get(next, "arr") as LinearElement;
    expect(result.startBinding).toEqual({ elementId: "a" });
    expect(result.endBinding).toBeNull();
  });

  it("keeps everything when the arrow and both shapes move together", () => {
    const list = [a, b, bound()];
    expect(detachArrows(list, new Set(["arr", "a", "b"]))).toEqual([]);
  });

  it("ignores arrows that are not moving", () => {
    const list = [a, b, bound()];
    expect(detachArrows(list, new Set(["a"]))).toEqual([]);
  });
});
