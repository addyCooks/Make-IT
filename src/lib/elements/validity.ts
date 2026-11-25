import type { SceneElement } from "./types";

/** A shape or line shorter than this (in scene units) on both sides counts as "just a click". */
const MIN_SIZE = 2;

/**
 * True when a finished element is too small or too empty to keep, for example a rectangle that was
 * only clicked and not dragged, or text with nothing typed. The tools throw such elements away.
 */
export function isDegenerate(element: SceneElement): boolean {
  switch (element.type) {
    case "text":
      return element.text.trim() === "";
    case "pen":
      return element.points.length === 0; // a single point is a dot, which is fine
    default:
      return Math.max(element.width, element.height) < MIN_SIZE;
  }
}
