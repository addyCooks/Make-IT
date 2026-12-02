import { describe, expect, it } from "vitest";
import { PASTEL_COLORS } from "@/lib/style/palette";
import { findBindTarget, isBindable } from "./binding";
import { NOTE_SIZE, createElement } from "./create";
import { getElementAtPoint, hitTestElement } from "./hitTest";
import { validateElement } from "./validate";
import { isDegenerate } from "./validity";

const note = (props = {}) => createElement("sticky", { x: 0, y: 0, ...props });

describe("a sticky note", () => {
  it("starts as a yellow square with the handwriting font and no words", () => {
    expect(note({ x: 10, y: 20 })).toMatchObject({
      type: "sticky",
      x: 10,
      y: 20,
      width: NOTE_SIZE,
      height: NOTE_SIZE,
      text: "",
      fontFamily: "hand",
      backgroundColor: PASTEL_COLORS.yellow,
      angle: 0,
      opacity: 100,
      isDeleted: false,
    });
  });

  it("takes any of its fields from what it is given", () => {
    expect(
      note({ text: "Call mum", backgroundColor: PASTEL_COLORS.pink, width: 240, angle: 0.04 }),
    ).toMatchObject({
      text: "Call mum",
      backgroundColor: PASTEL_COLORS.pink,
      width: 240,
      angle: 0.04,
    });
  });

  it("is not thrown away for being small, unless it is a dot", () => {
    expect(isDegenerate(note())).toBe(false);
    expect(isDegenerate(note({ width: 1, height: 1 }))).toBe(true);
  });
});

describe("validating a sticky note from a file", () => {
  const stored = { id: "n1", type: "sticky", x: 5, y: 6, width: 180, height: 180 };

  it("accepts a note and keeps its words and colour", () => {
    const result = validateElement({
      ...stored,
      text: "Ship it",
      backgroundColor: PASTEL_COLORS.green,
      angle: 0.03,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.element).toMatchObject({
      type: "sticky",
      text: "Ship it",
      backgroundColor: PASTEL_COLORS.green,
      angle: 0.03,
    });
  });

  it("fills in what is missing: no words and a yellow colour", () => {
    const result = validateElement(stored);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.element).toMatchObject({
      text: "",
      fontFamily: "hand",
      backgroundColor: PASTEL_COLORS.yellow,
    });
  });

  it("refuses words that are not text, and a font it does not know", () => {
    expect(validateElement({ ...stored, text: 5 })).toEqual({
      ok: false,
      reason: "text must be text",
    });
    const font = validateElement({ ...stored, fontFamily: "comic" });
    expect(font.ok).toBe(false);
  });
});

describe("clicking on a sticky note", () => {
  const paper = note({ x: 100, y: 100, width: 200, height: 100 });

  it("hits it anywhere on the paper, since a note is always filled", () => {
    expect(hitTestElement(paper, { x: 200, y: 150 })).toBe(true);
    expect(hitTestElement(paper, { x: 101, y: 101 })).toBe(true);
  });

  it("misses outside it, and reaches a little further with a tolerance", () => {
    expect(hitTestElement(paper, { x: 90, y: 150 })).toBe(false);
    expect(hitTestElement(paper, { x: 95, y: 150 }, 6)).toBe(true);
  });

  it("follows the tilt", () => {
    const turned = note({ x: 0, y: 0, width: 200, height: 100, angle: Math.PI / 2 });
    expect(hitTestElement(turned, { x: 100, y: 140 })).toBe(true); // inside the turned note only
    expect(hitTestElement(turned, { x: 180, y: 50 })).toBe(false); // inside the upright box only
  });

  it("never hits a deleted note, and the topmost note wins", () => {
    expect(hitTestElement({ ...paper, isDeleted: true }, { x: 200, y: 150 })).toBe(false);
    const under = note({ id: "under", x: 100, y: 100 });
    const over = note({ id: "over", x: 120, y: 120 });
    expect(getElementAtPoint([under, over], { x: 150, y: 150 })?.id).toBe("over");
  });
});

describe("arrows and sticky notes", () => {
  it("can stick to a note, like to a shape", () => {
    const paper = note({ x: 0, y: 0 });
    expect(isBindable(paper)).toBe(true);
    expect(isBindable({ ...paper, isDeleted: true })).toBe(false);
    expect(findBindTarget([paper], { x: 90, y: 90 }, 4)?.id).toBe(paper.id);
  });
});
