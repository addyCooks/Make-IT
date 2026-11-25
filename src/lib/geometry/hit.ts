import type { Box } from "./box";
import { distance, distanceToSegment } from "./points";
import type { Point } from "./viewport";

/** Is the point inside the box (the edge counts as inside)? */
export function isInsideBox(point: Point, box: Box): boolean {
  return (
    point.x >= box.x &&
    point.x <= box.x + box.width &&
    point.y >= box.y &&
    point.y <= box.y + box.height
  );
}

/** How far the point is from the edge of the rectangle, whether it is inside or outside it. */
export function distanceToRectOutline(point: Point, box: Box): number {
  const right = box.x + box.width;
  const bottom = box.y + box.height;

  if (isInsideBox(point, box)) {
    return Math.min(point.x - box.x, right - point.x, point.y - box.y, bottom - point.y);
  }
  const dx = Math.max(box.x - point.x, 0, point.x - right);
  const dy = Math.max(box.y - point.y, 0, point.y - bottom);
  return Math.hypot(dx, dy);
}

/** How far the point is from the nearest edge of a closed polygon. */
export function distanceToPolygonOutline(point: Point, vertices: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i < vertices.length; i++) {
    const next = vertices[(i + 1) % vertices.length];
    best = Math.min(best, distanceToSegment(point, vertices[i], next));
  }
  return best;
}

/** How far the point is from the nearest part of an open path (a line, an arrow, a pen stroke). */
export function distanceToPolyline(point: Point, points: readonly Point[]): number {
  if (points.length === 0) return Infinity;
  if (points.length === 1) return distance(point, points[0]);
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    best = Math.min(best, distanceToSegment(point, points[i], points[i + 1]));
  }
  return best;
}

/** Is the point inside the ellipse that fills the box? A flat (zero-size) ellipse has no inside. */
export function isInsideEllipse(point: Point, box: Box): boolean {
  const a = box.width / 2;
  const b = box.height / 2;
  if (a === 0 || b === 0) return false;
  const x = (point.x - (box.x + a)) / a;
  const y = (point.y - (box.y + b)) / b;
  return x * x + y * y <= 1;
}

/**
 * How far the point is from the outline of the ellipse that fills the box.
 * Exact for circles and along the axes, and very close near the outline for other points, which is
 * where hit-testing needs it. (It drifts for points far away from a long thin ellipse.)
 */
export function distanceToEllipseOutline(point: Point, box: Box): number {
  const a = box.width / 2;
  const b = box.height / 2;
  if (a === 0 || b === 0) {
    // a flat ellipse is just a line
    return distanceToSegment(
      point,
      { x: box.x, y: box.y },
      { x: box.x + box.width, y: box.y + box.height },
    );
  }

  const x = point.x - (box.x + a);
  const y = point.y - (box.y + b);
  const scaled = Math.sqrt((x / a) ** 2 + (y / b) ** 2); // 1 on the outline, 0 in the centre
  const slope = Math.hypot(x / (a * a), y / (b * b)); // how fast that value changes with distance
  if (slope === 0) return Math.min(a, b); // dead centre: any direction is as good as another
  return (Math.abs(scaled - 1) * scaled) / slope;
}
