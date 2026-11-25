import type { Point } from "./viewport";

/** A rectangle: top-left corner plus a size that is never negative. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The middle of the box. */
export function boxCenter(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Is `inner` completely inside `outer`? A box that touches the edge still counts as inside. */
export function boxContainsBox(outer: Box, inner: Box): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

/** Do the two boxes share any area (or touch)? */
export function boxesOverlap(a: Box, b: Box): boolean {
  return (
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
  );
}

/** The smallest box around all the boxes, or null when there are none. */
export function unionBoxes(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const box of boxes) {
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** The four corners of a rectangle, clockwise from the top-left. */
export function rectCorners(box: Box): Point[] {
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    { x: box.x, y: box.y + box.height },
  ];
}

/** The four corners of the diamond that fits in the box: the middle of each side, from the top. */
export function diamondCorners(box: Box): Point[] {
  return [
    { x: box.x + box.width / 2, y: box.y },
    { x: box.x + box.width, y: box.y + box.height / 2 },
    { x: box.x + box.width / 2, y: box.y + box.height },
    { x: box.x, y: box.y + box.height / 2 },
  ];
}

/** The smallest box that contains all the points. No points gives an empty box at the origin. */
export function boundsOfPoints(points: readonly Point[]): Box {
  if (points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * The box you get by pressing at `start` and dragging to `current`, whichever direction you drag.
 * With `keepSquare` (Shift) both sides become the longer one, growing in the direction of the drag,
 * so a rectangle becomes a square and an ellipse becomes a circle.
 */
export function boxFromDrag(start: Point, current: Point, keepSquare: boolean): Box {
  let endX = current.x;
  let endY = current.y;
  if (keepSquare) {
    const dx = current.x - start.x;
    const dy = current.y - start.y;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    endX = start.x + (dx < 0 ? -side : side);
    endY = start.y + (dy < 0 ? -side : side);
  }
  return {
    x: Math.min(start.x, endX),
    y: Math.min(start.y, endY),
    width: Math.abs(endX - start.x),
    height: Math.abs(endY - start.y),
  };
}
