import { describe, expect, it } from "vitest";
import { HAND_FONT_FAMILY, fontStack, fontString } from "./fonts";

describe("fonts", () => {
  it("names the bundled handwriting font", () => {
    expect(HAND_FONT_FAMILY).toBe("Kalam");
  });

  it("puts the bundled font first in the hand stack, with system fonts behind it in case it does not load", () => {
    const stack = fontStack("hand");
    expect(stack.startsWith('"Kalam", ')).toBe(true);
    expect(stack).toContain("Comic Sans MS");
    expect(stack.endsWith("cursive")).toBe(true);
  });

  it("leaves the sans and mono choices to the system's fonts", () => {
    expect(fontStack("sans")).toContain("system-ui");
    expect(fontStack("mono")).toContain("monospace");
    expect(fontStack("sans")).not.toContain("Kalam");
    expect(fontStack("mono")).not.toContain("Kalam");
  });

  it("makes a canvas font string from a size and a family", () => {
    expect(fontString("hand", 20).startsWith('20px "Kalam", ')).toBe(true);
    expect(fontString("mono", 16)).toBe(`16px ${fontStack("mono")}`);
  });
});
