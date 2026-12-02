import { describe, expect, it } from "vitest";
import { TOOLS, elementTypeForTool, toolForKey, type Tool } from "./tools";

const key = (k: string, mods: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

describe("toolForKey", () => {
  it("maps the number keys 1-9 to the tools, in toolbar order", () => {
    expect(toolForKey(key("1"))).toBe("select");
    expect(toolForKey(key("2"))).toBe("rectangle");
    expect(toolForKey(key("3"))).toBe("diamond");
    expect(toolForKey(key("4"))).toBe("ellipse");
    expect(toolForKey(key("5"))).toBe("arrow");
    expect(toolForKey(key("6"))).toBe("line");
    expect(toolForKey(key("7"))).toBe("pen");
    expect(toolForKey(key("8"))).toBe("text");
    expect(toolForKey(key("9"))).toBe("note");
  });

  it("maps the letter keys too", () => {
    expect(toolForKey(key("v"))).toBe("select");
    expect(toolForKey(key("h"))).toBe("hand");
    expect(toolForKey(key("r"))).toBe("rectangle");
    expect(toolForKey(key("d"))).toBe("diamond");
    expect(toolForKey(key("o"))).toBe("ellipse");
    expect(toolForKey(key("a"))).toBe("arrow");
    expect(toolForKey(key("l"))).toBe("line");
    expect(toolForKey(key("p"))).toBe("pen");
    expect(toolForKey(key("t"))).toBe("text");
    expect(toolForKey(key("n"))).toBe("note");
  });

  it("ignores upper or lower case (Caps Lock or Shift held)", () => {
    expect(toolForKey(key("R"))).toBe("rectangle");
  });

  it("does nothing when Ctrl, Cmd or Alt is held, so Ctrl+R and Ctrl+D keep their normal meaning", () => {
    expect(toolForKey(key("r", { ctrlKey: true }))).toBeNull();
    expect(toolForKey(key("d", { metaKey: true }))).toBeNull();
    expect(toolForKey(key("2", { altKey: true }))).toBeNull();
  });

  it("gives null for keys that are not tool shortcuts", () => {
    for (const k of ["x", "0", "Enter", "Escape", " ", "F1"]) {
      expect(toolForKey(key(k))).toBeNull();
    }
  });
});

describe("TOOLS (the toolbar)", () => {
  const all: Tool[] = [
    "select",
    "hand",
    "rectangle",
    "diamond",
    "ellipse",
    "line",
    "arrow",
    "pen",
    "text",
    "note",
  ];

  it("lists every tool exactly once", () => {
    expect(TOOLS.map((t) => t.tool).sort()).toEqual([...all].sort());
  });

  it("puts the hand first, then select, then the shapes, as on a whiteboard toolbar", () => {
    expect(TOOLS.map((t) => t.tool)).toEqual([
      "hand",
      "select",
      "rectangle",
      "diamond",
      "ellipse",
      "arrow",
      "line",
      "pen",
      "text",
      "note",
    ]);
  });

  it("gives each tool a label and a shortcut hint that really triggers it", () => {
    for (const info of TOOLS) {
      expect(info.label.length).toBeGreaterThan(0);
      expect(toolForKey(key(info.hint.toLowerCase()))).toBe(info.tool);
    }
  });
});

describe("elementTypeForTool", () => {
  it("gives the element type a drawing tool makes", () => {
    expect(elementTypeForTool("rectangle")).toBe("rectangle");
    expect(elementTypeForTool("diamond")).toBe("diamond");
    expect(elementTypeForTool("ellipse")).toBe("ellipse");
    expect(elementTypeForTool("line")).toBe("line");
    expect(elementTypeForTool("arrow")).toBe("arrow");
    expect(elementTypeForTool("pen")).toBe("pen");
    expect(elementTypeForTool("text")).toBe("text");
    expect(elementTypeForTool("note")).toBe("sticky");
  });

  it("gives null for the tools that do not draw", () => {
    expect(elementTypeForTool("select")).toBeNull();
    expect(elementTypeForTool("hand")).toBeNull();
  });
});
