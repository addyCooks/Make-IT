import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/a11y/contrast";
import {
  MAX_TILT,
  MIN_TILT,
  NOTE_COLORS,
  noteBackground,
  noteInk,
  noteLook,
  paperColor,
  randomTilt,
} from "./notes";
import { NOTE_INK, PASTEL_COLORS, PASTEL_NAMES } from "./palette";

/** A repeatable stream of numbers from 0 up to but not including 1. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const sequence = (...values: number[]) => {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
};

describe("the note colours", () => {
  it("are the six pastels, in the order of the palette", () => {
    expect(NOTE_COLORS).toEqual(PASTEL_NAMES.map((name) => PASTEL_COLORS[name]));
  });
});

describe("noteBackground", () => {
  it("keeps a pastel as it is, whatever the case", () => {
    expect(noteBackground("#bfe0fd")).toBe("#bfe0fd");
    expect(noteBackground("#BFE0FD")).toBe("#bfe0fd");
  });

  it("falls back to yellow for anything that is not a pastel, since a note always has a colour", () => {
    expect(noteBackground("transparent")).toBe(PASTEL_COLORS.yellow);
    expect(noteBackground("#ff0000")).toBe(PASTEL_COLORS.yellow);
    expect(noteBackground("")).toBe(PASTEL_COLORS.yellow);
  });
});

describe("paperColor", () => {
  it("keeps any hex colour, so a colour typed into the style panel works", () => {
    expect(paperColor("#123456")).toBe("#123456");
    expect(paperColor("#ABC")).toBe("#aabbcc");
  });

  it("is yellow for anything that is not a colour, so a note is never see-through", () => {
    expect(paperColor("transparent")).toBe(PASTEL_COLORS.yellow);
    expect(paperColor("")).toBe(PASTEL_COLORS.yellow);
  });
});

describe("noteInk", () => {
  it("is the dark note ink on every pastel, easy to read", () => {
    for (const color of NOTE_COLORS) {
      expect(noteInk(color)).toBe(NOTE_INK);
      expect(contrastRatio(noteInk(color), color)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("turns white on paper that is too dark for the dark ink", () => {
    expect(noteInk("#000000")).toBe("#ffffff");
    expect(noteInk("#1b1b2f")).toBe("#ffffff");
  });
});

describe("randomTilt", () => {
  it("is a little turn, never perfectly straight and never more than a few degrees", () => {
    const random = seeded(7);
    for (let i = 0; i < 500; i++) {
      const tilt = Math.abs(randomTilt(random));
      expect(tilt).toBeGreaterThanOrEqual(MIN_TILT - 1e-12);
      expect(tilt).toBeLessThanOrEqual(MAX_TILT + 1e-12);
    }
  });

  it("turns both ways", () => {
    const random = seeded(11);
    const tilts = Array.from({ length: 200 }, () => randomTilt(random));
    expect(tilts.some((tilt) => tilt < 0)).toBe(true);
    expect(tilts.some((tilt) => tilt > 0)).toBe(true);
  });

  it("uses the first number for the way and the second for how much", () => {
    expect(randomTilt(sequence(0.1, 0))).toBeCloseTo(-MIN_TILT);
    expect(randomTilt(sequence(0.9, 0))).toBeCloseTo(MIN_TILT);
    expect(randomTilt(sequence(0.9, 0.999999))).toBeCloseTo(MAX_TILT, 4);
  });

  it("is a few degrees, in radians", () => {
    expect(MAX_TILT).toBeCloseTo((3 * Math.PI) / 180);
    expect(MIN_TILT).toBeCloseTo((0.5 * Math.PI) / 180);
  });
});

describe("noteLook", () => {
  it("picks a random pastel while the random colours are on, and never the one before", () => {
    for (const previous of PASTEL_NAMES) {
      const look = noteLook({
        randomFill: true,
        lastPastel: previous,
        lastBackground: "transparent",
        random: seeded(3),
      });
      expect(look.pastel).not.toBeNull();
      expect(look.pastel).not.toBe(previous);
      expect(look.background).toBe(PASTEL_COLORS[look.pastel!]);
    }
  });

  it("uses the colour that was chosen when the random colours are off", () => {
    const look = noteLook({
      randomFill: false,
      lastPastel: "pink",
      lastBackground: PASTEL_COLORS.blue,
      random: seeded(3),
    });
    expect(look).toEqual({ background: PASTEL_COLORS.blue, pastel: null });
  });

  it("uses yellow when the colour that was chosen is no pastel (a transparent shape, say)", () => {
    const look = noteLook({
      randomFill: false,
      lastPastel: null,
      lastBackground: "transparent",
      random: seeded(3),
    });
    expect(look).toEqual({ background: PASTEL_COLORS.yellow, pastel: null });
  });
});
