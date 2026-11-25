import { describe, expect, it } from "vitest";
import { getCommonBounds, getElementBounds } from "./bounds";
import { createElement } from "./create";

const rect = (props: { x: number; y: number; width: number; height: number; angle?: number }) =>
  createElement("rectangle", props);

describe("getElementBounds", () => {
  it("is the element's own box when it is not rotated", () => {
    expect(getElementBounds(rect({ x: 10, y: 20, width: 100, height: 50 }))).toEqual({
      x: 10,
      y: 20,
      width: 100,
      height: 50,
    });
  });

  it("swaps width and height for a quarter turn, around the centre", () => {
    const box = getElementBounds(rect({ x: 0, y: 0, width: 100, height: 50, angle: Math.PI / 2 }));
    expect(box.x).toBeCloseTo(25);
    expect(box.y).toBeCloseTo(-25);
    expect(box.width).toBeCloseTo(50);
    expect(box.height).toBeCloseTo(100);
  });

  it("grows to fit a square turned by 45 degrees", () => {
    const box = getElementBounds(rect({ x: 0, y: 0, width: 100, height: 100, angle: Math.PI / 4 }));
    expect(box.width).toBeCloseTo(100 * Math.SQRT2);
    expect(box.height).toBeCloseTo(100 * Math.SQRT2);
    // still centred on (50, 50)
    expect(box.x + box.width / 2).toBeCloseTo(50);
    expect(box.y + box.height / 2).toBeCloseTo(50);
  });
});

describe("getCommonBounds", () => {
  it("is the box around all the elements", () => {
    const box = getCommonBounds([
      rect({ x: 0, y: 0, width: 10, height: 10 }),
      rect({ x: 100, y: 50, width: 20, height: 20 }),
    ]);
    expect(box).toEqual({ x: 0, y: 0, width: 120, height: 70 });
  });

  it("is null for no elements", () => {
    expect(getCommonBounds([])).toBeNull();
  });
});
