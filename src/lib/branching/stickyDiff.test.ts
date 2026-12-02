import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { changedFields, describeChange, describeFields, elementLabel } from "./diff";

const note = (props = {}) => createElement("sticky", { id: "n", x: 0, y: 0, ...props });

describe("sticky notes in the branch compare", () => {
  it("are called a sticky note, with the first words in quotes", () => {
    expect(elementLabel(note({ text: "Buy milk" }))).toBe('Sticky note "Buy milk"');
    expect(elementLabel(note())).toBe("Sticky note");
    expect(elementLabel(note({ text: "x ".repeat(40) }))).toMatch(/^Sticky note "x x x.*…"$/);
  });

  it("say what happened to them in a line", () => {
    const paper = note({ text: "Buy milk" });
    expect(describeChange({ kind: "added", element: paper })).toBe('Sticky note "Buy milk" added');
    expect(describeChange({ kind: "changed", element: paper, fields: ["text", "angle"] })).toBe(
      'Sticky note "Buy milk" text, rotated',
    );
  });

  it("count a new colour as a restyle and new words as a text change", () => {
    const before = note({ text: "Buy milk" });
    const after = { ...before, text: "Buy bread", backgroundColor: "#ffc9de", version: 2 };
    const fields = changedFields(before, after);
    expect(describeFields(fields).sort()).toEqual(["restyled", "text"]);
  });
});
