import { describe, expect, it, vi } from "vitest";
import { createElement, updateElement } from "@/lib/elements/create";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import { createElementRenderer } from "./elementRenderer";
import { NOTE_LINE_HEIGHT, NOTE_PADDING } from "./noteText";
import type { DrawingContext } from "./renderBoard";
import type { ShapeGenerator } from "./shapeDrawables";

interface Fill {
  style: string;
  shadowBlur: number;
}

interface Text {
  text: string;
  x: number;
  y: number;
  font: string;
  fill: string;
  shadowBlur: number;
}

function setup() {
  const fills: Fill[] = [];
  const texts: Text[] = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: "",
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    shadowColor: "transparent",
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(() => fills.push({ style: ctx.fillStyle, shadowBlur: ctx.shadowBlur })),
    fillText: vi.fn((text: string, x: number, y: number) =>
      texts.push({
        text,
        x,
        y,
        font: ctx.font,
        fill: ctx.fillStyle,
        shadowBlur: ctx.shadowBlur,
      }),
    ),
  };
  const measureText = vi.fn((text: string) => text.length * 10);
  const renderer = createElementRenderer({
    generator: {} as unknown as ShapeGenerator,
    drawDrawable: () => {},
    createPath: (d) => ({ path: d }) as unknown as Path2D,
    measureText,
    fontMetrics: () => ({ ascent: 16, descent: 6 }),
  });
  return { ctx, drawing: ctx as unknown as DrawingContext, fills, texts, measureText, renderer };
}

const note = (props = {}) =>
  createElement("sticky", { x: 100, y: 50, backgroundColor: PASTEL_COLORS.blue, ...props });

describe("drawing a sticky note", () => {
  it("paints the paper in the note's own pastel colour", () => {
    const { drawing, fills, renderer } = setup();
    renderer.renderElements(drawing, [note({ text: "Buy milk" })]);
    expect(fills.at(-1)?.style).toBe(PASTEL_COLORS.blue);
  });

  it("keeps the pastel and the dark ink in the dark theme too, like a paper note on a dark desk", () => {
    const { drawing, fills, texts, renderer } = setup();
    renderer.setTheme("dark");
    renderer.renderElements(drawing, [note({ text: "Buy milk" })]);
    expect(fills.at(-1)?.style).toBe(PASTEL_COLORS.blue);
    expect(texts.every((text) => text.fill === NOTE_INK)).toBe(true);
  });

  it("puts a soft shadow under the paper, and none under the words", () => {
    const { drawing, fills, texts, renderer } = setup();
    renderer.renderElements(drawing, [note({ text: "Buy milk" })]);
    expect(fills.some((fill) => fill.shadowBlur > 0)).toBe(true);
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.every((text) => text.shadowBlur === 0)).toBe(true);
  });

  it("writes the words from the top left, inside the padding", () => {
    const { drawing, texts, renderer } = setup();
    renderer.renderElements(drawing, [note({ text: "Buy milk" })]);
    expect(texts).toHaveLength(1);
    const [line] = texts;
    expect(line.text).toBe("Buy milk");
    expect(line.x).toBeCloseTo(100 + NOTE_PADDING);
    const size = Number.parseFloat(line.font);
    const lineHeight = size * NOTE_LINE_HEIGHT;
    // the baseline is where a CSS line box would put it: the font's full height (16 + 6) centred in the line
    expect(line.y).toBeCloseTo(50 + NOTE_PADDING + (lineHeight - 22) / 2 + 16);
  });

  it("wraps the words to the width of the note", () => {
    const { drawing, texts, renderer } = setup();
    renderer.renderElements(drawing, [note({ text: "alpha beta gamma delta epsilon zeta" })]);
    expect(texts.map((text) => text.text)).toEqual(["alpha beta", "gamma delta", "epsilon zeta"]);
    const second = texts[1].y - texts[0].y;
    expect(second).toBeCloseTo(Number.parseFloat(texts[0].font) * NOTE_LINE_HEIGHT);
  });

  it("writes more words smaller", () => {
    const { drawing, texts, renderer } = setup();
    renderer.renderElements(drawing, [note({ text: "Hi" })]);
    const big = Number.parseFloat(texts[0].font);
    texts.length = 0;
    renderer.renderElements(drawing, [note({ id: "many", text: "word ".repeat(30) })]);
    expect(Number.parseFloat(texts[0].font)).toBeLessThan(big);
  });

  it("draws a note with no words as plain paper", () => {
    const { drawing, fills, texts, renderer } = setup();
    renderer.renderElements(drawing, [note()]);
    expect(fills.length).toBeGreaterThan(0);
    expect(texts).toEqual([]);
  });

  it("turns the note by its tilt", () => {
    const { ctx, drawing, renderer } = setup();
    renderer.renderElements(drawing, [note({ text: "Buy milk", angle: 0.04 })]);
    expect(ctx.rotate).toHaveBeenCalledWith(0.04);
  });

  it("skips a deleted note and one that is hidden while its words are edited", () => {
    const { drawing, fills, renderer } = setup();
    const paper = note({ id: "n", text: "x" });
    renderer.renderElements(drawing, [{ ...paper, isDeleted: true }]);
    renderer.renderElements(drawing, [paper], new Set(["n"]));
    expect(fills).toEqual([]);
  });

  it("fits the words only when the note changes, not every time it is drawn", () => {
    const { drawing, measureText, renderer } = setup();
    const paper = note({ text: "alpha beta gamma delta epsilon zeta" });
    renderer.renderElements(drawing, [paper]);
    const measured = measureText.mock.calls.length;
    expect(measured).toBeGreaterThan(0);
    renderer.renderElements(drawing, [paper]);
    renderer.renderElements(drawing, [{ ...paper }]);
    expect(measureText.mock.calls.length).toBe(measured);

    renderer.renderElements(drawing, [updateElement(paper, { text: "new words" })]);
    expect(measureText.mock.calls.length).toBeGreaterThan(measured);
  });

  it("fits the words again after the cache is forgotten (a font has finished loading)", () => {
    const { drawing, measureText, renderer } = setup();
    const paper = note({ text: "Buy milk" });
    renderer.renderElements(drawing, [paper]);
    const measured = measureText.mock.calls.length;
    renderer.invalidate();
    renderer.renderElements(drawing, [paper]);
    expect(measureText.mock.calls.length).toBeGreaterThan(measured);
  });

  it("is counted as drawn, and its cached words are forgotten once it is gone", () => {
    const { drawing, renderer } = setup();
    const paper = note({ text: "Buy milk" });
    expect(renderer.renderElements(drawing, [paper])).toBe(1);
    expect(renderer.cacheSize()).toBeGreaterThan(0);
    renderer.renderElements(drawing, []);
    expect(renderer.cacheSize()).toBe(0);
  });
});
