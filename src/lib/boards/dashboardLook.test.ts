import { describe, expect, it } from "vitest";
import { PASTEL_NAMES } from "@/lib/style/palette";
import { boardCountLabel, firstName, roleTint, staggerDelay } from "./dashboardLook";
import { ROLES } from "./permissions";

describe("boardCountLabel", () => {
  it("says there are none yet", () => {
    expect(boardCountLabel(0)).toBe("No boards yet");
  });

  it("uses the singular for one board", () => {
    expect(boardCountLabel(1)).toBe("1 board");
  });

  it("uses the plural for more", () => {
    expect(boardCountLabel(2)).toBe("2 boards");
    expect(boardCountLabel(37)).toBe("37 boards");
  });

  it("treats a number that makes no sense as none", () => {
    expect(boardCountLabel(-3)).toBe("No boards yet");
    expect(boardCountLabel(Number.NaN)).toBe("No boards yet");
  });
});

describe("roleTint", () => {
  it("gives each role its own pastel colour from the palette", () => {
    const tints = ROLES.map((role) => roleTint(role));
    for (const tint of tints) expect(PASTEL_NAMES).toContain(tint);
    expect(new Set(tints).size).toBe(ROLES.length);
  });

  it("keeps the same colour for the same role", () => {
    expect(roleTint("owner")).toBe(roleTint("owner"));
    expect(roleTint("owner")).toBe("purple");
  });
});

describe("staggerDelay", () => {
  it("starts the first card at once and each next one a little later", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBeGreaterThan(0);
    expect(staggerDelay(2)).toBeGreaterThan(staggerDelay(1));
  });

  it("never makes a long list wait for ever", () => {
    expect(staggerDelay(8)).toBe(staggerDelay(80));
    expect(staggerDelay(1000)).toBeLessThanOrEqual(1000);
  });

  it("copes with odd numbers", () => {
    expect(staggerDelay(-4)).toBe(0);
    expect(staggerDelay(Number.NaN)).toBe(0);
    expect(staggerDelay(1.9)).toBe(staggerDelay(1));
  });
});

describe("firstName", () => {
  it("takes the first word of a name", () => {
    expect(firstName("Ada Lovelace")).toBe("Ada");
    expect(firstName("  Grace   Brewster Murray Hopper ")).toBe("Grace");
  });

  it("keeps a single name as it is", () => {
    expect(firstName("Aditya")).toBe("Aditya");
  });

  it("falls back to a friendly word when there is no name", () => {
    expect(firstName("")).toBe("there");
    expect(firstName("   ")).toBe("there");
  });
});
