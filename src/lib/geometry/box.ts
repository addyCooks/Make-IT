import type { Point } from "./viewport";

/** A rectangle: top-left corner plus a size that is never negative. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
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
