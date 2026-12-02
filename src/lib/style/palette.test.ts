import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/a11y/contrast";
import { NOTE_INK, PASTEL_COLORS, PASTEL_NAMES } from "./palette";

describe("the pastel palette (sticky notes, floating shapes, random shape colours)", () => {
  it("has the six colours of the new look, in a fixed order", () => {
    expect(PASTEL_NAMES).toEqual(["yellow", "pink", "blue", "green", "purple", "orange"]);
  });

  it("gives every name a different #rrggbb colour", () => {
    const colours = PASTEL_NAMES.map((name) => PASTEL_COLORS[name]);
    for (const colour of colours) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(colours).size).toBe(colours.length);
  });

  it("is light enough that dark ink on top of it is easy to read", () => {
    for (const name of PASTEL_NAMES) {
      expect(contrastRatio(NOTE_INK, PASTEL_COLORS[name]), name).toBeGreaterThanOrEqual(7);
    }
  });
});
