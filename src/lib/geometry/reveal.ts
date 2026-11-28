import { boxCenter, type Box } from "./box";
import type { Viewport } from "./viewport";

/** The part of the screen where things can be seen (not under a panel or a toolbar), in screen pixels. */
export interface FreeArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The view that shows a box (in scene units). When the box is already fully inside the free area the very same
 * view comes back. Otherwise the view is moved, not zoomed, so that the middle of the box is in the middle of
 * the free area (for a box bigger than the area that is all that can be done).
 */
export function revealBox(viewport: Viewport, box: Box, area: FreeArea): Viewport {
  const left = (box.x - viewport.x) * viewport.zoom;
  const top = (box.y - viewport.y) * viewport.zoom;
  const right = left + box.width * viewport.zoom;
  const bottom = top + box.height * viewport.zoom;
  if (left >= area.left && top >= area.top && right <= area.right && bottom <= area.bottom) {
    return viewport;
  }
  const middle = boxCenter(box);
  const centerX = (area.left + area.right) / 2;
  const centerY = (area.top + area.bottom) / 2;
  return {
    x: middle.x - centerX / viewport.zoom,
    y: middle.y - centerY / viewport.zoom,
    zoom: viewport.zoom,
  };
}
