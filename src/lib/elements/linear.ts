import { boundsOfPoints } from "@/lib/geometry/box";
import type { Point } from "@/lib/geometry/viewport";
import type { LinearElement, PenElement } from "./types";

/**
 * Turns points in scene coordinates into what a line, arrow or pen stroke stores: the box around
 * the points (x, y, width, height) and the points relative to the top-left of that box.
 * Keeping the element's box equal to the box around its points keeps hit-testing and rotation simple.
 */
export function normalizePoints(absolutePoints: readonly Point[]): {
  x: number;
  y: number;
  width: number;
  height: number;
  points: Point[];
} {
  const box = boundsOfPoints(absolutePoints);
  return {
    ...box,
    points: absolutePoints.map((p) => ({ x: p.x - box.x, y: p.y - box.y })),
  };
}

/** The element's points in scene coordinates (before any rotation). */
export function toAbsolutePoints(element: LinearElement | PenElement): Point[] {
  return element.points.map((p) => ({ x: element.x + p.x, y: element.y + p.y }));
}
