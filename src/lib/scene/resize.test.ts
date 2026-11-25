import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { applyPatches } from "./patch";
import { MIN_ELEMENT_SIZE, resizeElements } from "./resize";

const plain = { keepRatio: false, fromCenter: false, pad: 0 };

const rect = (props: Partial<SceneElement> & { x: number; y: number }) =>
  createElement("rectangle", { id: "r", width: 200, height: 100, ...props });

/** Resizes and returns the elements as they would be afterwards. */
function resized(
  elements: SceneElement[],
  handle: Parameters<typeof resizeElements>[1],
  pointer: { x: number; y: number },
  options = plain,
) {
  return applyPatches(elements, resizeElements(elements, handle, pointer, options));
}

describe("resizeElements: one element, not turned", () => {
  const r = rect({ x: 100, y: 100 }); // spans 100..300 by 100..200

  it("a corner handle moves its corner and keeps the opposite corner where it is", () => {
    expect(resized([r], "se", { x: 400, y: 250 })[0]).toMatchObject({
      x: 100,
      y: 100,
      width: 300,
      height: 150,
    });
    expect(resized([r], "nw", { x: 50, y: 60 })[0]).toMatchObject({
      x: 50,
      y: 60,
      width: 250,
      height: 140,
    });
    expect(resized([r], "ne", { x: 350, y: 80 })[0]).toMatchObject({
      x: 100,
      y: 80,
      width: 250,
      height: 120,
    });
    expect(resized([r], "sw", { x: 80, y: 260 })[0]).toMatchObject({
      x: 80,
      y: 100,
      width: 220,
      height: 160,
    });
  });

  it("a side handle only changes that side", () => {
    expect(resized([r], "e", { x: 350, y: 999 })[0]).toMatchObject({
      x: 100,
      y: 100,
      width: 250,
      height: 100,
    });
    expect(resized([r], "n", { x: -999, y: 50 })[0]).toMatchObject({
      x: 100,
      y: 50,
      width: 200,
      height: 150,
    });
    expect(resized([r], "w", { x: 60, y: 0 })[0]).toMatchObject({ x: 60, width: 240, height: 100 });
    expect(resized([r], "s", { x: 0, y: 260 })[0]).toMatchObject({ y: 100, height: 160 });
  });

  it("makes no change when the pointer is where the handle already is", () => {
    const list = [r];
    expect(resized(list, "se", { x: 300, y: 200 })).toBe(list);
  });

  it("takes the handle's padding into account: the pointer is on the handle, not on the edge", () => {
    const next = resized([r], "se", { x: 410, y: 210 }, { ...plain, pad: 10 });
    expect(next[0]).toMatchObject({ x: 100, y: 100, width: 300, height: 100 });
  });

  it("never gets smaller than the minimum size, and does not flip over", () => {
    const next = resized([r], "se", { x: 0, y: 0 });
    expect(next[0]).toMatchObject({
      x: 100,
      y: 100,
      width: MIN_ELEMENT_SIZE,
      height: MIN_ELEMENT_SIZE,
    });
  });

  describe("Shift: keep the proportions", () => {
    it("a corner uses the bigger change in both directions", () => {
      const next = resized([r], "se", { x: 500, y: 150 }, { ...plain, keepRatio: true });
      expect(next[0]).toMatchObject({ x: 100, y: 100, width: 400, height: 200 });
    });

    it("a side handle also scales the other direction, around the middle", () => {
      const next = resized([r], "e", { x: 400, y: 0 }, { ...plain, keepRatio: true });
      // 1.5 times as wide, so 1.5 times as high, growing equally up and down from y = 150
      expect(next[0]).toMatchObject({ x: 100, y: 75, width: 300, height: 150 });
    });
  });

  describe("Alt: resize from the centre", () => {
    it("grows on both sides at once", () => {
      const next = resized([r], "se", { x: 400, y: 250 }, { ...plain, fromCenter: true });
      expect(next[0]).toMatchObject({ x: 0, y: 50, width: 400, height: 200 });
    });

    it("works together with Shift", () => {
      const next = resized(
        [r],
        "se",
        { x: 400, y: 160 },
        { ...plain, fromCenter: true, keepRatio: true },
      );
      // the centre is (200, 150); width 400 is twice the original, so height doubles too
      expect(next[0]).toMatchObject({ x: 0, y: 50, width: 400, height: 200 });
    });
  });
});

describe("resizeElements: one element that is turned", () => {
  it("resizes along the element's own sides and keeps the opposite side where it is on screen", () => {
    // 100 x 50, turned a quarter turn clockwise: its own "east" side now points down the screen
    const turned = createElement("rectangle", {
      id: "t",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      angle: Math.PI / 2,
    });
    const [next] = resized([turned], "e", { x: 50, y: 125 });
    expect(next.width).toBeCloseTo(150);
    expect(next.height).toBeCloseTo(50);
    expect(next.x).toBeCloseTo(-25);
    expect(next.y).toBeCloseTo(25);
    expect(next.angle).toBe(Math.PI / 2); // the turn is not touched
  });
});

describe("resizeElements: lines, pen strokes and text", () => {
  it("stretches the points of a line together with its box", () => {
    const line = createElement("line", {
      id: "l",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      points: [
        { x: 0, y: 0 },
        { x: 50, y: 25 },
        { x: 100, y: 50 },
      ],
    });
    const [next] = resized([line], "se", { x: 200, y: 150 });
    expect(next).toMatchObject({ width: 200, height: 150 });
    expect((next as typeof line).points).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 75 },
      { x: 200, y: 150 },
    ]);
  });

  it("leaves a direction alone when the element has no size in it (a flat line)", () => {
    const flat = createElement("line", {
      id: "f",
      x: 0,
      y: 0,
      width: 100,
      height: 0,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    });
    const [next] = resized([flat], "se", { x: 300, y: 80 });
    expect(next).toMatchObject({ width: 300, height: 0 });
    expect((next as typeof flat).points[1]).toEqual({ x: 300, y: 0 });
  });

  it("scales the font size of text, and always keeps its proportions", () => {
    const text = createElement("text", {
      id: "t",
      x: 0,
      y: 0,
      width: 100,
      height: 25,
      text: "hello",
      fontSize: 20,
    });
    const [next] = resized([text], "se", { x: 200, y: 25 });
    expect(next).toMatchObject({ width: 200, height: 50, fontSize: 40 });
  });
});

describe("resizeElements: several elements", () => {
  const a = rect({ id: "a", x: 0, y: 0, width: 100, height: 100 });
  const b = rect({ id: "b", x: 100, y: 0, width: 100, height: 100 });

  it("scales every element and the space between them", () => {
    const next = resized([a, b], "se", { x: 400, y: 200 });
    expect(next[0]).toMatchObject({ x: 0, y: 0, width: 200, height: 200 });
    expect(next[1]).toMatchObject({ x: 200, y: 0, width: 200, height: 200 });
  });

  it("a side handle only scales in that direction", () => {
    const next = resized([a, b], "e", { x: 400, y: 0 });
    expect(next[0]).toMatchObject({ x: 0, width: 200, height: 100 });
    expect(next[1]).toMatchObject({ x: 200, width: 200, height: 100 });
  });

  it("keeps the line width of everything (only sizes and positions change)", () => {
    const next = resized([a, b], "se", { x: 400, y: 200 });
    expect(next[0].strokeWidth).toBe(a.strokeWidth);
  });
});
