import { clamp } from "@/lib/geometry/clamp";
import { gridStep, visibleGrid } from "@/lib/geometry/grid";
import { sceneToScreen, type Size, type Viewport } from "@/lib/geometry/viewport";

/** The small part of the canvas 2D context that the board needs (makes it easy to fake in tests). */
export type DrawingContext = Pick<
  CanvasRenderingContext2D,
  | "setTransform"
  | "clearRect"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "arc"
  | "closePath"
  | "setLineDash"
  | "fill"
  | "stroke"
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "save"
  | "restore"
  | "translate"
  | "rotate"
  | "scale"
  | "globalAlpha"
  | "fillText"
  | "font"
  | "textAlign"
  | "textBaseline"
  | "shadowColor"
  | "shadowBlur"
  | "shadowOffsetX"
  | "shadowOffsetY"
>;

export interface BoardRenderParams {
  viewport: Viewport;
  /** Canvas size in CSS pixels (not device pixels). */
  width: number;
  height: number;
  /** Device pixels per CSS pixel, so we can draw in CSS pixels and still be sharp. */
  scale: number;
  gridEnabled: boolean;
  /**
   * Draws the scene's elements. It is called after the grid, with the context already set up so
   * that scene coordinates can be used directly: pan and zoom are done by the transform.
   */
  drawScene?: (ctx: DrawingContext) => void;
  /**
   * Draws things on top of the scene that are measured in screen pixels, such as the selection frame
   * and its handles. It is called last, with the context set up for plain CSS pixels.
   */
  drawOverlay?: (ctx: DrawingContext) => void;
}

// Neutral, semi-transparent colours so they look right on both the light and the dark page.
const GRID_COLOR = "rgba(128, 128, 128, 0.45)";
const ORIGIN_COLOR = "rgba(99, 102, 241, 0.7)";
const ORIGIN_ARM = 10;

function drawGrid(ctx: DrawingContext, viewport: Viewport, size: Size): void {
  const grid = visibleGrid(viewport, size, gridStep(viewport.zoom));
  if (grid.columns === 0 || grid.rows === 0) return;

  const radius = clamp(viewport.zoom * 0.9, 0.8, 2);
  ctx.fillStyle = GRID_COLOR;
  ctx.beginPath(); // one path for all the dots, then a single fill: much faster than one fill each
  for (let row = 0; row < grid.rows; row++) {
    const y = grid.firstY + row * grid.spacing;
    for (let column = 0; column < grid.columns; column++) {
      const x = grid.firstX + column * grid.spacing;
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

/** A small cross at scene (0, 0), so you can always tell where you are on the infinite canvas. */
function drawOriginMarker(ctx: DrawingContext, viewport: Viewport, size: Size): void {
  const origin = sceneToScreen(viewport, { x: 0, y: 0 });
  const offScreen =
    origin.x < -ORIGIN_ARM ||
    origin.y < -ORIGIN_ARM ||
    origin.x > size.width + ORIGIN_ARM ||
    origin.y > size.height + ORIGIN_ARM;
  if (offScreen) return;

  ctx.strokeStyle = ORIGIN_COLOR;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(origin.x - ORIGIN_ARM, origin.y);
  ctx.lineTo(origin.x + ORIGIN_ARM, origin.y);
  ctx.moveTo(origin.x, origin.y - ORIGIN_ARM);
  ctx.lineTo(origin.x, origin.y + ORIGIN_ARM);
  ctx.stroke();
}

/**
 * Draws one complete frame of the board: background grid, origin marker, then the scene on top.
 * It only depends on its inputs, so the same inputs always give the same picture.
 */
export function renderBoard(ctx: DrawingContext, params: BoardRenderParams): void {
  const { viewport, width, height, scale, gridEnabled, drawScene, drawOverlay } = params;
  const size = { width, height };

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (gridEnabled) drawGrid(ctx, viewport, size);
  drawOriginMarker(ctx, viewport, size);

  if (drawScene) {
    // From here on, scene coordinates map straight to the screen: screen = (scene - origin) * zoom
    const k = scale * viewport.zoom;
    ctx.setTransform(k, 0, 0, k, -viewport.x * k, -viewport.y * k);
    drawScene(ctx);
  }

  if (drawOverlay) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0); // back to screen pixels
    drawOverlay(ctx);
  }
}
