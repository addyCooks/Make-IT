import { describe, expect, it } from "vitest";
import { dragChanges, penChanges } from "./drawing";

describe("dragChanges (rectangle, diamond, ellipse)", () => {
  it("makes the box between the press point and the pointer", () => {
    for (const type of ["rectangle", "diamond", "ellipse"] as const) {
      expect(dragChanges(type, { x: 200, y: 150 }, { x: 400, y: 260 }, false)).toEqual({
        x: 200,
        y: 150,
        width: 200,
        height: 110,
      });
    }
  });

  it("works when dragging up and to the left", () => {
    expect(dragChanges("rectangle", { x: 400, y: 260 }, { x: 200, y: 150 }, false)).toEqual({
      x: 200,
      y: 150,
      width: 200,
      height: 110,
    });
  });

  it("makes a square or a circle with Shift", () => {
    expect(dragChanges("rectangle", { x: 200, y: 350 }, { x: 300, y: 380 }, true)).toEqual({
      x: 200,
      y: 350,
      width: 100,
      height: 100,
    });
    const circle = dragChanges("ellipse", { x: 0, y: 0 }, { x: -40, y: 25 }, true);
    expect(circle).toEqual({ x: -40, y: 0, width: 40, height: 40 });
  });
});

describe("dragChanges (line and arrow)", () => {
  it("makes two points from the press point to the pointer, relative to the box around them", () => {
    expect(dragChanges("line", { x: 10, y: 20 }, { x: 110, y: 70 }, false)).toEqual({
      x: 10,
      y: 20,
      width: 100,
      height: 50,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
    });
  });

  it("works when dragging up and to the left", () => {
    const changes = dragChanges("arrow", { x: 110, y: 70 }, { x: 10, y: 20 }, false);
    expect(changes).toMatchObject({ x: 10, y: 20, width: 100, height: 50 });
    expect((changes as { points: unknown }).points).toEqual([
      { x: 100, y: 50 },
      { x: 0, y: 0 },
    ]);
  });

  it("snaps to the nearest 15 degrees with Shift, keeping the length", () => {
    // 200 right and 20 down is about 5.7 degrees: it snaps to 0, a flat line
    const changes = dragChanges("line", { x: 500, y: 400 }, { x: 700, y: 420 }, true) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    expect(changes.x).toBe(500);
    expect(changes.y).toBeCloseTo(400, 9);
    expect(changes.height).toBeCloseTo(0, 9);
    expect(changes.width).toBeCloseTo(Math.hypot(200, 20), 9);
  });

  it("snaps a roughly diagonal drag to exactly 45 degrees with Shift", () => {
    const changes = dragChanges("arrow", { x: 0, y: 0 }, { x: 100, y: 96 }, true) as {
      width: number;
      height: number;
    };
    expect(changes.width).toBeCloseTo(changes.height, 9);
  });

  it("does not snap without Shift", () => {
    const changes = dragChanges("line", { x: 0, y: 0 }, { x: 200, y: 20 }, false) as {
      height: number;
    };
    expect(changes.height).toBe(20);
  });
});

describe("penChanges", () => {
  it("puts the box around the stroke and keeps the points relative to it", () => {
    expect(
      penChanges([
        { x: 50, y: 60 },
        { x: 70, y: 40 },
        { x: 90, y: 80 },
      ]),
    ).toEqual({
      x: 50,
      y: 40,
      width: 40,
      height: 40,
      points: [
        { x: 0, y: 20 },
        { x: 20, y: 0 },
        { x: 40, y: 40 },
      ],
    });
  });

  it("makes a dot from a single point", () => {
    expect(penChanges([{ x: 7, y: 8 }])).toEqual({
      x: 7,
      y: 8,
      width: 0,
      height: 0,
      points: [{ x: 0, y: 0 }],
    });
  });
});
