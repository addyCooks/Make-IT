import { getElementAtPoint } from "@/lib/elements/hitTest";
import type { SceneElement } from "@/lib/elements/types";
import { boxCenter } from "@/lib/geometry/box";
import { isInsideBox } from "@/lib/geometry/hit";
import { rotatePoint } from "@/lib/geometry/points";
import type { Point } from "@/lib/geometry/viewport";
import {
  FRAME_PAD_PX,
  getHandles,
  getSelectionFrame,
  handleHitRadius,
  handleKindsFor,
  handleLayout,
  hitHandle,
  paddedBox,
  type Frame,
  type HandleLayout,
  type HandleName,
} from "./handles";

/** How close (in screen pixels) a press must be to a line or outline to count as touching it. */
export const CLICK_TOLERANCE_PX = 6;

/** What a press of the mouse button landed on. */
export type PressTarget =
  | {
      type: "handle";
      handle: HandleName;
      /** The frame the handle belongs to, and how it was laid out. */
      frame: Frame;
      layout: HandleLayout;
      /** Where the handle is, in scene coordinates. */
      handlePosition: Point;
    }
  | { type: "element"; element: SceneElement }
  /** Inside the frame around the selection, but on no element: it still drags the selection. */
  | { type: "selection" }
  | { type: "empty" };

/**
 * Decides what is at `point` (scene coordinates), most specific first: a handle of the current
 * selection, then the topmost element, then the inside of the selection's frame, then empty canvas.
 */
export function pressTarget(
  elements: readonly SceneElement[],
  selectedIds: readonly string[],
  point: Point,
  zoom: number,
  options: { handleReachPx?: number } = {},
): PressTarget {
  const wanted = new Set(selectedIds);
  const selected = elements.filter((element) => !element.isDeleted && wanted.has(element.id));
  const frame = getSelectionFrame(selected);

  if (frame) {
    const layout = handleLayout(zoom, handleKindsFor(selected));
    const handle = hitHandle(frame, point, {
      ...layout,
      radius: handleHitRadius(zoom, options.handleReachPx),
    });
    if (handle) {
      const found = getHandles(frame, layout).find((h) => h.name === handle)!;
      return { type: "handle", handle, frame, layout, handlePosition: found.position };
    }
  }

  const element = getElementAtPoint(elements, point, CLICK_TOLERANCE_PX / zoom);
  if (element) return { type: "element", element };

  if (frame) {
    const local = rotatePoint(point, boxCenter(frame.box), -frame.angle);
    if (isInsideBox(local, paddedBox(frame.box, FRAME_PAD_PX / zoom))) return { type: "selection" };
  }
  return { type: "empty" };
}
