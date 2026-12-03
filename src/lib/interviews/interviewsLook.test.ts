import { describe, expect, it } from "vitest";
import { PASTEL_NAMES } from "@/lib/style/palette";
import { interviewCountLabel, scoreTint } from "./interviewsLook";

describe("interviewCountLabel", () => {
  it("says there are none yet", () => {
    expect(interviewCountLabel(0)).toBe("No interviews yet");
  });

  it("says one in the singular and many in the plural", () => {
    expect(interviewCountLabel(1)).toBe("1 interview");
    expect(interviewCountLabel(2)).toBe("2 interviews");
    expect(interviewCountLabel(12)).toBe("12 interviews");
  });

  it("copes with a count that makes no sense", () => {
    expect(interviewCountLabel(-3)).toBe("No interviews yet");
    expect(interviewCountLabel(Number.NaN)).toBe("No interviews yet");
  });
});

describe("scoreTint", () => {
  it("is green for a good score, yellow for an ok one and pink for a weak one", () => {
    expect(scoreTint(9)).toBe("green");
    expect(scoreTint(7)).toBe("green");
    expect(scoreTint(6.9)).toBe("yellow");
    expect(scoreTint(4)).toBe("yellow");
    expect(scoreTint(3.9)).toBe("pink");
    expect(scoreTint(0)).toBe("pink");
  });

  it("always gives one of the website's pastel colours", () => {
    for (const score of [Number.NaN, -1, 0, 5, 10, 99]) {
      expect(PASTEL_NAMES).toContain(scoreTint(score));
    }
  });
});
