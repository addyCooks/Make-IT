import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { TextElement } from "@/lib/elements/types";
import { finishTextEdit } from "./text";

/** Pretends every character is 10 pixels wide. */
const tenPerChar = (line: string) => line.length * 10;

const existing = (props: Partial<TextElement> = {}): TextElement =>
  createElement("text", {
    x: 40,
    y: 50,
    width: 50,
    height: 25,
    text: "hello",
    id: "t1",
    ...props,
  });

describe("finishTextEdit: new text", () => {
  it("creates a text element where the user clicked, sized to fit its text", () => {
    const result = finishTextEdit({
      existing: null,
      at: { x: 50, y: 60 },
      text: "hello",
      measureLine: tenPerChar,
    });
    expect(result.type).toBe("create");
    if (result.type !== "create") return;
    expect(result.element).toMatchObject({
      type: "text",
      x: 50,
      y: 60,
      text: "hello",
      width: 50,
      height: 25, // one line: font size 20 x line height 1.25
    });
  });

  it("gives the new text the style it is given (the style that was used last)", () => {
    const result = finishTextEdit({
      existing: null,
      at: { x: 0, y: 0 },
      text: "hi",
      measureLine: tenPerChar,
      style: { strokeColor: "#e03131", opacity: 50, fontSize: 40, fontFamily: "mono" },
    });
    expect(result.type).toBe("create");
    if (result.type !== "create") return;
    expect(result.element).toMatchObject({
      strokeColor: "#e03131",
      opacity: 50,
      fontSize: 40,
      fontFamily: "mono",
      height: 50, // one line: font size 40 x line height 1.25
    });
  });

  it("makes the box as wide as the longest line and as tall as all the lines", () => {
    const result = finishTextEdit({
      existing: null,
      at: { x: 0, y: 0 },
      text: "ab\ncdef",
      measureLine: tenPerChar,
    });
    if (result.type !== "create") throw new Error("expected create");
    expect(result.element).toMatchObject({ text: "ab\ncdef", width: 40, height: 50 });
  });

  it("keeps nothing when the text is empty or only spaces and new lines", () => {
    for (const text of ["", "   ", "\n\n", " \n "]) {
      const result = finishTextEdit({
        existing: null,
        at: { x: 0, y: 0 },
        text,
        measureLine: tenPerChar,
      });
      expect(result).toEqual({ type: "none" });
    }
  });

  it("drops trailing spaces and new lines but keeps the rest", () => {
    const result = finishTextEdit({
      existing: null,
      at: { x: 0, y: 0 },
      text: "hi there  \n\n",
      measureLine: tenPerChar,
    });
    if (result.type !== "create") throw new Error("expected create");
    expect(result.element.text).toBe("hi there");
  });

  it("gives each new text element its own id", () => {
    const make = () =>
      finishTextEdit({ existing: null, at: { x: 0, y: 0 }, text: "a", measureLine: tenPerChar });
    const a = make();
    const b = make();
    if (a.type !== "create" || b.type !== "create") throw new Error("expected create");
    expect(a.element.id).not.toBe(b.element.id);
  });
});

describe("finishTextEdit: existing text", () => {
  it("updates the text and the size when it changed", () => {
    const result = finishTextEdit({
      existing: existing(),
      at: { x: 40, y: 50 },
      text: "hello world",
      measureLine: tenPerChar,
    });
    expect(result).toEqual({
      type: "update",
      id: "t1",
      changes: { text: "hello world", width: 110, height: 25 },
    });
  });

  it("does nothing when the text did not change", () => {
    const result = finishTextEdit({
      existing: existing(),
      at: { x: 40, y: 50 },
      text: "hello",
      measureLine: tenPerChar,
    });
    expect(result).toEqual({ type: "none" });
  });

  it("does not count trailing spaces or new lines as a change", () => {
    const result = finishTextEdit({
      existing: existing(),
      at: { x: 40, y: 50 },
      text: "hello  \n",
      measureLine: tenPerChar,
    });
    expect(result).toEqual({ type: "none" });
  });

  it("deletes the element when all the text was erased", () => {
    const result = finishTextEdit({
      existing: existing(),
      at: { x: 40, y: 50 },
      text: "  \n",
      measureLine: tenPerChar,
    });
    expect(result).toEqual({ type: "delete", id: "t1" });
  });

  it("sizes the box with the element's own font size and line height", () => {
    const big = existing({ fontSize: 40, lineHeight: 1.5 });
    const result = finishTextEdit({
      existing: big,
      at: { x: 40, y: 50 },
      text: "changed",
      measureLine: tenPerChar,
    });
    if (result.type !== "update") throw new Error("expected update");
    expect(result.changes.height).toBe(60); // 40 x 1.5
  });
});
