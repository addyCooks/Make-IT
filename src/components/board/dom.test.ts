import { describe, expect, it } from "vitest";
import { isTypingTarget } from "./dom";

const element = (tagName: string, extra: Record<string, unknown> = {}) =>
  ({ tagName, ...extra }) as unknown as EventTarget;

describe("isTypingTarget", () => {
  it("is true where people type: text boxes, text areas, drop-downs and editable text", () => {
    expect(isTypingTarget(element("INPUT", { type: "text" }))).toBe(true);
    expect(isTypingTarget(element("INPUT"))).toBe(true); // no type means text
    expect(isTypingTarget(element("INPUT", { type: "search" }))).toBe(true);
    expect(isTypingTarget(element("INPUT", { type: "number" }))).toBe(true);
    expect(isTypingTarget(element("TEXTAREA"))).toBe(true);
    expect(isTypingTarget(element("SELECT"))).toBe(true);
    expect(isTypingTarget(element("DIV", { isContentEditable: true }))).toBe(true);
  });

  it("is false for the controls you only click: radio buttons, check boxes, buttons, sliders", () => {
    for (const type of ["radio", "checkbox", "button", "submit", "range", "color", "file"]) {
      expect(isTypingTarget(element("INPUT", { type }))).toBe(false);
    }
    expect(isTypingTarget(element("BUTTON"))).toBe(false);
  });

  it("is false for anything else, and for nothing", () => {
    expect(isTypingTarget(element("DIV"))).toBe(false);
    expect(isTypingTarget(element("CANVAS"))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget({} as EventTarget)).toBe(false);
  });

  it("does not care about capital letters", () => {
    expect(isTypingTarget(element("input", { type: "TEXT" }))).toBe(true);
    expect(isTypingTarget(element("input", { type: "Radio" }))).toBe(false);
  });
});
