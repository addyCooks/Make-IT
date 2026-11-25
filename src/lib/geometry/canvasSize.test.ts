import { describe, expect, it } from "vitest";
import { getCanvasPixelSize } from "./canvasSize";

describe("getCanvasPixelSize", () => {
  it("uses one pixel per CSS pixel on a normal screen", () => {
    expect(getCanvasPixelSize(800, 600, 1)).toEqual({ width: 800, height: 600, scale: 1 });
  });

  it("doubles the pixels on a 2x (retina) screen so lines stay sharp", () => {
    expect(getCanvasPixelSize(800, 600, 2)).toEqual({ width: 1600, height: 1200, scale: 2 });
  });

  it("rounds to whole pixels for fractional ratios and sizes", () => {
    expect(getCanvasPixelSize(1001, 501, 1.25)).toEqual({ width: 1251, height: 626, scale: 1.25 });
    expect(getCanvasPixelSize(800.4, 600.6, 1.5)).toEqual({ width: 1201, height: 901, scale: 1.5 });
  });

  it("treats a pixel ratio that is not a positive number as 1", () => {
    for (const bad of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(getCanvasPixelSize(300, 200, bad)).toEqual({ width: 300, height: 200, scale: 1 });
    }
  });

  it("never returns a canvas smaller than 1x1 pixel", () => {
    expect(getCanvasPixelSize(0, 0, 2)).toEqual({ width: 1, height: 1, scale: 2 });
    expect(getCanvasPixelSize(-10, Number.NaN, 1)).toEqual({ width: 1, height: 1, scale: 1 });
  });
});
