import type { SceneElement } from "@/lib/elements/types";
import type { ElementRenderer } from "@/lib/render/elementRenderer";
import type { DrawingContext } from "@/lib/render/renderBoard";
import { DARK_BACKGROUND, LIGHT_BACKGROUND, type Theme } from "@/lib/style/theme";
import { exportBounds } from "./bounds";

/** Browsers cannot make a canvas bigger than about this on one side, or with more pixels than this in all. */
export const MAX_CANVAS_SIDE = 16384;
export const MAX_CANVAS_AREA = 100_000_000;

export interface PngOptions {
  /** Paint the paper colour behind the drawing; without it the picture is see-through. */
  background: boolean;
  theme: Theme;
  /** 1, 2 or 3 pixels of picture for each unit of the board. */
  scale: number;
}

/** The browser-dependent pieces, passed in so the rest can be tested with fakes. */
export interface PngDeps {
  createCanvas: (width: number, height: number) => HTMLCanvasElement;
  /** A renderer that draws onto this canvas (rough.js needs the canvas it draws on). */
  createRenderer: (canvas: HTMLCanvasElement) => ElementRenderer;
}

export type PngResult = { ok: true; canvas: HTMLCanvasElement } | { ok: false; error: string };

type ExportContext = DrawingContext & Pick<CanvasRenderingContext2D, "fillRect">;

/**
 * Draws the elements onto a new canvas, ready to be saved as a PNG: sized to the drawing plus a
 * margin, times the scale. Fails with a plain message when there is nothing to draw or the picture
 * would be too big for the browser to make.
 */
export function renderToCanvas(
  elements: readonly SceneElement[],
  options: PngOptions,
  deps: PngDeps,
): PngResult {
  const bounds = exportBounds(elements);
  if (!bounds) return { ok: false, error: "There is nothing to export: the board is empty." };

  const width = Math.ceil(bounds.width * options.scale);
  const height = Math.ceil(bounds.height * options.scale);
  if (width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE || width * height > MAX_CANVAS_AREA) {
    return {
      ok: false,
      error: `This picture is too big to export as a PNG at ${options.scale}x (${width} x ${height} pixels). Try a smaller scale, export only part of the board, or use SVG.`,
    };
  }

  const canvas = deps.createCanvas(width, height);
  const ctx = canvas.getContext("2d") as ExportContext | null;
  if (!ctx) return { ok: false, error: "Your browser could not make a picture to draw on." };

  const renderer = deps.createRenderer(canvas);
  renderer.setTheme(options.theme);

  if (options.background) {
    ctx.fillStyle = options.theme === "dark" ? DARK_BACKGROUND : LIGHT_BACKGROUND;
    ctx.fillRect(0, 0, width, height);
  }
  // move the drawing so that the corner of the picture is its top-left corner, and scale it up
  const s = options.scale;
  ctx.setTransform(s, 0, 0, s, -bounds.x * s, -bounds.y * s);
  renderer.renderElements(ctx, elements);

  return { ok: true, canvas };
}
