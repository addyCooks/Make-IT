import type { ElementType, SceneElement } from "@/lib/elements/types";
import type { ElementPatch } from "@/lib/scene/patch";
import { PASTEL_COLORS, pickPastel, type PastelName } from "./palette";
import { appliesTo, type StyleChange } from "./properties";

/**
 * The style for a new shape, with the pastel as its background. The fill style stays the one that was used last
 * (solid, unless somebody picked hatching). Lines, arrows, pen strokes and text have no fill, so they come back unchanged.
 */
export function withRandomFill(
  type: ElementType,
  style: StyleChange,
  pastel: PastelName,
): StyleChange {
  if (!appliesTo("backgroundColor", type)) return style;
  return {
    ...style,
    backgroundColor: PASTEL_COLORS[pastel],
    fillStyle: style.fillStyle ?? "solid",
  };
}

/**
 * Gives every live shape that can have a fill its own random pastel (the Random swatch on a selection). Neighbours never
 * match, and the first one differs from `previous`, the colour given just before. `last` is the colour given last,
 * to remember for the next pick (or `previous` again when there was nothing to colour).
 */
export function shuffleFills(
  elements: readonly SceneElement[],
  random: () => number,
  previous: PastelName | null,
): { patches: ElementPatch[]; last: PastelName | null } {
  const patches: ElementPatch[] = [];
  let last = previous;
  for (const element of elements) {
    if (element.isDeleted || !appliesTo("backgroundColor", element.type)) continue;
    last = pickPastel(random, last);
    // only shapes have a fill pattern; a note is just coloured paper
    const changes = appliesTo("fillStyle", element.type)
      ? { backgroundColor: PASTEL_COLORS[last], fillStyle: "solid" as const }
      : { backgroundColor: PASTEL_COLORS[last] };
    patches.push({ id: element.id, changes });
  }
  return { patches, last };
}
