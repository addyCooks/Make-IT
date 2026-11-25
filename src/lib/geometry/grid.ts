import type { Size, Viewport } from "./viewport";

/** Distance between grid dots, in scene units, at normal zoom. */
export const GRID_SIZE = 20;

/** Dots closer together than this (in screen pixels) look like a grey smear, so we thin them out. */
const MIN_SCREEN_SPACING = 12;

/**
 * The distance between dots (in scene units) to use at this zoom level.
 * When zooming out, the spacing doubles until the dots are far enough apart on screen.
 * Doubling (never anything else) keeps the dots lined up as you zoom: every dot of a coarse grid
 * is also a dot of the finer grid.
 */
export function gridStep(
  zoom: number,
  base: number = GRID_SIZE,
  minScreenSpacing: number = MIN_SCREEN_SPACING,
): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return base;
  if (!Number.isFinite(base) || base <= 0) return base;
  let step = base;
  while (step * zoom < minScreenSpacing) step *= 2;
  return step;
}

/** The dots to draw: a `columns` x `rows` block starting at (firstX, firstY), in screen pixels. */
export interface VisibleGrid {
  firstX: number;
  firstY: number;
  /** Screen pixels between neighbouring dots. */
  spacing: number;
  columns: number;
  rows: number;
}

/** How many dots fit from `first` to `limit` (both ends included) when `spacing` apart. */
function countDots(first: number, limit: number, spacing: number): number {
  if (first > limit) return 0;
  return Math.floor((limit - first) / spacing) + 1;
}

/**
 * Works out which grid dots are on screen. The dots sit at every multiple of `step` in the scene,
 * so they move and scale together with the content.
 */
export function visibleGrid(viewport: Viewport, size: Size, step: number): VisibleGrid {
  if (
    !Number.isFinite(step) ||
    step <= 0 ||
    !Number.isFinite(viewport.zoom) ||
    viewport.zoom <= 0
  ) {
    return { firstX: 0, firstY: 0, spacing: 0, columns: 0, rows: 0 };
  }

  // first dot at or after the top-left corner of the screen, in scene units
  const firstSceneX = Math.ceil(viewport.x / step) * step;
  const firstSceneY = Math.ceil(viewport.y / step) * step;

  const spacing = step * viewport.zoom;
  const firstX = (firstSceneX - viewport.x) * viewport.zoom;
  const firstY = (firstSceneY - viewport.y) * viewport.zoom;

  return {
    firstX,
    firstY,
    spacing,
    columns: countDots(firstX, size.width, spacing),
    rows: countDots(firstY, size.height, spacing),
  };
}
