import type { SceneElement } from "@/lib/elements/types";
import type { Box } from "@/lib/geometry/box";
import type { Point } from "@/lib/geometry/viewport";
import { GridIndex } from "./grid";

/**
 * A list shorter than this is simply looked through: for a few dozen elements that is as fast as
 * asking a grid, and it keeps small boards free of any bookkeeping.
 */
export const INDEX_THRESHOLD = 128;

/** One grid for the board, kept up to date each time somebody asks (it only looks at what changed). */
const shared = new GridIndex();

/** The grid for this list of elements. */
export function getSceneIndex(elements: readonly SceneElement[]): GridIndex {
  shared.sync(elements);
  return shared;
}

/**
 * The elements that could be hit at `point` (give or take `tolerance`), in scene order. It may
 * include a few that are not really hit, never leaves one out, and is the whole list for a short one.
 * The caller still does the exact test, on far fewer elements.
 */
export function candidatesNearPoint(
  elements: readonly SceneElement[],
  point: Point,
  tolerance: number,
): readonly SceneElement[] {
  if (elements.length < INDEX_THRESHOLD) return elements;
  return getSceneIndex(elements).queryPoint(point, tolerance);
}

/** The elements whose drawing could touch `box`, in scene order; the whole list for a short one. */
export function candidatesInBox(
  elements: readonly SceneElement[],
  box: Box,
): readonly SceneElement[] {
  if (elements.length < INDEX_THRESHOLD) return elements;
  return getSceneIndex(elements).queryBox(box);
}
