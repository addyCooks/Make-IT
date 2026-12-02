import { describe, expect, it } from "vitest";
import { exportFileName } from "./names";

describe("exportFileName", () => {
  it("names a file after the kind and today's date", () => {
    const day = new Date(2026, 10, 26, 15, 30); // 26 November 2026, in the local time zone
    expect(exportFileName("png", day)).toBe("make-it-board-2026-11-26.png");
    expect(exportFileName("svg", day)).toBe("make-it-board-2026-11-26.svg");
    expect(exportFileName("makeit", day)).toBe("make-it-board-2026-11-26.makeit");
  });

  it("pads the month and the day with a zero", () => {
    expect(exportFileName("png", new Date(2027, 0, 5))).toBe("make-it-board-2027-01-05.png");
  });

  it("adds a word when only the selection is exported", () => {
    expect(exportFileName("png", new Date(2026, 10, 26), { selection: true })).toBe(
      "make-it-selection-2026-11-26.png",
    );
  });
});
