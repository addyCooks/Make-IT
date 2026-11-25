import type { SceneElement } from "@/lib/elements/types";
import type { Point } from "@/lib/geometry/viewport";
import type { ElementPatch } from "./patch";

/** How far one press of an arrow key moves the selection, in scene units. */
const NUDGE = 1;
/** The same with Shift held. */
const NUDGE_BIG = 10;

/**
 * Moves the elements by (dx, dy). Pass the elements as they were when the drag began: each patch is
 * then an absolute position, so a drag can be recomputed from the start on every pointer move.
 * (Points of lines and pen strokes are stored relative to the element, so they do not change.)
 */
export function moveElements(
  elements: readonly SceneElement[],
  dx: number,
  dy: number,
): ElementPatch[] {
  if (dx === 0 && dy === 0) return [];
  return elements.map((element) => ({
    id: element.id,
    changes: { x: element.x + dx, y: element.y + dy },
  }));
}

/** How far an arrow key moves the selection, or null for any other key. Shift = bigger steps. */
export function arrowKeyDelta(key: string, shift: boolean): Point | null {
  const step = shift ? NUDGE_BIG : NUDGE;
  switch (key) {
    case "ArrowLeft":
      return { x: -step, y: 0 };
    case "ArrowRight":
      return { x: step, y: 0 };
    case "ArrowUp":
      return { x: 0, y: -step };
    case "ArrowDown":
      return { x: 0, y: step };
    default:
      return null;
  }
}
