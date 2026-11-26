import { describe, expect, it } from "vitest";
import { DARK_BACKGROUND, LIGHT_BACKGROUND, themeColor } from "./theme";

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
