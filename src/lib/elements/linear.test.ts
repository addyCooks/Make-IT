import { describe, expect, it } from "vitest";
import { createElement } from "./create";
import { normalizePoints, toAbsolutePoints } from "./linear";
import { isDegenerate } from "./validity";

describe("normalizePoints", () => {
  it("puts the element at the top-left of its points and makes the points relative", () => {
    expect(
      normalizePoints([
        { x: 10, y: 20 },
        { x: 30, y: 5 },
      ]),
    ).toEqual({
      x: 10,
      y: 5,
      width: 20,
      height: 15,
      points: [
        { x: 0, y: 15 },
        { x: 20, y: 0 },
      ],
    });
  });

  it("handles a single point", () => {
    expect(normalizePoints([{ x: 4, y: 6 }])).toEqual({
      x: 4,
      y: 6,
      width: 0,
      height: 0,
      points: [{ x: 0, y: 0 }],
    });
  });

  it("handles negative scene coordinates", () => {
    const result = normalizePoints([
      { x: -50, y: -50 },
      { x: -10, y: -80 },
    ]);
    expect(result).toMatchObject({ x: -50, y: -80, width: 40, height: 30 });
  });
});

describe("toAbsolutePoints", () => {
  it("gives the points back in scene coordinates", () => {
    const absolute = [
      { x: 10, y: 20 },
      { x: 30, y: 5 },
      { x: 18, y: 40 },
    ];
    const el = createElement("line", { ...normalizePoints(absolute) });
    expect(toAbsolutePoints(el)).toEqual(absolute);
  });

  it("does not change the element", () => {
    const el = createElement("pen", { x: 5, y: 5, points: [{ x: 1, y: 1 }] });
    toAbsolutePoints(el);
    expect(el.points).toEqual([{ x: 1, y: 1 }]);
  });
});

describe("isDegenerate (too small to keep)", () => {
  it("drops a shape that was only clicked, not dragged", () => {
    expect(isDegenerate(createElement("rectangle", { x: 0, y: 0 }))).toBe(true);
    expect(isDegenerate(createElement("ellipse", { x: 0, y: 0, width: 1, height: 1 }))).toBe(true);
  });

  it("keeps a shape with a real size", () => {
    expect(isDegenerate(createElement("rectangle", { x: 0, y: 0, width: 30, height: 20 }))).toBe(
      false,
    );
  });

  it("keeps a very flat shape as long as one side is long enough", () => {
    expect(isDegenerate(createElement("diamond", { x: 0, y: 0, width: 80, height: 0 }))).toBe(
      false,
    );
  });

  it("drops a line or arrow with no length", () => {
    expect(isDegenerate(createElement("line", { x: 0, y: 0, points: [{ x: 0, y: 0 }] }))).toBe(
      true,
    );
    const flat = createElement("arrow", { x: 0, y: 0, width: 0, height: 0, points: [] });
    expect(isDegenerate(flat)).toBe(true);
  });

  it("keeps a line that has length", () => {
    const line = createElement("line", { x: 0, y: 0, width: 40, height: 0 });
    expect(isDegenerate(line)).toBe(false);
  });

  it("keeps a pen dot (a single point) but drops a pen stroke with no points", () => {
    expect(isDegenerate(createElement("pen", { x: 0, y: 0, points: [{ x: 0, y: 0 }] }))).toBe(
      false,
    );
    expect(isDegenerate(createElement("pen", { x: 0, y: 0, points: [] }))).toBe(true);
  });

  it("drops text that is empty or only spaces and keeps real text", () => {
    expect(isDegenerate(createElement("text", { x: 0, y: 0, text: "" }))).toBe(true);
    expect(isDegenerate(createElement("text", { x: 0, y: 0, text: " \n  " }))).toBe(true);
    expect(isDegenerate(createElement("text", { x: 0, y: 0, text: "hi" }))).toBe(false);
  });
});
