import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  LOADER_PATH,
  LOADER_VIEW_BOX,
  loaderHeight,
  loaderPixels,
  shouldAnimate,
  stillFrame,
} from "./loader";

describe("loaderPixels", () => {
  it("gives each size its own width, small to large", () => {
    expect(loaderPixels("sm")).toBeLessThan(loaderPixels("md"));
    expect(loaderPixels("md")).toBeLessThan(loaderPixels("lg"));
  });

  it("is wide enough to see the moving shapes at the small size, and not huge at the large one", () => {
    // the shapes cover about a seventh of the width, so the small size needs about 100 pixels for them to be readable
    expect(loaderPixels("sm")).toBeGreaterThanOrEqual(100);
    expect(loaderPixels("lg")).toBeLessThanOrEqual(400);
  });
});

describe("loaderHeight", () => {
  it("is in proportion to the part of the drawing that is shown, and so lower than the width", () => {
    const [, , width, height] = LOADER_VIEW_BOX.split(" ").map(Number);
    for (const size of ["sm", "md", "lg"] as const) {
      expect(loaderHeight(size)).toBeLessThan(loaderPixels(size));
      expect(loaderHeight(size)).toBeCloseTo((loaderPixels(size) * height) / width, 0);
    }
  });
});

describe("shouldAnimate", () => {
  it("plays the animation by default", () => {
    expect(shouldAnimate(false)).toBe(true);
  });

  it("stands still for somebody who asked their device for less motion", () => {
    expect(shouldAnimate(true)).toBe(false);
  });
});

describe("stillFrame", () => {
  it("picks a whole frame inside the animation", () => {
    for (const total of [2, 10, 122, 500]) {
      const frame = stillFrame(total);
      expect(Number.isInteger(frame)).toBe(true);
      expect(frame).toBeGreaterThanOrEqual(0);
      expect(frame).toBeLessThan(total);
    }
  });

  it("copes with an animation of no length", () => {
    expect(stillFrame(0)).toBe(0);
    expect(stillFrame(1)).toBe(0);
    expect(stillFrame(Number.NaN)).toBe(0);
  });
});

describe("the loader file", () => {
  const file = path.join(process.cwd(), "public", "loader.json");

  it("is served from the website's own public folder", () => {
    expect(LOADER_PATH).toBe("/loader.json");
    expect(LOADER_PATH.startsWith("/")).toBe(true);
  });

  it("is a Lottie animation the player can read", () => {
    const animation = JSON.parse(readFileSync(file, "utf8")) as {
      v: string;
      fr: number;
      ip: number;
      op: number;
      w: number;
      h: number;
      layers: unknown[];
    };
    expect(typeof animation.v).toBe("string");
    expect(animation.fr).toBeGreaterThan(0);
    expect(animation.op).toBeGreaterThan(animation.ip);
    expect(animation.w).toBeGreaterThan(0);
    expect(animation.h).toBeGreaterThan(0);
    expect(animation.layers.length).toBeGreaterThan(0);
  });

  it("is shown through a window that lies inside its drawing", () => {
    const animation = JSON.parse(readFileSync(file, "utf8")) as { w: number; h: number };
    const [x, y, width, height] = LOADER_VIEW_BOX.split(" ").map(Number);
    expect([x, y, width, height].every(Number.isFinite)).toBe(true);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    expect(x + width).toBeLessThanOrEqual(animation.w);
    expect(y + height).toBeLessThanOrEqual(animation.h);
  });
});
