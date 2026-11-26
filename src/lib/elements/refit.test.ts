import { describe, expect, it } from "vitest";
import { toAbsolutePoints, normalizePoints } from "./linear";
import { createElement } from "./create";
import { refitTexts } from "./refit";
import type { LinearElement, SceneElement, TextElement } from "./types";

/** Every character is 12 wide, whatever the font. */
const measure = (text: string) => text.length * 12;

const text = (id: string, props: Partial<TextElement> = {}): TextElement =>
  createElement("text", {
    id,
    x: 10,
    y: 20,
    text: "hello",
    fontSize: 20,
    width: 60,
    height: 25,
    ...props,
  } as never);

describe("refitTexts", () => {
  it("gives the same list back when every text box already fits", () => {
    const list = [text("a", { width: 60 })]; // "hello" is 5 x 12 = 60
    expect(refitTexts(list, measure)).toBe(list);
  });

  it("makes the box of a text fit its words in the current font", () => {
    const [fitted] = refitTexts([text("a", { width: 50 })], measure) as TextElement[];
    expect(fitted).toMatchObject({ width: 60, height: 25, x: 10, y: 20 });
    expect(fitted.version).toBe(2);
  });

  it("measures every line of a longer text, with the size the text has", () => {
    const [fitted] = refitTexts(
      [text("a", { text: "hi\nthere you", fontSize: 30, width: 1, height: 1 })],
      measure,
    ) as TextElement[];
    expect(fitted.width).toBe(9 * 12);
    expect(fitted.height).toBe(2 * 30 * 1.25);
  });

  it("passes the font (family and size) to the measuring function", () => {
    const fonts: string[] = [];
    refitTexts([text("a", { fontFamily: "mono", fontSize: 28, width: 1 })], (t, font) => {
      fonts.push(font);
      return t.length * 12;
    });
    expect(fonts[0]).toMatch(/^28px .*monospace/);
  });

  it("ignores differences smaller than half a unit", () => {
    const list = [text("a", { width: 60.3 })];
    expect(refitTexts(list, measure)).toBe(list);
  });

  it("leaves other elements and deleted texts alone", () => {
    const rect = createElement("rectangle", { id: "r", x: 0, y: 0, width: 5, height: 5 });
    const gone = text("gone", { width: 1, isDeleted: true });
    const list: SceneElement[] = [rect, gone, text("a", { width: 1 })];
    const result = refitTexts(list, measure);
    expect(result[0]).toBe(rect);
    expect(result[1]).toBe(gone);
    expect(result[2].width).toBe(60);
  });

  it("moves an arrow that is attached to a text whose box changed", () => {
    const label = text("label", { x: 0, y: 0, width: 20, height: 25, text: "hello" }); // will be 60 wide
    const arrow = createElement("arrow", {
      id: "arrow",
      ...normalizePoints([
        { x: 200, y: 12.5 },
        { x: 24, y: 12.5 }, // just right of the old right edge (x = 20)
      ]),
      endBinding: { elementId: "label" },
    });
    const result = refitTexts([label, arrow], measure);
    const end = toAbsolutePoints(result[1] as LinearElement)[1];
    // the right edge is now at x = 60, so the arrow ends just right of that
    expect(end.x).toBeCloseTo(64);
    expect(end.y).toBeCloseTo(12.5);
  });
});
