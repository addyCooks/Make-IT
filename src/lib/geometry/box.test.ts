import { describe, expect, it } from "vitest";
import {
  boundsOfPoints,
  boxCenter,
  boxContainsBox,
  boxFromDrag,
  boxesOverlap,
  diamondCorners,
  rectCorners,
  unionBoxes,
} from "./box";

describe("boxCenter", () => {
  it("is the middle of the box", () => {
    expect(boxCenter({ x: 10, y: 20, width: 100, height: 40 })).toEqual({ x: 60, y: 40 });
  });
});

describe("boxContainsBox", () => {
  const outer = { x: 0, y: 0, width: 100, height: 100 };

  it("is true when the inner box is completely inside", () => {
    expect(boxContainsBox(outer, { x: 10, y: 10, width: 20, height: 20 })).toBe(true);
  });

  it("counts a box that touches the edge as inside", () => {
    expect(boxContainsBox(outer, outer)).toBe(true);
  });

  it("is false when the inner box sticks out on any side", () => {
    expect(boxContainsBox(outer, { x: 90, y: 10, width: 20, height: 20 })).toBe(false);
    expect(boxContainsBox(outer, { x: -1, y: 10, width: 20, height: 20 })).toBe(false);
    expect(boxContainsBox(outer, { x: 10, y: 95, width: 20, height: 20 })).toBe(false);
    expect(boxContainsBox(outer, { x: 10, y: -5, width: 20, height: 20 })).toBe(false);
  });
});

describe("boxesOverlap", () => {
  const a = { x: 0, y: 0, width: 100, height: 100 };

  it("is true when the boxes share some area", () => {
    expect(boxesOverlap(a, { x: 50, y: 50, width: 100, height: 100 })).toBe(true);
  });

  it("is true when one box is inside the other", () => {
    expect(boxesOverlap(a, { x: 10, y: 10, width: 5, height: 5 })).toBe(true);
  });

  it("is false when the boxes are apart", () => {
    expect(boxesOverlap(a, { x: 200, y: 0, width: 10, height: 10 })).toBe(false);
    expect(boxesOverlap(a, { x: 0, y: -50, width: 10, height: 10 })).toBe(false);
  });
});

describe("unionBoxes", () => {
  it("is the smallest box around all of them", () => {
    expect(
      unionBoxes([
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 50, y: -20, width: 10, height: 30 },
      ]),
    ).toEqual({ x: 0, y: -20, width: 60, height: 30 });
  });

  it("is null when there are no boxes", () => {
    expect(unionBoxes([])).toBeNull();
  });
});

describe("rectCorners / diamondCorners", () => {
  const box = { x: 100, y: 50, width: 200, height: 80 };

  it("lists the corners of a rectangle clockwise from the top-left", () => {
    expect(rectCorners(box)).toEqual([
      { x: 100, y: 50 },
      { x: 300, y: 50 },
      { x: 300, y: 130 },
      { x: 100, y: 130 },
    ]);
  });

  it("lists the corners of a diamond: the middle of each side of the box, from the top", () => {
    expect(diamondCorners(box)).toEqual([
      { x: 200, y: 50 },
      { x: 300, y: 90 },
      { x: 200, y: 130 },
      { x: 100, y: 90 },
    ]);
  });
});

describe("boundsOfPoints", () => {
  it("returns the smallest box around the points", () => {
    expect(
      boundsOfPoints([
        { x: 1, y: 2 },
        { x: 5, y: -1 },
        { x: 3, y: 4 },
      ]),
    ).toEqual({ x: 1, y: -1, width: 4, height: 5 });
  });

  it("gives a zero-size box for a single point", () => {
    expect(boundsOfPoints([{ x: 7, y: 8 }])).toEqual({ x: 7, y: 8, width: 0, height: 0 });
  });

  it("gives an empty box at the origin for no points", () => {
    expect(boundsOfPoints([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});

describe("boxFromDrag", () => {
  it("makes a box between the start and the pointer", () => {
    expect(boxFromDrag({ x: 10, y: 10 }, { x: 40, y: 30 }, false)).toEqual({
      x: 10,
      y: 10,
      width: 30,
      height: 20,
    });
  });

  it("still gives a positive size when dragging up and to the left", () => {
    expect(boxFromDrag({ x: 10, y: 10 }, { x: 4, y: -5 }, false)).toEqual({
      x: 4,
      y: -5,
      width: 6,
      height: 15,
    });
  });

  it("gives a zero-size box when the pointer has not moved", () => {
    expect(boxFromDrag({ x: 5, y: 5 }, { x: 5, y: 5 }, false)).toEqual({
      x: 5,
      y: 5,
      width: 0,
      height: 0,
    });
  });

  describe("with Shift (keep proportions)", () => {
    it("makes a square using the longer side", () => {
      expect(boxFromDrag({ x: 0, y: 0 }, { x: 30, y: 10 }, true)).toEqual({
        x: 0,
        y: 0,
        width: 30,
        height: 30,
      });
    });

    it("grows the square in the direction of the drag (left)", () => {
      expect(boxFromDrag({ x: 0, y: 0 }, { x: -30, y: 10 }, true)).toEqual({
        x: -30,
        y: 0,
        width: 30,
        height: 30,
      });
    });

    it("grows the square in the direction of the drag (up)", () => {
      expect(boxFromDrag({ x: 0, y: 0 }, { x: 10, y: -40 }, true)).toEqual({
        x: 0,
        y: -40,
        width: 40,
        height: 40,
      });
    });

    it("keeps the start corner fixed", () => {
      const box = boxFromDrag({ x: 100, y: 50 }, { x: 80, y: 90 }, true);
      expect(box).toEqual({ x: 60, y: 50, width: 40, height: 40 });
    });
  });
});
