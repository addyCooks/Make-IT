import { describe, expect, it } from "vitest";
import { contrastRatio, relativeLuminance } from "@/lib/a11y/contrast";
import { PASTEL_COLORS, PASTEL_NAMES } from "./palette";
import { DARK_BACKGROUND, LIGHT_BACKGROUND, themeColor, themeFill } from "./theme";

/** Hue (0-360), saturation and lightness (0-1) of a #rrggbb colour, worked out independently of the code under test. */
function hsl(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

describe("themeColor", () => {
  it("leaves every colour alone in the light theme", () => {
    for (const color of ["#1e1e1e", "#ffffff", "#e03131", "transparent", "red"]) {
      expect(themeColor(color, "light")).toBe(color);
    }
  });

  it("leaves transparent and things that are not hex colours alone in the dark theme", () => {
    for (const color of ["transparent", "red", "rgba(0, 0, 0, 0.5)", "", "#12"]) {
      expect(themeColor(color, "dark")).toBe(color);
    }
  });

  it("turns the default dark ink into a light grey, and white into the dark paper colour", () => {
    expect(themeColor("#1e1e1e", "dark")).toBe("#e3e3e3");
    expect(themeColor("#ffffff", "dark")).toBe("#121212");
    expect(themeColor("#000000", "dark")).toBe("#ffffff");
  });

  it("makes light colours dark and dark colours light", () => {
    const pastel = hsl(themeColor("#ffc9c9", "dark"));
    expect(pastel.l).toBeLessThan(0.3);
    const ink = hsl(themeColor("#1971c2", "dark"));
    const original = hsl("#1971c2");
    expect(ink.l).toBeCloseTo(1 - 0.93 * original.l, 1);
  });

  it("keeps the hue and the saturation, so a red stays a red", () => {
    for (const color of ["#e03131", "#2f9e44", "#1971c2", "#f08c00", "#6741d9", "#ffc9c9"]) {
      const before = hsl(color);
      const after = hsl(themeColor(color, "dark"));
      expect(Math.abs(after.h - before.h)).toBeLessThan(2);
      expect(after.s).toBeCloseTo(before.s, 1);
    }
  });

  it("keeps the order: the lighter a colour, the darker it becomes", () => {
    const greys = ["#000000", "#333333", "#777777", "#bbbbbb", "#ffffff"];
    const lightness = greys.map((g) => hsl(themeColor(g, "dark")).l);
    expect([...lightness].sort((a, b) => b - a)).toEqual(lightness);
  });

  it("understands three digit codes and capital letters", () => {
    expect(themeColor("#fff", "dark")).toBe("#121212");
    expect(themeColor("#1E1E1E", "dark")).toBe("#e3e3e3");
  });

  it("always gives a #rrggbb code", () => {
    for (const color of ["#e03131", "#abc", "#00ff7f"]) {
      expect(themeColor(color, "dark")).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("has a paper colour for each theme", () => {
    expect(LIGHT_BACKGROUND).toBe("#ffffff");
    expect(DARK_BACKGROUND).toBe("#121212");
    expect(themeColor(LIGHT_BACKGROUND, "dark")).toBe(DARK_BACKGROUND);
  });
});

describe("themeFill (the colour a shape's background is drawn in)", () => {
  const pastels = PASTEL_NAMES.map((name) => PASTEL_COLORS[name]);

  it("leaves every colour alone in the light theme", () => {
    for (const color of ["#fff1a8", "#ffffff", "transparent", "red"]) {
      expect(themeFill(color, "light")).toBe(color);
    }
  });

  it("leaves transparent and things that are not hex colours alone in the dark theme", () => {
    for (const color of ["transparent", "red", "", "#12"]) {
      expect(themeFill(color, "dark")).toBe(color);
    }
  });

  it("turns white and greys into dark ones, like the ink does, so the paper colour matches", () => {
    expect(themeFill("#ffffff", "dark")).toBe(DARK_BACKGROUND);
    expect(themeFill("#777777", "dark")).toBe(themeColor("#777777", "dark"));
    expect(themeFill("#000000", "dark")).toBe(themeColor("#000000", "dark"));
  });

  it("keeps each pastel's hue, so yellow stays yellow and pink stays pink", () => {
    for (const color of pastels) {
      const before = hsl(color);
      const after = hsl(themeFill(color, "dark"));
      expect(Math.abs(after.h - before.h), color).toBeLessThan(4);
    }
  });

  it("keeps the pastels colourful in the dark theme, not muddy brown and grey", () => {
    for (const color of pastels) {
      expect(hsl(themeFill(color, "dark")).s, color).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("draws every pastel at the same brightness, dark enough for light ink to be easy to read on it", () => {
    const ink = themeColor("#1e1e1e", "dark"); // the light ink of the dark theme
    for (const color of pastels) {
      const fill = themeFill(color, "dark");
      expect(relativeLuminance(fill), color).toBeGreaterThan(0.08);
      expect(relativeLuminance(fill), color).toBeLessThan(0.13);
      expect(contrastRatio(ink, fill), color).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(fill, DARK_BACKGROUND), color).toBeGreaterThanOrEqual(2); // and it stands out from the paper
    }
  });

  it("keeps the six pastels different from one another", () => {
    const fills = pastels.map((color) => themeFill(color, "dark"));
    expect(new Set(fills).size).toBe(fills.length);
  });

  it("always gives a #rrggbb code", () => {
    for (const color of ["#e03131", "#abc", "#00ff7f", ...pastels]) {
      expect(themeFill(color, "dark")).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
