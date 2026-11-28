import { CHANGE_COLORS, type HighlightBox } from "@/lib/branching/highlights";
import type { SceneElement } from "@/lib/elements/types";
import type { Box } from "@/lib/geometry/box";
import { fitViewport } from "@/lib/geometry/fit";
import { sceneToScreen } from "@/lib/geometry/viewport";
import type { ElementRenderer } from "@/lib/render/elementRenderer";
import { DARK_BACKGROUND, LIGHT_BACKGROUND, type Theme } from "@/lib/style/theme";

export interface PictureContent {
  elements: readonly SceneElement[];
  /** Coloured boxes to put over the drawing (scene units). */
  highlights: readonly HighlightBox[];
  /** The part of the board to show; the same box for two pictures puts every element in the same place. */
  bounds: Box | null;
  theme: Theme;
}

const ROOM = 8; // empty space round the drawing, in pixels
const LINE = 3; // thickness of a coloured box, in pixels

/**
 * Draws a board (or a part of it) on a small canvas, zoomed out to fit, with the coloured boxes of the
 * compare view on top. The canvas takes its size from the page, so this is called again when it changes.
 */
export function drawPicture(
  canvas: HTMLCanvasElement,
  renderer: ElementRenderer,
  content: PictureContent,
): void {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = content.theme === "dark" ? DARK_BACKGROUND : LIGHT_BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!content.bounds) return;

  const view = fitViewport(content.bounds, { width, height }, { padding: ROOM });
  const s = view.zoom * dpr;
  ctx.setTransform(s, 0, 0, s, -view.x * s, -view.y * s);
  renderer.setTheme(content.theme);
  renderer.renderElements(ctx, content.elements);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineWidth = LINE;
  for (const { kind, box } of content.highlights) {
    const corner = sceneToScreen(view, { x: box.x, y: box.y });
    const w = box.width * view.zoom;
    const h = box.height * view.zoom;
    ctx.fillStyle = CHANGE_COLORS[kind];
    ctx.globalAlpha = 0.12;
    ctx.fillRect(corner.x, corner.y, w, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = CHANGE_COLORS[kind];
    ctx.setLineDash(kind === "removed" ? [7, 4] : []); // what is gone is dashed, so colour is not the only hint
    ctx.strokeRect(corner.x, corner.y, w, h);
  }
  ctx.setLineDash([]);
}
