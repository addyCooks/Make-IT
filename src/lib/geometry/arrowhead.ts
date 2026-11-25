import { distance } from "./points";
import type { Point } from "./viewport";

const DEFAULT_SPREAD = (25 * Math.PI) / 180;

/**
 * The two end points of an arrowhead's "wings". Draw the head as the path barb A -> tip -> barb B.
 * `from` is the point the arrow comes from (the previous point on the line), `tip` is where it
 * points to, `length` is how long each wing is and `spread` is the angle between a wing and the line.
 * Returns null when `from` and `tip` are on the same spot (there is no direction to point in).
 */
export function arrowheadBarbs(
  from: Point,
  tip: Point,
  length: number,
  spread: number = DEFAULT_SPREAD,
): [Point, Point] | null {
  const span = distance(from, tip);
  if (span === 0) return null;

  // a unit vector pointing back along the line, from the tip towards where the arrow came from
  const backX = (from.x - tip.x) / span;
  const backY = (from.y - tip.y) / span;
  const cos = Math.cos(spread);
  const sin = Math.sin(spread);

  return [
    {
      x: tip.x + length * (backX * cos - backY * sin),
      y: tip.y + length * (backX * sin + backY * cos),
    },
    {
      x: tip.x + length * (backX * cos + backY * sin),
      y: tip.y + length * (-backX * sin + backY * cos),
    },
  ];
}

/** How long the wings of an arrowhead are: bigger for thicker lines, never more than half the segment. */
export function arrowheadLength(strokeWidth: number, segmentLength: number): number {
  return Math.min(10 + strokeWidth * 3, segmentLength / 2);
}
