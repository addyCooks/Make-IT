import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { applyPatches } from "./patch";
import { arrowKeyDelta, moveElements } from "./move";

describe("moveElements", () => {
  const a = createElement("rectangle", { id: "a", x: 10, y: 20, width: 50, height: 30 });
  const b = createElement("ellipse", { id: "b", x: -5, y: 0, width: 10, height: 10 });

  it("moves every element by the same amount", () => {
    const next = applyPatches([a, b], moveElements([a, b], 15, -4));
    expect(next[0]).toMatchObject({ x: 25, y: 16, width: 50, height: 30 });
    expect(next[1]).toMatchObject({ x: 10, y: -4, width: 10, height: 10 });
  });

  it("works from the elements it is given, so a drag can start over from where it began", () => {
    const first = moveElements([a], 100, 100);
    const second = moveElements([a], 3, 4);
    expect(first[0].changes).toEqual({ x: 110, y: 120 });
    expect(second[0].changes).toEqual({ x: 13, y: 24 });
  });

  it("keeps the points of a line where they are in the element (they are relative)", () => {
    const line = createElement("line", {
      id: "l",
      x: 0,
      y: 0,
      width: 20,
      height: 10,
      points: [
        { x: 0, y: 0 },
        { x: 20, y: 10 },
      ],
    });
    const [patch] = moveElements([line], 5, 5);
    expect(patch.changes).toEqual({ x: 5, y: 5 });
  });

  it("gives no patches for a move of zero", () => {
    expect(moveElements([a], 0, 0)).toEqual([]);
  });
});

describe("arrowKeyDelta", () => {
  it("moves one unit with an arrow key", () => {
    expect(arrowKeyDelta("ArrowLeft", false)).toEqual({ x: -1, y: 0 });
    expect(arrowKeyDelta("ArrowRight", false)).toEqual({ x: 1, y: 0 });
    expect(arrowKeyDelta("ArrowUp", false)).toEqual({ x: 0, y: -1 });
    expect(arrowKeyDelta("ArrowDown", false)).toEqual({ x: 0, y: 1 });
  });

  it("moves ten units with Shift", () => {
    expect(arrowKeyDelta("ArrowLeft", true)).toEqual({ x: -10, y: 0 });
    expect(arrowKeyDelta("ArrowDown", true)).toEqual({ x: 0, y: 10 });
  });

  it("is null for any other key", () => {
    expect(arrowKeyDelta("a", false)).toBeNull();
    expect(arrowKeyDelta("Enter", true)).toBeNull();
  });
});
