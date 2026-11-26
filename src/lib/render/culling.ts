import type { SceneElement } from "@/lib/elements/types";
import { boxesOverlap, type Box } from "@/lib/geometry/box";
import type { Size, Viewport } from "@/lib/geometry/viewport";
import { paddedBounds } from "@/lib/spatial/grid";
import { INDEX_THRESHOLD, getSceneIndex } from "@/lib/spatial/sceneIndex";

/** The part of the scene that is on screen, in scene units. `size` is the canvas size in CSS pixels. */
export function visibleSceneBox(viewport: Viewport, size: Size): Box {
  return {
    x: viewport.x,
    y: viewport.y,
    width: size.width / viewport.zoom,
    height: size.height / viewport.zoom,
  };
}

/**
 * The live elements that could show up inside `visible`, back to front: the ones to draw. Whatever
 * is clearly off screen is left out, so a board with thousands of shapes only pays for the few
 * hundred that can be seen. Each element counts with everything it draws (thick lines, the wobble
 * of the hand-drawn look, arrowheads), so a shape that is only partly on screen is never cut off.
 */
export function visibleElements(
  elements: readonly SceneElement[],
  visible: Box,
): readonly SceneElement[] {
  // for a long list the grid finds them without looking at every element
  if (elements.length >= INDEX_THRESHOLD) return getSceneIndex(elements).queryBox(visible);
  return elements.filter(
    (element) => !element.isDeleted && boxesOverlap(paddedBounds(element), visible),
  );
}
