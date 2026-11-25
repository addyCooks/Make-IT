import type { SceneElement } from "@/lib/elements/types";
import { boxCenter } from "@/lib/geometry/box";
import { rotatePoint } from "@/lib/geometry/points";
import type { Point } from "@/lib/geometry/viewport";
import { getSelectionFrame, HANDLE_DIRECTIONS, type ResizeHandle } from "./handles";
import type { ElementPatch } from "./patch";

/** An element is never made smaller than this in a direction (scene units). It does not flip over. */
export const MIN_ELEMENT_SIZE = 2;
const MIN_FONT_SIZE = 4;

export interface ResizeOptions {
  /** Shift: keep the proportions. */
  keepRatio: boolean;
  /** Alt: grow or shrink on both sides, around the centre. */
  fromCenter: boolean;
  /** How far the handle sits outside the box (the same value the handles were laid out with). */
  pad: number;
}

/**
 * Resizes the selection by dragging one of its handles to `pointer` (a scene position, where the
 * handle should end up). Pass the elements as they were when the drag began: the patches are then
 * absolute, and a drag can be recomputed from the start on every pointer move.
 *
 * - One element is resized in its own (turned) directions, and the side opposite the handle stays put.
 * - Several elements are resized as one: every element is scaled and moved with the box around them.
 * - Lines and pen strokes stretch their points, text scales its font size, and the line width never changes.
 * - A direction in which the box has no size at all (a flat line) is left alone.
 */
export function resizeElements(
  elements: readonly SceneElement[],
  handle: ResizeHandle,
  pointer: Point,
  options: ResizeOptions,
): ElementPatch[] {
  const frame = getSelectionFrame(elements);
  if (!frame) return [];
  const { box, angle } = frame;
  const center = boxCenter(box);
  const direction = HANDLE_DIRECTIONS[handle];

  // The pointer in the frame's own, unturned space, minus the handle's padding: now it is a point
  // on the (unpadded) edge that the handle pulls.
  const turnedBack = rotatePoint(pointer, center, -angle);
  const target = {
    x: turnedBack.x - direction.x * options.pad,
    y: turnedBack.y - direction.y * options.pad,
  };

  const textOnly = elements.length === 1 && elements[0].type === "text";
  const keepRatio = (options.keepRatio || textOnly) && box.width > 0 && box.height > 0;

  // The new size in each direction the handle pulls in.
  const newSize = (
    pull: number,
    start: number,
    size: number,
    centre: number,
    pointerAt: number,
  ): number => {
    if (pull === 0 || size === 0) return size;
    const fixed = options.fromCenter ? centre : pull > 0 ? start : start + size;
    const factor = options.fromCenter ? 2 : 1;
    return Math.max(MIN_ELEMENT_SIZE, factor * pull * (pointerAt - fixed));
  };
  let width = newSize(direction.x, box.x, box.width, center.x, target.x);
  let height = newSize(direction.y, box.y, box.height, center.y, target.y);

  if (keepRatio) {
    const scaleX = width / box.width;
    const scaleY = height / box.height;
    const pulledBoth = direction.x !== 0 && direction.y !== 0;
    let scale = pulledBoth ? Math.max(scaleX, scaleY) : direction.x !== 0 ? scaleX : scaleY;
    scale = Math.max(scale, MIN_ELEMENT_SIZE / box.width, MIN_ELEMENT_SIZE / box.height);
    width = box.width * scale;
    height = box.height * scale;
  }

  // The point of the frame that stays where it is: the opposite side or corner, or the centre.
  const fixedLocal = {
    x:
      direction.x === 0 || options.fromCenter
        ? center.x
        : direction.x > 0
          ? box.x
          : box.x + box.width,
    y:
      direction.y === 0 || options.fromCenter
        ? center.y
        : direction.y > 0
          ? box.y
          : box.y + box.height,
  };
  const newCenterLocal = {
    x:
      direction.x === 0 || options.fromCenter ? center.x : fixedLocal.x + (direction.x * width) / 2,
    y:
      direction.y === 0 || options.fromCenter
        ? center.y
        : fixedLocal.y + (direction.y * height) / 2,
  };
  // Back to the scene: the fixed point stays put on screen, and the new centre is offset from it.
  const fixedScene = rotatePoint(fixedLocal, center, angle);
  const offset = rotatePoint(
    { x: newCenterLocal.x - fixedLocal.x, y: newCenterLocal.y - fixedLocal.y },
    { x: 0, y: 0 },
    angle,
  );
  const newBox = {
    x: fixedScene.x + offset.x - width / 2,
    y: fixedScene.y + offset.y - height / 2,
    width,
    height,
  };

  const scaleX = box.width > 0 ? width / box.width : 1;
  const scaleY = box.height > 0 ? height / box.height : 1;

  const textScale = (scaleX + scaleY) / 2; // text keeps its proportions, so it scales evenly

  return elements.map((element) => {
    // A single element simply becomes the new box. With several, each keeps its relative place and
    // size inside the box: its centre moves with the box, and it is scaled with it.
    let geometry = newBox;
    if (elements.length > 1) {
      const sx = element.type === "text" ? textScale : scaleX;
      const sy = element.type === "text" ? textScale : scaleY;
      const elementCenter = boxCenter(element);
      const newWidth = element.width * sx;
      const newHeight = element.height * sy;
      geometry = {
        x: newBox.x + (elementCenter.x - box.x) * scaleX - newWidth / 2,
        y: newBox.y + (elementCenter.y - box.y) * scaleY - newHeight / 2,
        width: newWidth,
        height: newHeight,
      };
    }

    const changes: Record<string, unknown> = { ...geometry };
    if (element.type === "line" || element.type === "arrow" || element.type === "pen") {
      changes.points = element.points.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY }));
    } else if (element.type === "text") {
      changes.fontSize = Math.max(MIN_FONT_SIZE, element.fontSize * textScale);
    }
    return { id: element.id, changes } as ElementPatch;
  });
}
