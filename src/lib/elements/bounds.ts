import { boundsOfPoints, boxCenter, rectCorners, unionBoxes, type Box } from "@/lib/geometry/box";
import { rotatePoint } from "@/lib/geometry/points";
import type { SceneElement } from "./types";

/**
 * The upright box that holds the element once it is rotated: the box around the four turned corners.
 * Without rotation it is the element's own box. (For a turned line this is the turned box of the line,
 * which is a little bigger than the line itself; that is fine for selecting and for the frame.)
 */
export function getElementBounds(element: SceneElement): Box {
  const box = { x: element.x, y: element.y, width: element.width, height: element.height };
  if (element.angle === 0) return box;
  const center = boxCenter(box);
  return boundsOfPoints(
    rectCorners(box).map((corner) => rotatePoint(corner, center, element.angle)),
  );
}

/** The box around all the elements (each one rotated as drawn), or null when there are none. */
export function getCommonBounds(elements: readonly SceneElement[]): Box | null {
  return unionBoxes(elements.map(getElementBounds));
}
