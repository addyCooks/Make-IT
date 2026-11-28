import { describe, expect, it } from "vitest";
import { shortcutFor } from "./shortcuts";
import { SHORTCUT_GROUPS, isHelpKey } from "./shortcutHelp";
import { TOOLS } from "./tools";

const all = SHORTCUT_GROUPS.flatMap((group) => group.items);

describe("the shortcut help", () => {
  it("has groups with a title and something in them, and no title twice", () => {
    const titles = SHORTCUT_GROUPS.map((group) => group.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const group of SHORTCUT_GROUPS) {
      expect(group.title.length).toBeGreaterThan(2);
      expect(group.items.length).toBeGreaterThan(0);
    }
  });

  it("describes every shortcut with a label and at least one real key combination", () => {
    for (const item of all) {
      expect(item.label.length).toBeGreaterThan(2);
      expect(item.keys.length).toBeGreaterThan(0);
      for (const combination of item.keys) {
        expect(combination.length).toBeGreaterThan(0);
        for (const cap of combination) expect(cap.trim()).not.toBe("");
      }
    }
  });

  it("lists every tool of the toolbar with all the keys that pick it", () => {
    const tools = SHORTCUT_GROUPS.find((group) => group.title === "Tools")!;
    for (const info of TOOLS) {
      const item = tools.items.find((entry) => entry.label.startsWith(info.label));
      expect(item, `${info.label} is not in the help`).toBeDefined();
      expect(item!.keys.map((combination) => combination.join("")).sort()).toEqual(
        info.keys.map((key) => key.toUpperCase()).sort(),
      );
    }
  });

  it("lists the board's editing shortcuts, so the help can not drift from what the keys do", () => {
    const probed = all.filter((item) => item.probe);
    expect(probed.length).toBeGreaterThanOrEqual(11);
    for (const item of probed) {
      expect(shortcutFor(item.probe!), `"${item.label}" does nothing`).not.toBeNull();
    }
  });

  it("explains the clipboard, the view and the text box, and how to open the help itself", () => {
    const labels = all.map((item) => item.label.toLowerCase()).join(" | ");
    for (const word of [
      "copy",
      "cut",
      "paste",
      "undo",
      "redo",
      "pan",
      "zoom",
      "new line",
      "this help",
    ]) {
      expect(labels).toContain(word);
    }
  });
});

describe("isHelpKey", () => {
  const press = (
    key: string,
    extra: Partial<Record<"ctrlKey" | "metaKey" | "altKey", boolean>> = {},
  ) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...extra,
  });

  it("is the question mark, on its own", () => {
    expect(isHelpKey(press("?"))).toBe(true);
  });

  it("is not any other key, or a question mark with Ctrl, Cmd or Alt", () => {
    expect(isHelpKey(press("/"))).toBe(false);
    expect(isHelpKey(press("h"))).toBe(false);
    expect(isHelpKey(press("?", { ctrlKey: true }))).toBe(false);
    expect(isHelpKey(press("?", { metaKey: true }))).toBe(false);
    expect(isHelpKey(press("?", { altKey: true }))).toBe(false);
  });
});
