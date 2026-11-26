import { boxCenter, type Box } from "./box";
import type { Size, Viewport } from "./viewport";
import { clampZoom } from "./zoom";

/**
 * The view that shows a box (in scene units) on a screen of the given size: centred, zoomed out just
 * enough to fit with `padding` pixels of room all round, and never zoomed in past `maxZoom` (100% by
 * default, so a small drawing is not blown up). A box with no size is simply centred.
 */
export function fitViewport(
  box: Box,
  size: Size,
  options: { padding?: number; maxZoom?: number } = {},
): Viewport {
  const padding = options.padding ?? 48;
  const maxZoom = options.maxZoom ?? 1;

  const roomX = Math.max(1, size.width - 2 * padding);
  const roomY = Math.max(1, size.height - 2 * padding);
  const fit = Math.min(
    box.width > 0 ? roomX / box.width : Infinity,
    box.height > 0 ? roomY / box.height : Infinity,
  );
  const zoom = clampZoom(Math.min(fit, maxZoom));

  const center = boxCenter(box);
  return {
    x: center.x - size.width / 2 / zoom,
    y: center.y - size.height / 2 / zoom,
    zoom,
  };
}
