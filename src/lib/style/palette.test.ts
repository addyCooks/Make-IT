import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/a11y/contrast";
import { NOTE_INK, PASTEL_COLORS, PASTEL_NAMES, pickPastel, type PastelName } from "./palette";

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

describe("pickPastel (a random pastel that is never the same as the one just before)", () => {
  it("picks by the random number: 0 gives the first colour, and just under 1 the last", () => {
    expect(pickPastel(() => 0, null)).toBe("yellow");
    expect(pickPastel(() => 0.999999, null)).toBe("orange");
  });

  it("skips the colour that was used just before", () => {
    expect(pickPastel(() => 0, "yellow")).toBe("pink");
    expect(pickPastel(() => 0.999999, "orange")).toBe("purple");
  });

  it("never gives back the previous colour, whatever the random number is", () => {
    for (const previous of PASTEL_NAMES) {
      for (let step = 0; step < 20; step++) {
        expect(pickPastel(() => step / 20, previous)).not.toBe(previous);
      }
      expect(pickPastel(() => 0.9999999, previous)).not.toBe(previous);
    }
  });

  it("uses every colour in the end", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296; // a small, repeatable "random" generator
      return seed / 4294967296;
    };
    const seen = new Set<string>();
    let previous: PastelName | null = null;
    for (let i = 0; i < 200; i++) {
      previous = pickPastel(random, previous);
      seen.add(previous);
    }
    expect([...seen].sort()).toEqual([...PASTEL_NAMES].sort());
  });
});
