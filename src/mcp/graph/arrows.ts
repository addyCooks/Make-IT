import { CLEARANCE, segmentTouchesBox, type Box, type Spot } from "./layout";

// The geometry of arrows: where a pair of arrows bows out, and where the words of an arrow go. Pure functions.

/** How far two arrows that go opposite ways between the same boxes bow away from each other. */
export const BOW = 34;
/** The font size of the words along an arrow (a little smaller than the words in a box). */
export const ARROW_LABEL_FONT_SIZE = 16;
/** The most the centre of an arrow's words may be from the arrow: the reader of the board looks this far. */
const LABEL_REACH = 34;
/** The furthest the middle of the words may be moved from the arrow (the board reader looks 40 away). */
const MOST_REACH = 38;

/** A point that lies `distance` off to one side of the straight line between two points, halfway along it. `side` is 1 or -1. */
export function bowPoint(from: Spot, to: Spot, side: 1 | -1, distance: number = BOW): Spot {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return {
    x: (from.x + to.x) / 2 + (-dy / length) * distance * side,
    y: (from.y + to.y) / 2 + (dx / length) * distance * side,
  };
}

/** The point halfway along a path, and the direction the path runs there (a unit vector). */
export function middleOfPath(points: readonly Spot[]): { at: Spot; direction: Spot } {
  return pointAlong(points, 0.5);
}

/** The point a fraction (0 to 1) of the way along a path, and the direction the path runs there (a unit vector). */
export function pointAlong(
  points: readonly Spot[],
  fraction: number,
): { at: Spot; direction: Spot } {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let remaining = lengths.reduce((sum, length) => sum + length, 0) * fraction;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] === 0 ? 0 : Math.min(1, remaining / lengths[i]);
      const a = points[i];
      const b = points[i + 1];
      const length = lengths[i] || 1;
      return {
        at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        direction: { x: (b.x - a.x) / length, y: (b.y - a.y) / length },
      };
    }
    remaining -= lengths[i];
  }
  return { at: points[0], direction: { x: 1, y: 0 } };
}

/**
 * The top-left corner for the words of an arrow, `size` big. They sit just off the arrow, on its upper side (or, for
 * an arrow that bows, on the outside of the bow), never on top of it, and never so far that they stop belonging to it.
 * `along` is how far along the arrow they sit (0.5 is the middle), `flip` puts them on the other side and `spread` moves
 * them further from it (1 is as near as they can be).
 */
export function arrowLabelCorner(
  points: readonly Spot[],
  size: { width: number; height: number },
  outward: Spot | null,
  along = 0.5,
  flip = false,
  spread = 1,
): Spot {
  const { at, direction } = pointAlong(points, along);
  let normal = { x: -direction.y, y: direction.x };
  if (outward) {
    if (normal.x * outward.x + normal.y * outward.y < 0) normal = { x: -normal.x, y: -normal.y };
  } else if (normal.y > 0 || (normal.y === 0 && normal.x < 0)) {
    normal = { x: -normal.x, y: -normal.y }; // upwards (or to the right, for an arrow that runs straight up or down)
  }
  if (flip) normal = { x: -normal.x, y: -normal.y };
  const room = Math.abs(normal.x) * (size.width / 2) + Math.abs(normal.y) * (size.height / 2) + 6;
  const reach = Math.min(MOST_REACH, Math.min(LABEL_REACH, room) * spread);
  return {
    x: Math.round(at.x + normal.x * reach - size.width / 2),
    y: Math.round(at.y + normal.y * reach - size.height / 2),
  };
}

/** How far out, one after the other, to try a detour round boxes that are in the way. */
const DETOURS = [70, 140, 210, 280];

/**
 * The point to bend through so an arrow from `start` to `end` does not run through any of `obstacles`: none when the
 * straight line is clear, the nearest clear detour (either side, a little further out each time) when it is not, and
 * none again when no detour is clear (the arrow then runs straight, over the box).
 */
export function detourAround(start: Spot, end: Spot, obstacles: readonly Box[]): Spot[] {
  const clear = (a: Spot, b: Spot) =>
    obstacles.every((box) => !segmentTouchesBox(a, b, box, CLEARANCE));
  if (clear(start, end)) return [];
  for (const distance of DETOURS) {
    for (const side of [1, -1] as const) {
      const via = bowPoint(start, end, side, distance);
      if (clear(start, via) && clear(via, end)) return [via];
    }
  }
  return [];
}

/** Which way an arrow bows (from the straight line between its ends to its bend), or null for a straight arrow. */
export function bulgeOf(points: readonly Spot[]): Spot | null {
  if (points.length < 3) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const via = points.length === 3 ? points[1] : middleOfPath(points).at;
  const out = { x: via.x - (first.x + last.x) / 2, y: via.y - (first.y + last.y) / 2 };
  return Math.hypot(out.x, out.y) < 1 ? null : out;
}
