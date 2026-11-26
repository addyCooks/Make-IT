import { describe, expect, it } from "vitest";
import { normalizeHex } from "./color";

describe("normalizeHex", () => {
  it("accepts a six digit code with or without the #, in any case", () => {
    expect(normalizeHex("#E03131")).toBe("#e03131");
    expect(normalizeHex("e03131")).toBe("#e03131");
    expect(normalizeHex("#12ab34")).toBe("#12ab34");
  });

  it("expands a three digit code", () => {
    expect(normalizeHex("#fa0")).toBe("#ffaa00");
    expect(normalizeHex("F0C")).toBe("#ff00cc");
  });

  it("ignores spaces around it", () => {
    expect(normalizeHex("  #12ab34 ")).toBe("#12ab34");
  });

  it("is null for anything that is not a colour code", () => {
    for (const bad of [
      "",
      "#",
      "#12",
      "#12ab3",
      "#12ab345",
      "xyz123",
      "#gggggg",
      "transparent",
      "red",
      "#12 ab34",
    ]) {
      expect(normalizeHex(bad)).toBeNull();
    }
  });
});
