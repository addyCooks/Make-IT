import { describe, expect, it } from "vitest";
import { menuTarget, trapTarget } from "./keyboard";

describe("trapTarget (where Tab goes inside a dialog)", () => {
  it("lets the browser move on normally in the middle of the dialog", () => {
    expect(trapTarget(5, 2, false)).toBeNull();
    expect(trapTarget(5, 2, true)).toBeNull();
    expect(trapTarget(5, 0, false)).toBeNull();
    expect(trapTarget(5, 4, true)).toBeNull();
  });

  it("goes round: Tab on the last thing leads to the first, Shift+Tab on the first leads to the last", () => {
    expect(trapTarget(5, 4, false)).toBe(0);
    expect(trapTarget(5, 0, true)).toBe(4);
  });

  it("starts at the first (or last) thing when the focus is on the box itself or outside it", () => {
    expect(trapTarget(5, -1, false)).toBe(0);
    expect(trapTarget(5, -1, true)).toBe(4);
  });

  it("with one thing to focus, Tab stays on it", () => {
    expect(trapTarget(1, 0, false)).toBe(0);
    expect(trapTarget(1, 0, true)).toBe(0);
  });

  it("with nothing to focus, the focus stays where it is", () => {
    expect(trapTarget(0, -1, false)).toBe("stay");
    expect(trapTarget(0, -1, true)).toBe("stay");
  });
});

describe("menuTarget (where the arrow keys go in a menu)", () => {
  it("moves down and up, and goes round at the ends", () => {
    expect(menuTarget(4, 0, "ArrowDown")).toBe(1);
    expect(menuTarget(4, 3, "ArrowDown")).toBe(0);
    expect(menuTarget(4, 2, "ArrowUp")).toBe(1);
    expect(menuTarget(4, 0, "ArrowUp")).toBe(3);
  });

  it("starts at the first item going down and at the last going up when no item has the focus", () => {
    expect(menuTarget(4, -1, "ArrowDown")).toBe(0);
    expect(menuTarget(4, -1, "ArrowUp")).toBe(3);
  });

  it("Home and End go to the first and the last item", () => {
    expect(menuTarget(4, 2, "Home")).toBe(0);
    expect(menuTarget(4, 1, "End")).toBe(3);
  });

  it("ignores other keys, and a menu with nothing in it", () => {
    expect(menuTarget(4, 1, "a")).toBeNull();
    expect(menuTarget(4, 1, "Enter")).toBeNull();
    expect(menuTarget(0, -1, "ArrowDown")).toBeNull();
  });
});
