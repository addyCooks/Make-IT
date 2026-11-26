import { describe, expect, it } from "vitest";
import { createElement, updateElement } from "./create";
import type { ElementType } from "./types";

const ALL_TYPES: ElementType[] = [
  "rectangle",
  "diamond",
  "ellipse",
  "line",
  "arrow",
  "pen",
  "text",
];

describe("createElement", () => {
  it("fills in every field the architecture requires", () => {
    const el = createElement("rectangle", { x: 10, y: 20 });
    expect(el).toMatchObject({
      type: "rectangle",
      x: 10,
      y: 20,
      width: 0,
      height: 0,
      angle: 0,
      version: 1,
      isDeleted: false,
      groupIds: [],
    });
    expect(typeof el.id).toBe("string");
    expect(el.id.length).toBeGreaterThan(0);
  });

  it("gives every element type its own type and the base fields", () => {
    for (const type of ALL_TYPES) {
      const el = createElement(type, { x: 1, y: 2 });
      expect(el.type).toBe(type);
      expect(el.version).toBe(1);
      expect(el.isDeleted).toBe(false);
      expect(el.groupIds).toEqual([]);
      expect(el.angle).toBe(0);
    }
  });

  it("uses the default style: dark stroke, no background, medium width, artist roughness", () => {
    const el = createElement("ellipse", { x: 0, y: 0 });
    expect(el).toMatchObject({
      strokeColor: "#1e1e1e",
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
    });
  });

  it("rounds the corners of rectangles and diamonds by default", () => {
    expect(createElement("rectangle", { x: 0, y: 0 }).edges).toBe("round");
    expect(createElement("diamond", { x: 0, y: 0 }).edges).toBe("round");
    expect(createElement("line", { x: 0, y: 0 }).edges).toBe("sharp");
  });

  it("gives each element a different id", () => {
    const ids = new Set(Array.from({ length: 50 }, () => createElement("line", { x: 0, y: 0 }).id));
    expect(ids.size).toBe(50);
  });

  it("gives each element a whole-number seed, so its hand-drawn wobble stays the same", () => {
    const el = createElement("rectangle", { x: 0, y: 0 });
    expect(Number.isInteger(el.seed)).toBe(true);
    expect(el.seed).toBeGreaterThanOrEqual(0);
    expect(el.seed).toBeLessThan(2 ** 31);
  });

  it("lets the caller override any field", () => {
    const el = createElement("rectangle", {
      x: 5,
      y: 6,
      width: 100,
      height: 50,
      strokeColor: "#ff0000",
      backgroundColor: "#00ff00",
      id: "my-id",
      seed: 42,
    });
    expect(el).toMatchObject({
      x: 5,
      y: 6,
      width: 100,
      height: 50,
      strokeColor: "#ff0000",
      backgroundColor: "#00ff00",
      id: "my-id",
      seed: 42,
    });
  });

  it("gives lines and arrows a list of points, and only arrows an arrowhead at the end", () => {
    const line = createElement("line", { x: 0, y: 0 });
    expect(line.points).toEqual([]);
    expect(line.startArrowhead).toBeNull();
    expect(line.endArrowhead).toBeNull();

    const arrow = createElement("arrow", { x: 0, y: 0 });
    expect(arrow.points).toEqual([]);
    expect(arrow.startArrowhead).toBeNull();
    expect(arrow.endArrowhead).toBe("arrow");
  });

  it("starts lines and arrows without being attached to any shape", () => {
    for (const type of ["line", "arrow"] as const) {
      const linear = createElement(type, { x: 0, y: 0 });
      expect(linear.startBinding).toBeNull();
      expect(linear.endBinding).toBeNull();
    }
  });

  it("gives pen strokes a list of points", () => {
    expect(createElement("pen", { x: 0, y: 0 }).points).toEqual([]);
  });

  it("gives text its own fields", () => {
    const text = createElement("text", { x: 0, y: 0 });
    expect(text).toMatchObject({
      text: "",
      fontSize: 20,
      fontFamily: "hand",
      textAlign: "left",
      lineHeight: 1.25,
    });
  });

  it("does not share the same points or groupIds array between elements", () => {
    const a = createElement("line", { x: 0, y: 0 });
    const b = createElement("line", { x: 0, y: 0 });
    expect(a.points).not.toBe(b.points);
    expect(a.groupIds).not.toBe(b.groupIds);
  });

  it("produces plain data that survives a JSON round trip", () => {
    const el = createElement("arrow", {
      x: 3,
      y: 4,
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 5 },
      ],
    });
    expect(JSON.parse(JSON.stringify(el))).toEqual(el);
  });
});

describe("updateElement", () => {
  it("returns a new element with the changes and a higher version", () => {
    const original = createElement("rectangle", { x: 0, y: 0, width: 10, height: 10 });
    const updated = updateElement(original, { width: 50 });
    expect(updated.width).toBe(50);
    expect(updated.height).toBe(10);
    expect(updated.version).toBe(2);
    expect(updated.id).toBe(original.id);
  });

  it("does not change the original", () => {
    const original = createElement("rectangle", { x: 0, y: 0, width: 10, height: 10 });
    updateElement(original, { width: 50 });
    expect(original.width).toBe(10);
    expect(original.version).toBe(1);
  });

  it("returns the very same element when nothing actually changes", () => {
    const original = createElement("rectangle", { x: 1, y: 2, width: 10, height: 10 });
    expect(updateElement(original, { width: 10, x: 1 })).toBe(original);
    expect(updateElement(original, {})).toBe(original);
  });

  it("bumps the version once even when several fields change", () => {
    const original = createElement("rectangle", { x: 0, y: 0 });
    const updated = updateElement(original, { x: 5, y: 5, strokeColor: "#fff" });
    expect(updated.version).toBe(2);
  });

  it("keeps counting up over several updates", () => {
    let el = createElement("rectangle", { x: 0, y: 0 });
    el = updateElement(el, { x: 1 });
    el = updateElement(el, { x: 2 });
    el = updateElement(el, { isDeleted: true });
    expect(el.version).toBe(4);
    expect(el.isDeleted).toBe(true);
  });
});
