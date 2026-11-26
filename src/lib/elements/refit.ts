import { fontString } from "@/lib/render/fonts";
import { layoutText } from "@/lib/render/textLayout";
import { applyPatches } from "@/lib/scene/patch";
import { updateBoundArrows } from "./binding";
import { updateElement } from "./create";
import type { SceneElement } from "./types";

/** A text box that is off by less than this is left as it is. */
const TOLERANCE = 0.5;

/**
 * Makes every text box fit its words in the font it is drawn with now. A board saved (or a file made)
 * when the handwriting font was something else has boxes with the old letter widths; this measures
 * them again, keeping each text's top-left corner, and moves arrows that are attached to a text whose
 * box changed. `measure` tells how wide a piece of text is in a CSS font. Nothing else changes, and if
 * every box already fits the very same list comes back.
 */
export function refitTexts(
  elements: readonly SceneElement[],
  measure: (text: string, font: string) => number,
): readonly SceneElement[] {
  const changed = new Set<string>();
  const fitted = elements.map((element) => {
    if (element.type !== "text" || element.isDeleted) return element;
    const font = fontString(element.fontFamily, element.fontSize);
    const layout = layoutText(element.text, element.fontSize, element.lineHeight, (line) =>
      measure(line, font),
    );
    const fits =
      Math.abs(layout.width - element.width) <= TOLERANCE &&
      Math.abs(layout.height - element.height) <= TOLERANCE;
    if (fits) return element;
    changed.add(element.id);
    return updateElement(element, { width: layout.width, height: layout.height });
  });
  if (changed.size === 0) return elements;
  return applyPatches(fitted, updateBoundArrows(fitted, changed));
}
