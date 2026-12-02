import { describe, expect, it } from "vitest";
import {
  NOTE_LINE_HEIGHT,
  NOTE_MAX_FONT,
  NOTE_MIN_FONT,
  NOTE_PADDING,
  layoutNote,
  wrapText,
} from "./noteText";

/** Every letter is 10 wide, whatever the font size. */
const tenEach = (line: string) => line.length * 10;
/** Every letter is half as wide as the font is tall, like a plain font: bigger letters take more room. */
const half = (line: string, fontSize: number) => line.length * fontSize * 0.5;

describe("wrapText", () => {
  it("keeps words that fit on one line", () => {
    expect(wrapText("hello world", 200, tenEach)).toEqual(["hello world"]);
  });

  it("starts a new line when the next word would not fit", () => {
    expect(wrapText("hello world", 60, tenEach)).toEqual(["hello", "world"]);
    expect(wrapText("aa bb cc dd", 55, tenEach)).toEqual(["aa bb", "cc dd"]);
  });

  it("keeps the new lines the person typed, blank ones too", () => {
    expect(wrapText("one\ntwo", 200, tenEach)).toEqual(["one", "two"]);
    expect(wrapText("a\n\nb", 200, tenEach)).toEqual(["a", "", "b"]);
  });

  it("joins runs of spaces into one", () => {
    expect(wrapText("a    b", 100, tenEach)).toEqual(["a b"]);
  });

  it("breaks a word that is longer than a whole line", () => {
    expect(wrapText("abcdefghij", 40, tenEach)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrapText("hi abcdefghij", 40, tenEach)).toEqual(["hi", "abcd", "efgh", "ij"]);
  });

  it("gives no lines for no text", () => {
    expect(wrapText("", 100, tenEach)).toEqual([]);
  });

  it("never gets stuck when there is no room at all: one letter per line", () => {
    expect(wrapText("abc", 1, tenEach)).toEqual(["a", "b", "c"]);
  });
});

describe("layoutNote", () => {
  const box = { width: 180, height: 180 };
  const innerWidth = box.width - 2 * NOTE_PADDING;
  const innerHeight = box.height - 2 * NOTE_PADDING;

  /** Does every line fit in the note, at the size chosen? */
  function expectToFit(text: string, size = box) {
    const layout = layoutNote(text, size, half);
    for (const line of layout.lines) {
      expect(half(line, layout.fontSize)).toBeLessThanOrEqual(size.width - 2 * NOTE_PADDING);
    }
    expect(layout.lines.length * layout.lineHeightPx).toBeLessThanOrEqual(
      size.height - 2 * NOTE_PADDING + 1e-9,
    );
    return layout;
  }

  it("has no lines for no text, and the biggest letters", () => {
    const layout = layoutNote("", box, half);
    expect(layout.lines).toEqual([]);
    expect(layout.fontSize).toBe(NOTE_MAX_FONT);
    expect(layout.overflow).toBe(false);
  });

  it("writes a few words big", () => {
    const layout = layoutNote("Buy milk", box, half);
    expect(layout.fontSize).toBe(NOTE_MAX_FONT);
    expect(layout.lines).toEqual(["Buy milk"]);
    expect(layout.overflow).toBe(false);
  });

  it("makes the line height a multiple of the font size", () => {
    const layout = layoutNote("Buy milk", box, half);
    expect(layout.lineHeightPx).toBeCloseTo(layout.fontSize * NOTE_LINE_HEIGHT);
  });

  it("makes the letters smaller as there are more words, and everything still fits", () => {
    const text = "word ".repeat(40).trim();
    const layout = expectToFit(text);
    expect(layout.fontSize).toBeLessThan(NOTE_MAX_FONT);
    expect(layout.fontSize).toBeGreaterThanOrEqual(NOTE_MIN_FONT);
    expect(layout.overflow).toBe(false);
  });

  it("never gives a longer text bigger letters than a shorter one", () => {
    let previous = Infinity;
    for (const count of [1, 5, 10, 20, 30, 40, 60]) {
      const { fontSize } = layoutNote("word ".repeat(count).trim(), box, half);
      expect(fontSize).toBeLessThanOrEqual(previous);
      previous = fontSize;
    }
  });

  it("gives a bigger note bigger letters for the same words", () => {
    const text = "word ".repeat(20).trim();
    const small = layoutNote(text, { width: 140, height: 140 }, half);
    const large = layoutNote(text, { width: 300, height: 300 }, half);
    expect(large.fontSize).toBeGreaterThan(small.fontSize);
  });

  it("cuts the text short with an ellipsis when even the smallest letters do not fit", () => {
    const layout = expectToFit("word ".repeat(400));
    expect(layout.fontSize).toBe(NOTE_MIN_FONT);
    expect(layout.overflow).toBe(true);
    expect(layout.lines.at(-1)?.endsWith("…")).toBe(true);
    expect(layout.lines.length).toBeGreaterThan(1);
  });

  it("keeps the blank lines that were typed", () => {
    expect(layoutNote("a\n\nb", box, half).lines).toEqual(["a", "", "b"]);
  });

  it("copes with a note that has no room for words at all", () => {
    const layout = layoutNote("hello", { width: 10, height: 10 }, half);
    expect(layout.lines).toEqual([]);
    expect(layout.overflow).toBe(true);
    expect(layout.fontSize).toBe(NOTE_MIN_FONT);
  });

  it("uses the paper inside the padding, so words never touch the edge", () => {
    expect(NOTE_PADDING).toBeGreaterThanOrEqual(8);
    expect(innerWidth).toBeLessThan(box.width);
    expect(innerHeight).toBeLessThan(box.height);
  });
});
