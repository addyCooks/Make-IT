import { clamp } from "./clamp";
import { screenToScene, type Point, type Viewport } from "./viewport";

/** Zoom limits: 10% to 3000%. */
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 30;

/** Keeps a zoom level inside the limits. Values that are not real numbers fall back to 100%. */
export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return clamp(zoom, MIN_ZOOM, MAX_ZOOM);
}

/**
 * Sets a new zoom level while the scene point under `screenPoint` stays under it.
 * This is what makes zooming feel "centred on the cursor".
 */
export function zoomAt(viewport: Viewport, screenPoint: Point, newZoom: number): Viewport {
  const zoom = clampZoom(newZoom);
  const anchor = screenToScene(viewport, screenPoint);
  return {
    x: anchor.x - screenPoint.x / zoom,
    y: anchor.y - screenPoint.y / zoom,
    zoom,
  };
}

/** Multiplies the current zoom by `factor` (for example from a wheel step), around `screenPoint`. */
export function zoomByAt(viewport: Viewport, screenPoint: Point, factor: number): Viewport {
  return zoomAt(viewport, screenPoint, viewport.zoom * factor);
}

/** Back to 100%, keeping the scene point under `screenPoint` (usually the middle of the canvas). */
export function resetZoomAt(viewport: Viewport, screenPoint: Point): Viewport {
  return zoomAt(viewport, screenPoint, 1);
}

const WHEEL_SENSITIVITY = 0.002;
const MAX_WHEEL_DELTA = 300;

/**
 * Turns a wheel delta into a zoom factor. A negative delta (wheel up) zooms in.
 * A mouse notch (delta 100) is about +22%; trackpad pinches send tiny deltas and zoom smoothly.
 */
export function wheelZoomFactor(delta: number): number {
  const limited = clamp(delta, -MAX_WHEEL_DELTA, MAX_WHEEL_DELTA);
  return Math.exp(-limited * WHEEL_SENSITIVITY);
}

/** "100%", "126%", ... */
export function formatZoom(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}
