import { distance } from "./points";
import type { Point } from "./viewport";

/** Rounds to 3 decimals so paths do not contain numbers like 7.0710678118654755. */
function format(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/** The point `amount` away from `from`, on the way to `to`. */
function along(from: Point, to: Point, amount: number): Point {
  const length = distance(from, to);
  if (length === 0 || amount === 0) return from;
  return {
    x: from.x + ((to.x - from.x) / length) * amount,
    y: from.y + ((to.y - from.y) / length) * amount,
  };
}

/** How round the corners of a rectangle or diamond of this size are: a quarter of the short side, at most 32. */
export function cornerRadius(width: number, height: number): number {
  return Math.min(32, Math.min(width, height) / 4);
}

/**
 * How round the corners of a diamond are. Much smaller than for a rectangle: a diamond's corners are
 * sharp points, and a big radius would turn it into a blob. An eighth of the short side, at most 16.
 */
export function diamondCornerRadius(width: number, height: number): number {
  return Math.min(16, Math.min(width, height) / 8);
}

/**
 * An SVG path for a closed polygon whose corners are rounded with the given radius.
 * Each corner is cut back by the radius along both edges and joined with a smooth curve.
 * The radius is limited to half of the shorter neighbouring edge, so rounded corners never overlap.
 */
export function roundedPolygonPath(vertices: readonly Point[], radius: number): string {
  const count = vertices.length;
  if (count === 0) return "";

  const point = (p: Point) => `${format(p.x)} ${format(p.y)}`;

  if (radius <= 0) {
    const [first, ...rest] = vertices;
    return [`M ${point(first)}`, ...rest.map((v) => `L ${point(v)}`), "Z"].join(" ");
  }

  // for each corner: where the curve starts (on the incoming edge) and where it ends (on the outgoing one)
  const corners = vertices.map((vertex, i) => {
    const previous = vertices[(i - 1 + count) % count];
    const next = vertices[(i + 1) % count];
    const r = Math.min(radius, distance(vertex, previous) / 2, distance(vertex, next) / 2);
    return { vertex, entry: along(vertex, previous, r), exit: along(vertex, next, r) };
  });

  const parts = [`M ${point(corners[0].exit)}`];
  for (let i = 1; i < count; i++) {
    const { vertex, entry, exit } = corners[i];
    parts.push(`L ${point(entry)}`, `Q ${point(vertex)} ${point(exit)}`);
  }
  const first = corners[0];
  parts.push(`L ${point(first.entry)}`, `Q ${point(first.vertex)} ${point(first.exit)}`, "Z");
  return parts.join(" ");
}
