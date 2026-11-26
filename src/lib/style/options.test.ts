import { describe, expect, it } from "vitest";
import {
  BACKGROUND_COLORS,
  EDGE_OPTIONS,
  FILL_STYLE_OPTIONS,
  FONT_FAMILY_OPTIONS,
  FONT_SIZE_OPTIONS,
  ROUGHNESS_OPTIONS,
  STROKE_COLORS,
  STROKE_STYLE_OPTIONS,
  STROKE_WIDTH_OPTIONS,
} from "./options";
import { DEFAULT_STYLE } from "./properties";

const values = (options: readonly { value: unknown }[]) => options.map((option) => option.value);

describe("the choices the properties panel offers", () => {
  it("each list has distinct values and a label for every choice", () => {
    for (const options of [
      STROKE_WIDTH_OPTIONS,
      STROKE_STYLE_OPTIONS,
      ROUGHNESS_OPTIONS,
      EDGE_OPTIONS,
      FILL_STYLE_OPTIONS,
      FONT_SIZE_OPTIONS,
      FONT_FAMILY_OPTIONS,
    ]) {
      expect(new Set(values(options)).size).toBe(options.length);
      expect(options.every((option) => option.label.length > 0)).toBe(true);
    }
  });

  it("every default setting is one of the choices, so the panel can show it as chosen", () => {
    expect(values(STROKE_WIDTH_OPTIONS)).toContain(DEFAULT_STYLE.strokeWidth);
    expect(values(STROKE_STYLE_OPTIONS)).toContain(DEFAULT_STYLE.strokeStyle);
    expect(values(ROUGHNESS_OPTIONS)).toContain(DEFAULT_STYLE.roughness);
    expect(values(EDGE_OPTIONS)).toContain(DEFAULT_STYLE.edges);
    expect(values(FILL_STYLE_OPTIONS)).toContain(DEFAULT_STYLE.fillStyle);
    expect(values(FONT_SIZE_OPTIONS)).toContain(DEFAULT_STYLE.fontSize);
    expect(values(FONT_FAMILY_OPTIONS)).toContain(DEFAULT_STYLE.fontFamily);
    expect(STROKE_COLORS).toContain(DEFAULT_STYLE.strokeColor);
    expect(BACKGROUND_COLORS).toContain(DEFAULT_STYLE.backgroundColor);
  });

  it("offers the three fill styles, the three roughness levels and the three fonts", () => {
    expect(values(FILL_STYLE_OPTIONS)).toEqual(["hachure", "cross-hatch", "solid"]);
    expect(values(ROUGHNESS_OPTIONS)).toEqual([0, 1, 2]);
    expect(values(FONT_FAMILY_OPTIONS)).toEqual(["hand", "sans", "mono"]);
    expect(values(STROKE_STYLE_OPTIONS)).toEqual(["solid", "dashed", "dotted"]);
    expect(values(EDGE_OPTIONS)).toEqual(["sharp", "round"]);
  });

  it("colours are plain #rrggbb codes (the background list also has transparent), without repeats", () => {
    const code = /^#[0-9a-f]{6}$/;
    expect(STROKE_COLORS.every((color) => code.test(color))).toBe(true);
    expect(BACKGROUND_COLORS[0]).toBe("transparent");
    expect(BACKGROUND_COLORS.slice(1).every((color) => code.test(color))).toBe(true);
    expect(new Set(STROKE_COLORS).size).toBe(STROKE_COLORS.length);
    expect(new Set(BACKGROUND_COLORS).size).toBe(BACKGROUND_COLORS.length);
  });
});
