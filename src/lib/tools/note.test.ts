import { describe, expect, it } from "vitest";
import { NOTE_SIZE, createElement } from "@/lib/elements/create";
import { finishNoteEdit } from "./note";

const at = { x: 40, y: 60 };
const look = { background: "#ffc9de", angle: 0.03 };

describe("finishNoteEdit", () => {
  it("does nothing for a new note with nothing written in it", () => {
    expect(finishNoteEdit({ existing: null, at, text: "", ...look })).toEqual({ type: "none" });
    expect(finishNoteEdit({ existing: null, at, text: "  \n ", ...look })).toEqual({
      type: "none",
    });
  });

  it("makes a note where it was started, with its colour and tilt", () => {
    const result = finishNoteEdit({ existing: null, at, text: "Buy milk", ...look });
    expect(result.type).toBe("create");
    if (result.type !== "create") return;
    expect(result.element).toMatchObject({
      type: "sticky",
      x: 40,
      y: 60,
      width: NOTE_SIZE,
      height: NOTE_SIZE,
      text: "Buy milk",
      backgroundColor: "#ffc9de",
      angle: 0.03,
      fontFamily: "hand",
    });
  });

  it("writes a new note in the font that was chosen last", () => {
    const result = finishNoteEdit({ existing: null, at, text: "Hi", ...look, fontFamily: "mono" });
    expect(result.type === "create" && result.element.fontFamily).toBe("mono");
  });

  it("drops spaces and new lines at the end of the words", () => {
    const result = finishNoteEdit({ existing: null, at, text: "Buy milk \n\n", ...look });
    expect(result.type === "create" && result.element.text).toBe("Buy milk");
  });

  const existing = createElement("sticky", { x: 0, y: 0, text: "Buy milk", angle: 0.02 });

  it("changes nothing when the words are the same", () => {
    expect(finishNoteEdit({ existing, at, text: "Buy milk", ...look })).toEqual({ type: "none" });
    expect(finishNoteEdit({ existing, at, text: "Buy milk  ", ...look })).toEqual({ type: "none" });
  });

  it("updates only the words of a note that was changed", () => {
    expect(finishNoteEdit({ existing, at, text: "Buy bread", ...look })).toEqual({
      type: "update",
      id: existing.id,
      changes: { text: "Buy bread" },
    });
  });

  it("deletes a note whose words were all taken out", () => {
    expect(finishNoteEdit({ existing, at, text: " ", ...look })).toEqual({
      type: "delete",
      id: existing.id,
    });
  });
});
