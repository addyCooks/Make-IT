import type { Point } from "./viewport";

/** Straight-line distance between two points. */
export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Turns `point` by `angle` radians around `center` (positive = clockwise on screen, y points down). */
export function rotatePoint(point: Point, center: Point, angle: number): Point {
  if (angle === 0) return { x: point.x, y: point.y };
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

/** The shortest distance from `point` to the segment a-b (the segment has ends; it is not an endless line). */
export function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return distance(point, a);

  // how far along a-b the closest spot is: 0 = at a, 1 = at b
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return distance(point, { x: a.x + t * dx, y: a.y + t * dy });
}

/**
 * Is the point inside the polygon? Counts how many polygon edges a ray going right from the point
 * crosses: an odd number means inside. Works for concave shapes too.
 */
export function pointInPolygon(point: Point, vertices: readonly Point[]): boolean {
  if (vertices.length < 3) return false;
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[i];
    const b = vertices[j];
    const crossesHeight = a.y > point.y !== b.y > point.y;
    if (crossesHeight && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

const FIFTEEN_DEGREES = Math.PI / 12;

/**
 * Moves `point` so the line from `origin` to it points in the nearest multiple of `step` radians
 * (15 degrees by default), keeping the line's length. This is what Shift does while drawing a line.
 */
export function snapToAngle(origin: Point, point: Point, step: number = FIFTEEN_DEGREES): Point {
  const length = distance(origin, point);
  if (length === 0) return { x: point.x, y: point.y };
  const angle = Math.atan2(point.y - origin.y, point.x - origin.x);
  const snapped = Math.round(angle / step) * step;
  return {
    x: origin.x + Math.cos(snapped) * length,
    y: origin.y + Math.sin(snapped) * length,
  };
}
