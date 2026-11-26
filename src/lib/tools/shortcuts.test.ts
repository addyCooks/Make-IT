import { describe, expect, it } from "vitest";
import { shortcutFor } from "./shortcuts";

const press = (key: string, options: Partial<Parameters<typeof shortcutFor>[0]> = {}) =>
  shortcutFor({
    key,
    code: options.code ?? "",
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...options,
  });

describe("shortcutFor", () => {
  it("Delete and Backspace delete the selection", () => {
    expect(press("Delete")).toEqual({ type: "delete" });
    expect(press("Backspace")).toEqual({ type: "delete" });
  });

  it("Escape clears the selection", () => {
    expect(press("Escape")).toEqual({ type: "clear" });
  });

  it("arrow keys move the selection one unit, ten with Shift", () => {
    expect(press("ArrowLeft")).toEqual({ type: "nudge", dx: -1, dy: 0 });
    expect(press("ArrowDown")).toEqual({ type: "nudge", dx: 0, dy: 1 });
    expect(press("ArrowUp", { shiftKey: true })).toEqual({ type: "nudge", dx: 0, dy: -10 });
    expect(press("ArrowRight", { shiftKey: true })).toEqual({ type: "nudge", dx: 10, dy: 0 });
  });

  it("Ctrl or Cmd + A selects everything", () => {
    expect(press("a", { ctrlKey: true })).toEqual({ type: "selectAll" });
    expect(press("a", { metaKey: true })).toEqual({ type: "selectAll" });
    expect(press("A", { ctrlKey: true })).toEqual({ type: "selectAll" });
  });

  it("Ctrl or Cmd + G groups, and with Shift ungroups", () => {
    expect(press("g", { ctrlKey: true })).toEqual({ type: "group" });
    expect(press("g", { metaKey: true })).toEqual({ type: "group" });
    expect(press("G", { ctrlKey: true, shiftKey: true })).toEqual({ type: "ungroup" });
    expect(press("g", { metaKey: true, shiftKey: true })).toEqual({ type: "ungroup" });
  });

  it("Ctrl or Cmd + D duplicates", () => {
    expect(press("d", { ctrlKey: true })).toEqual({ type: "duplicate" });
    expect(press("D", { metaKey: true })).toEqual({ type: "duplicate" });
  });

  it("Ctrl or Cmd + ] and [ move one step in the stack; with Shift, all the way", () => {
    expect(press("]", { ctrlKey: true, code: "BracketRight" })).toEqual({
      type: "reorder",
      move: "forward",
    });
    expect(press("[", { ctrlKey: true, code: "BracketLeft" })).toEqual({
      type: "reorder",
      move: "backward",
    });
    expect(press("}", { ctrlKey: true, shiftKey: true, code: "BracketRight" })).toEqual({
      type: "reorder",
      move: "front",
    });
    expect(press("{", { metaKey: true, shiftKey: true, code: "BracketLeft" })).toEqual({
      type: "reorder",
      move: "back",
    });
  });

  it("Ctrl or Cmd + Z undoes, and with Shift (or Ctrl+Y) redoes", () => {
    expect(press("z", { ctrlKey: true })).toEqual({ type: "undo" });
    expect(press("z", { metaKey: true })).toEqual({ type: "undo" });
    expect(press("Z", { ctrlKey: true })).toEqual({ type: "undo" });
    expect(press("z", { ctrlKey: true, shiftKey: true })).toEqual({ type: "redo" });
    expect(press("Z", { metaKey: true, shiftKey: true })).toEqual({ type: "redo" });
    expect(press("y", { ctrlKey: true })).toEqual({ type: "redo" });
    expect(press("y", { ctrlKey: true, shiftKey: true })).toBeNull();
  });

  it("ignores everything else, so tool letters and browser shortcuts keep working", () => {
    expect(press("r")).toBeNull();
    expect(press("d")).toBeNull(); // plain D picks the diamond tool
    expect(press("g")).toBeNull();
    expect(press("a")).toBeNull();
    expect(press("Enter")).toBeNull();
    expect(press("c", { ctrlKey: true })).toBeNull(); // copy is handled by the copy event
    expect(press("x", { ctrlKey: true })).toBeNull(); // cut is handled by the cut event
    expect(press("z")).toBeNull();
  });

  it("does not react to a key with Ctrl or Cmd when it has no Ctrl/Cmd shortcut, or with Alt", () => {
    expect(press("Delete", { ctrlKey: true })).toBeNull();
    expect(press("ArrowLeft", { ctrlKey: true })).toBeNull();
    expect(press("ArrowLeft", { altKey: true })).toBeNull();
    expect(press("a", { ctrlKey: true, altKey: true })).toBeNull();
  });
});
