import { getCommonBounds } from "@/lib/elements/bounds";
import type { SceneElement } from "@/lib/elements/types";
import type { Box } from "@/lib/geometry/box";

/** The empty margin around an exported picture, in scene units. */
export const EXPORT_PADDING = 16;

/**
 * The part of the scene to export: the box around the live elements (turned ones as they are drawn)
 * plus `padding` all round, and a bit more for the thickest line, which sticks out past the edge of
 * its box. Null when there is nothing to export.
 */
export function exportBounds(
  elements: readonly SceneElement[],
  padding: number = EXPORT_PADDING,
): Box | null {
  const live = elements.filter((element) => !element.isDeleted);
  const box = getCommonBounds(live);
  if (!box) return null;
  const margin = padding + Math.max(...live.map((element) => element.strokeWidth));
  return {
    x: box.x - margin,
    y: box.y - margin,
    width: box.width + 2 * margin,
    height: box.height + 2 * margin,
  };
}
