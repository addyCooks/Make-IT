import { boxFromDrag, type Box } from "@/lib/geometry/box";
import { snapToAngle } from "@/lib/geometry/points";
import type { Point } from "@/lib/geometry/viewport";
import { normalizePoints } from "@/lib/elements/linear";

/** The tools where you press, drag and let go. */
export type DragTool = "rectangle" | "diamond" | "ellipse" | "line" | "arrow";

/** The fields to set on the element being drawn: its box, and its points for lines and arrows. */
export type DragChanges = Box | (Box & { points: Point[] });

/**
 * What the element looks like while the pointer is at `current` and the drag started at `start`
 * (both in scene coordinates). Shift keeps shapes square or round, and snaps lines and arrows to
 * the nearest 15 degrees.
 */
export function dragChanges(
  type: DragTool,
  start: Point,
  current: Point,
  shift: boolean,
): DragChanges {
  if (type === "line" || type === "arrow") {
    const end = shift ? snapToAngle(start, current) : current;
    return normalizePoints([start, end]);
  }
  return boxFromDrag(start, current, shift);
}

/** What a pen stroke looks like after drawing through these points (scene coordinates). */
export function penChanges(points: readonly Point[]): Box & { points: Point[] } {
  return normalizePoints(points);
}
