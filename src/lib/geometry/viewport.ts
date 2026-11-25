/** A point, either in screen pixels or in scene units (the name of the function says which). */
export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/**
 * What part of the infinite scene is on screen.
 *
 * `x`, `y` are the scene coordinates shown at the top-left corner of the screen.
 * `zoom` is how much the scene is magnified (1 = 100%).
 * Conversion: screen = (scene - origin) * zoom.
 */
export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export const defaultViewport: Viewport = { x: 0, y: 0, zoom: 1 };

export function sceneToScreen(viewport: Viewport, point: Point): Point {
  return {
    x: (point.x - viewport.x) * viewport.zoom,
    y: (point.y - viewport.y) * viewport.zoom,
  };
}

export function screenToScene(viewport: Viewport, point: Point): Point {
  return {
    x: point.x / viewport.zoom + viewport.x,
    y: point.y / viewport.zoom + viewport.y,
  };
}

/**
 * Moves the content by (dx, dy) screen pixels, like dragging a sheet of paper.
 * Dragging right moves the scene right, so the origin moves left.
 */
export function panBy(viewport: Viewport, dx: number, dy: number): Viewport {
  return {
    x: viewport.x - dx / viewport.zoom,
    y: viewport.y - dy / viewport.zoom,
    zoom: viewport.zoom,
  };
}
