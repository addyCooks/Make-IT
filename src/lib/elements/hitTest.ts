import { diamondCorners } from "@/lib/geometry/box";
import {
  distanceToEllipseOutline,
  distanceToPolygonOutline,
  distanceToPolyline,
  distanceToRectOutline,
  isInsideBox,
  isInsideEllipse,
} from "@/lib/geometry/hit";
import { pointInPolygon, rotatePoint } from "@/lib/geometry/points";
import type { Point } from "@/lib/geometry/viewport";
import { candidatesNearPoint } from "@/lib/spatial/sceneIndex";
import { toAbsolutePoints } from "./linear";
import type { SceneElement } from "./types";

/**
 * Is `point` (in scene coordinates) on this element?
 *
 * - Shapes: on the outline, or anywhere inside when they have a background colour. An unfilled
 *   shape is only hit on its outline, so you can click through it to what is behind.
 * - Lines, arrows and pen strokes: near the path.
 * - Text and sticky notes: anywhere inside their box (a note is solid paper).
 *
 * The line itself counts as half the stroke width on each side, and `tolerance` (in scene units)
 * makes thin lines easier to hit; the caller usually passes a few screen pixels divided by the zoom.
 * Deleted elements are never hit.
 */
export function hitTestElement(element: SceneElement, point: Point, tolerance = 0): boolean {
  if (element.isDeleted) return false;

  // Undo the element's rotation on the point, so we can test against the unrotated shape.
  const center = { x: element.x + element.width / 2, y: element.y + element.height / 2 };
  const local = rotatePoint(point, center, -element.angle);

  const box = { x: element.x, y: element.y, width: element.width, height: element.height };
  const reach = tolerance + element.strokeWidth / 2;
  const filled = element.backgroundColor !== "transparent";

  switch (element.type) {
    case "rectangle":
      return (filled && isInsideBox(local, box)) || distanceToRectOutline(local, box) <= reach;

    case "diamond": {
      const corners = diamondCorners(box);
      return (
        (filled && pointInPolygon(local, corners)) ||
        distanceToPolygonOutline(local, corners) <= reach
      );
    }

    case "ellipse":
      return (
        (filled && isInsideEllipse(local, box)) || distanceToEllipseOutline(local, box) <= reach
      );

    case "line":
    case "arrow":
    case "pen":
      return distanceToPolyline(local, toAbsolutePoints(element)) <= reach;

    case "text":
    case "sticky":
      return isInsideBox(local, {
        x: box.x - tolerance,
        y: box.y - tolerance,
        width: box.width + 2 * tolerance,
        height: box.height + 2 * tolerance,
      });
  }
}

/**
 * The topmost element at `point`: the last one in the list that is hit. Null if there is none.
 * On a big board only the elements near the point are tested (see `candidatesNearPoint`).
 */
export function getElementAtPoint(
  elements: readonly SceneElement[],
  point: Point,
  tolerance = 0,
): SceneElement | null {
  const candidates = candidatesNearPoint(elements, point, tolerance);
  for (let i = candidates.length - 1; i >= 0; i--) {
    if (hitTestElement(candidates[i], point, tolerance)) return candidates[i];
  }
  return null;
}
