import type { SceneElement } from "@/lib/elements/types";
import { boxCenter } from "@/lib/geometry/box";
import { rotatePoint } from "@/lib/geometry/points";
import type { Point } from "@/lib/geometry/viewport";
import { getSelectionFrame } from "./handles";
import type { ElementPatch } from "./patch";

const TURN = Math.PI * 2;
/** Shift while rotating snaps to steps of this size: 15 degrees. */
const SNAP_STEP = Math.PI / 12;

/** The same angle, but between 0 (included) and a full turn (not included). */
export function normalizeAngle(angle: number): number {
  const rest = angle % TURN;
  const result = rest < 0 ? rest + TURN : rest;
  return result >= TURN ? 0 : result;
}

/**
 * How many radians to turn, given where the pointer was when the drag began (`start`) and where it
 * is now, both seen from the centre of what is turned. Clockwise on screen is positive. With `snap`
 * (Shift) the angle the element ends up with is rounded to a multiple of 15 degrees; `startAngle` is
 * the angle the element had when the drag began.
 */
export function rotationDelta(
  center: Point,
  start: Point,
  pointer: Point,
  options: { snap: boolean; startAngle: number },
): number {
  const before = Math.atan2(start.y - center.y, start.x - center.x);
  const after = Math.atan2(pointer.y - center.y, pointer.x - center.x);
  let delta = after - before;
  // the shortest way round, so crossing the "left" side of the circle does not jump by a full turn
  if (delta > Math.PI) delta -= TURN;
  else if (delta <= -Math.PI) delta += TURN;

  if (options.snap) {
    const snapped = Math.round((options.startAngle + delta) / SNAP_STEP) * SNAP_STEP;
    delta = snapped - options.startAngle;
  }
  return delta;
}

/**
 * Turns the selection by `delta` radians. One element turns around its own centre (only its angle
 * changes). Several elements turn around the centre of all of them: each one is turned and moved
 * round. Pass the elements as they were when the drag began, so a drag can be recomputed from its start.
 */
export function rotateElements(elements: readonly SceneElement[], delta: number): ElementPatch[] {
  if (delta === 0) return [];
  if (elements.length === 1) {
    return [{ id: elements[0].id, changes: { angle: normalizeAngle(elements[0].angle + delta) } }];
  }

  const frame = getSelectionFrame(elements);
  if (!frame) return [];
  const around = boxCenter(frame.box);
  return elements.map((element) => {
    const center = rotatePoint(boxCenter(element), around, delta);
    return {
      id: element.id,
      changes: {
        x: center.x - element.width / 2,
        y: center.y - element.height / 2,
        angle: normalizeAngle(element.angle + delta),
      },
    };
  });
}
