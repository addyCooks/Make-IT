import { describe, expect, it } from "vitest";
import { boundsOfPoints, boxFromDrag, diamondCorners, rectCorners } from "./box";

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
