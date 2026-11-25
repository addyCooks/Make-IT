import { describe, expect, it } from "vitest";
import { clamp } from "./clamp";

describe("clamp", () => {
  it("returns the value when it is inside the range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it("returns the minimum when the value is too small", () => {
    expect(clamp(-3, 0, 10)).toBe(0);
  });

  it("returns the maximum when the value is too large", () => {
    expect(clamp(42, 0, 10)).toBe(10);
  });

  it("keeps values that sit exactly on the edges", () => {
    expect(clamp(0, 0, 10)).toBe(0);
    expect(clamp(10, 0, 10)).toBe(10);
  });

  it("works with fractions, like a zoom level", () => {
    expect(clamp(0.05, 0.1, 30)).toBe(0.1);
    expect(clamp(31, 0.1, 30)).toBe(30);
  });

  it("throws when the minimum is bigger than the maximum", () => {
    expect(() => clamp(1, 10, 0)).toThrow(RangeError);
  });
});
