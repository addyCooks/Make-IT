import { getStroke } from "perfect-freehand";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { PenElement } from "@/lib/elements/types";

/**
 * The outline of a freehand stroke as a polygon, in scene coordinates. perfect-freehand turns the
 * raw mouse points into a smooth shape that is thicker where you moved slowly and thinner where you
 * moved fast, like a real pen. Filling this polygon draws the stroke.
 */
export function getPenOutline(element: PenElement): [number, number][] {
  if (element.points.length === 0) return [];
  const points = toAbsolutePoints(element).map((p) => [p.x, p.y]);
  return getStroke(points, {
    size: element.strokeWidth * 3,
    thinning: 0.5,
    smoothing: 0.5,
    streamline: 0.5,
    simulatePressure: true, // a mouse has no pressure, so guess it from the speed
    last: true,
  }) as [number, number][];
}

const round = (value: number) => String(Math.round(value * 100) / 100);

/**
 * An SVG path that goes smoothly round a polygon: a curve from the middle of one side to the middle
 * of the next, using the corner between them as the control point. Gives rounded, flowing edges.
 */
export function outlineToPath(outline: readonly (readonly number[])[]): string {
  const count = outline.length;
  if (count === 0) return "";

  const middle = (a: readonly number[], b: readonly number[]) => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
  ];
  const start = middle(outline[count - 1], outline[0]);
  const parts = [`M ${round(start[0])} ${round(start[1])}`];
  for (let i = 0; i < count; i++) {
    const corner = outline[i];
    const end = middle(corner, outline[(i + 1) % count]);
    parts.push(`Q ${round(corner[0])} ${round(corner[1])} ${round(end[0])} ${round(end[1])}`);
  }
  parts.push("Z");
  return parts.join(" ");
}
