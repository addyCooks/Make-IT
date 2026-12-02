import { NOTE_SIZE, createElement } from "@/lib/elements/create";
import type { FontFamily, StickyElement } from "@/lib/elements/types";
import type { Point } from "@/lib/geometry/viewport";

/** What to do with the scene when the user finishes writing on a note. */
export type NoteEditResult =
  | { type: "none" }
  | { type: "create"; element: StickyElement }
  | { type: "update"; id: string; changes: { text: string } }
  | { type: "delete"; id: string };

/**
 * Decides what happens when the note editor closes, as a plain result for the caller to apply. The same rules as for text:
 * - a new note with words becomes an element at `at` with the given colour and tilt (with no words, nothing happens)
 * - an existing note gets its new words, or is deleted when they were all taken out, or is left alone when unchanged
 * Spaces and new lines at the very end are dropped.
 */
export function finishNoteEdit(input: {
  existing: StickyElement | null;
  /** The top-left corner of a new note. */
  at: Point;
  text: string;
  /** The paper colour and the tilt of a new note (an existing note keeps its own). */
  background: string;
  angle: number;
  /** The font of a new note (the one chosen last). */
  fontFamily?: FontFamily;
}): NoteEditResult {
  const { existing, at } = input;
  const text = input.text.replace(/\s+$/, "");

  if (existing) {
    if (text.trim() === "") return { type: "delete", id: existing.id };
    if (text === existing.text) return { type: "none" };
    return { type: "update", id: existing.id, changes: { text } };
  }

  if (text.trim() === "") return { type: "none" };
  const element = createElement("sticky", {
    x: at.x,
    y: at.y,
    width: NOTE_SIZE,
    height: NOTE_SIZE,
    text,
    backgroundColor: input.background,
    angle: input.angle,
    ...(input.fontFamily ? { fontFamily: input.fontFamily } : {}),
  });
  return { type: "create", element };
}
