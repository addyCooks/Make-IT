import { describe, expect, it } from "vitest";
import { createElement } from "./create";
import { validateElement } from "./validate";

const rect = createElement("rectangle", { id: "r", x: 10, y: 20, width: 30, height: 40 });
const line = createElement("line", {
  id: "l",
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  points: [
    { x: 0, y: 0 },
    { x: 10, y: 10 },
  ],
});
const arrow = createElement("arrow", {
  id: "a",
  x: 0,
  y: 0,
  width: 10,
  height: 0,
  points: [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
  ],
  startBinding: { elementId: "r" },
});
const text = createElement("text", { id: "t", x: 0, y: 0, width: 40, height: 25, text: "hi" });

/** The reason the element was refused. */
const reasonFor = (value: unknown) => {
  const result = validateElement(value);
  return result.ok ? null : result.reason;
};

describe("validateElement", () => {
  it("accepts every kind of element and gives back an equal copy", () => {
    for (const element of [rect, line, arrow, text]) {
      const result = validateElement(JSON.parse(JSON.stringify(element)));
      expect(result.ok).toBe(true);
      expect(result.ok && result.element).toEqual(element);
    }
  });

  it("fills in the settings that are missing", () => {
    const result = validateElement({ id: "m", type: "ellipse", x: 1, y: 2, width: 3, height: 4 });
    expect(result.ok && result.element).toMatchObject({
      id: "m",
      type: "ellipse",
      strokeColor: "#1e1e1e",
      opacity: 100,
      angle: 0,
      groupIds: [],
      isDeleted: false,
      version: 1,
    });
  });

  it("keeps isDeleted as it is (the caller decides what to do with deleted elements)", () => {
    const result = validateElement({ ...rect, isDeleted: true });
    expect(result.ok && result.element.isDeleted).toBe(true);
  });

  describe("says what is wrong", () => {
    it("for something that is not an object", () => {
      for (const bad of [5, "x", null, undefined, [1, 2]]) {
        expect(reasonFor(bad)).toMatch(/not an element/i);
      }
    });

    it("for a missing or empty id", () => {
      expect(reasonFor({ ...rect, id: undefined })).toMatch(/id/);
      expect(reasonFor({ ...rect, id: "" })).toMatch(/id/);
      expect(reasonFor({ ...rect, id: 7 })).toMatch(/id/);
    });

    it("for an unknown kind of element, naming it", () => {
      expect(reasonFor({ ...rect, type: "sparkle" })).toMatch(/sparkle/);
      expect(reasonFor({ ...rect, type: 4 })).toMatch(/type/);
    });

    it("for a position or size that is not a number, naming the field", () => {
      expect(reasonFor({ ...rect, x: "ten" })).toMatch(/\bx\b/);
      expect(reasonFor({ ...rect, height: null })).toMatch(/height/);
      expect(reasonFor({ ...rect, width: Number.NaN })).toMatch(/width/);
      expect(reasonFor({ ...rect, y: Number.POSITIVE_INFINITY })).toMatch(/\by\b/);
    });

    it("for other numbers, strings and yes/no fields of the wrong kind", () => {
      expect(reasonFor({ ...rect, opacity: "half" })).toMatch(/opacity/);
      expect(reasonFor({ ...rect, strokeColor: 5 })).toMatch(/strokeColor/);
      expect(reasonFor({ ...rect, isDeleted: "no" })).toMatch(/isDeleted/);
      expect(reasonFor({ ...text, text: 42 })).toMatch(/text/);
    });

    it("for a choice that is not one of the allowed words", () => {
      expect(reasonFor({ ...rect, fillStyle: "sparkly" })).toMatch(/fillStyle/);
      expect(reasonFor({ ...text, fontFamily: "Comic Sans" })).toMatch(/fontFamily/);
      expect(reasonFor({ ...rect, edges: "wavy" })).toMatch(/edges/);
    });

    it("for broken group ids and points", () => {
      expect(reasonFor({ ...rect, groupIds: "g" })).toMatch(/groupIds/);
      expect(reasonFor({ ...rect, groupIds: [1] })).toMatch(/groupIds/);
      expect(reasonFor({ ...line, points: "nope" })).toMatch(/points/);
      expect(reasonFor({ ...line, points: [{ x: 1 }] })).toMatch(/points/);
    });

    it("for a broken binding", () => {
      expect(reasonFor({ ...arrow, startBinding: { elementId: 3 } })).toMatch(/startBinding/);
      expect(reasonFor({ ...arrow, endBinding: "r" })).toMatch(/endBinding/);
    });
  });
});
