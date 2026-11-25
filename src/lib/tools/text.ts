import { createElement } from "@/lib/elements/create";
import type { TextElement } from "@/lib/elements/types";
import type { Point } from "@/lib/geometry/viewport";
import { layoutText } from "@/lib/render/textLayout";

/** What to do with the scene when the user finishes typing. */
export type TextEditResult =
  | { type: "none" }
  | { type: "create"; element: TextElement }
  | { type: "update"; id: string; changes: { text: string; width: number; height: number } }
  | { type: "delete"; id: string };

/**
 * Decides what happens when the text editor closes, as a plain result for the caller to apply.
 * - new text: create an element where the user clicked, sized to its text (nothing if it is empty)
 * - existing text: update it, or delete it if it was emptied, or do nothing if it did not change
 * Spaces and new lines at the very end are dropped; they only make the box taller for nothing.
 * `measureLine` tells how wide a line is (the browser asks a canvas; tests pass a fake).
 */
export function finishTextEdit(input: {
  existing: TextElement | null;
  at: Point;
  text: string;
  measureLine: (line: string) => number;
}): TextEditResult {
  const { existing, at, measureLine } = input;
  const text = input.text.replace(/\s+$/, "");

  if (existing) {
    if (text === "") return { type: "delete", id: existing.id };
    if (text === existing.text) return { type: "none" };
    const { width, height } = layoutText(text, existing.fontSize, existing.lineHeight, measureLine);
    return { type: "update", id: existing.id, changes: { text, width, height } };
  }

  if (text === "") return { type: "none" };
  const element = createElement("text", { x: at.x, y: at.y, text });
  const { width, height } = layoutText(text, element.fontSize, element.lineHeight, measureLine);
  return { type: "create", element: { ...element, width, height } };
}
