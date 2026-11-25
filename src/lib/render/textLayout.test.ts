import { describe, expect, it } from "vitest";
import { fontString, fontStack } from "./fonts";
import { layoutText, lineOffsetX } from "./textLayout";

/** Pretends every character is 10 pixels wide. */
const tenPerChar = (line: string) => line.length * 10;

describe("layoutText", () => {
  it("measures a single line", () => {
    expect(layoutText("hello", 20, 1.25, tenPerChar)).toEqual({
      lines: ["hello"],
      lineHeightPx: 25,
      width: 50,
      height: 25,
    });
  });

  it("splits on new lines, takes the widest line as the width and stacks the heights", () => {
    const layout = layoutText("ab\ncdef\ngh", 20, 1.25, tenPerChar);
    expect(layout.lines).toEqual(["ab", "cdef", "gh"]);
    expect(layout.width).toBe(40);
    expect(layout.height).toBe(75);
  });

  it("keeps empty lines, including a trailing one (the user has just pressed Enter)", () => {
    const layout = layoutText("ab\n\ncd\n", 20, 1.25, tenPerChar);
    expect(layout.lines).toEqual(["ab", "", "cd", ""]);
    expect(layout.height).toBe(100);
  });

  it("treats empty text as one empty line, so an empty text box still has a height", () => {
    expect(layoutText("", 20, 1.25, tenPerChar)).toEqual({
      lines: [""],
      lineHeightPx: 25,
      width: 0,
      height: 25,
    });
  });

  it("handles Windows line endings", () => {
    expect(layoutText("a\r\nb", 20, 1.25, tenPerChar).lines).toEqual(["a", "b"]);
  });

  it("scales the line height with the font size", () => {
    expect(layoutText("x", 40, 1.25, tenPerChar).lineHeightPx).toBe(50);
    expect(layoutText("x", 20, 1.5, tenPerChar).lineHeightPx).toBe(30);
  });
});

describe("lineOffsetX", () => {
  it("starts a left-aligned line at the left edge", () => {
    expect(lineOffsetX("left", 100, 40)).toBe(0);
  });

  it("centres a centred line in the box", () => {
    expect(lineOffsetX("center", 100, 40)).toBe(30);
  });

  it("pushes a right-aligned line to the right edge", () => {
    expect(lineOffsetX("right", 100, 40)).toBe(60);
  });
});

describe("fonts", () => {
  it("has a font stack for every family, each ending in a generic fallback", () => {
    expect(fontStack("hand")).toMatch(/cursive$/);
    expect(fontStack("sans")).toMatch(/sans-serif$/);
    expect(fontStack("mono")).toMatch(/monospace$/);
  });

  it("builds a canvas font string from the size and family", () => {
    expect(fontString("sans", 20)).toBe(`20px ${fontStack("sans")}`);
    expect(fontString("hand", 32.5)).toBe(`32.5px ${fontStack("hand")}`);
  });
});
