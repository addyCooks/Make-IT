import { describe, expect, it } from "vitest";
import { contrastRatio, relativeLuminance } from "./contrast";

describe("relativeLuminance", () => {
  it("is 0 for black and 1 for white", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBe(1);
  });

  it("accepts short colours and capital letters", () => {
    expect(relativeLuminance("#FFF")).toBe(1);
    expect(relativeLuminance("#0f0")).toBeCloseTo(0.7152, 4);
  });

  it("rejects anything that is not a hex colour", () => {
    expect(() => relativeLuminance("red")).toThrow();
    expect(() => relativeLuminance("#12345")).toThrow();
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white, whichever way round", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });

  it("is 1 for a colour on itself", () => {
    expect(contrastRatio("#4f46e5", "#4f46e5")).toBe(1);
  });

  it("matches the published value for mid grey on white (about 4.48)", () => {
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});
