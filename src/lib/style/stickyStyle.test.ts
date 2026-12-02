import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { PASTEL_COLORS, PASTEL_NAMES } from "./palette";
import {
  DEFAULT_STYLE,
  MIXED,
  appliesTo,
  commonStyle,
  newElementStyle,
  styleChanges,
} from "./properties";
import { shuffleFills } from "./randomFill";

const measure = (text: string) => text.length * 10;
const note = (props = {}) => createElement("sticky", { x: 0, y: 0, ...props });

describe("which settings mean something for a sticky note", () => {
  it("are its colour, its font and its see-through setting", () => {
    expect(appliesTo("backgroundColor", "sticky")).toBe(true);
    expect(appliesTo("fontFamily", "sticky")).toBe(true);
    expect(appliesTo("opacity", "sticky")).toBe(true);
  });

  it("are not a stroke, a fill pattern, sloppiness or a font size: a note has its own look", () => {
    for (const property of [
      "strokeColor",
      "strokeWidth",
      "strokeStyle",
      "fillStyle",
      "roughness",
      "edges",
      "fontSize",
    ] as const) {
      expect(appliesTo(property, "sticky"), property).toBe(false);
    }
  });
});

describe("changing the style of notes", () => {
  it("gives a note a new colour", () => {
    const paper = note();
    expect(styleChanges([paper], { backgroundColor: PASTEL_COLORS.pink }, measure)).toEqual([
      { id: paper.id, changes: { backgroundColor: PASTEL_COLORS.pink } },
    ]);
  });

  it("never makes a note transparent, because a note always has a colour", () => {
    expect(styleChanges([note()], { backgroundColor: "transparent" }, measure)).toEqual([]);
  });

  it("leaves a note alone for settings that are not for notes", () => {
    expect(styleChanges([note()], { strokeColor: "#e03131", fontSize: 40 }, measure)).toEqual([]);
  });

  it("changes the font without measuring the note again, since its words are fitted when it is drawn", () => {
    const paper = note();
    expect(styleChanges([paper], { fontFamily: "mono" }, measure)).toEqual([
      { id: paper.id, changes: { fontFamily: "mono" } },
    ]);
  });

  it("changes a note and a rectangle together where the setting fits both", () => {
    const paper = note();
    const rectangle = createElement("rectangle", { x: 0, y: 0, width: 10, height: 10 });
    const patches = styleChanges(
      [paper, rectangle],
      { backgroundColor: PASTEL_COLORS.blue },
      measure,
    );
    expect(patches.map((patch) => patch.id).sort()).toEqual([paper.id, rectangle.id].sort());
  });
});

describe("what the style panel shows for notes", () => {
  it("is the colour, font and opacity, and no stroke settings", () => {
    const summary = commonStyle([note(), note()]);
    expect(summary.backgroundColor).toBe(PASTEL_COLORS.yellow);
    expect(summary.fontFamily).toBe("hand");
    expect(summary.opacity).toBe(100);
    expect(summary.strokeColor).toBeUndefined();
    expect(summary.strokeWidth).toBeUndefined();
  });

  it("says MIXED when the notes have different colours", () => {
    const summary = commonStyle([note(), note({ backgroundColor: PASTEL_COLORS.pink })]);
    expect(summary.backgroundColor).toBe(MIXED);
  });

  it("starts the next note from the style used last, with only what a note uses", () => {
    const style = newElementStyle("sticky", { ...DEFAULT_STYLE, fontFamily: "sans" });
    expect(style).toMatchObject({ fontFamily: "sans", opacity: 100 });
    expect(style).not.toHaveProperty("strokeColor");
    expect(style).not.toHaveProperty("strokeWidth");
  });
});

describe("the Random swatch on notes", () => {
  it("gives every selected note its own pastel, and no fill pattern, since notes have none", () => {
    const notes = [note(), note(), note()];
    let step = 0;
    const { patches } = shuffleFills(notes, () => (step++ % 5) / 5, null);
    expect(patches).toHaveLength(3);
    const pastels = Object.values(PASTEL_COLORS);
    for (const patch of patches) {
      expect(pastels).toContain((patch.changes as { backgroundColor: string }).backgroundColor);
      expect(patch.changes).not.toHaveProperty("fillStyle");
    }
    // neighbours never match
    const colours = patches.map(
      (patch) => (patch.changes as { backgroundColor: string }).backgroundColor,
    );
    expect(colours[0]).not.toBe(colours[1]);
    expect(colours[1]).not.toBe(colours[2]);
    expect(PASTEL_NAMES.length).toBe(6);
  });

  it("still gives shapes a solid fill", () => {
    const rectangle = createElement("rectangle", { x: 0, y: 0, width: 10, height: 10 });
    const { patches } = shuffleFills([rectangle], () => 0.3, null);
    expect(patches[0].changes).toMatchObject({ fillStyle: "solid" });
  });
});
