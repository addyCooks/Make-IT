import rough from "roughjs";
import { createElementRenderer, type ElementRenderer } from "./elementRenderer";
import { createFontMetricsReader, createTextMeasurer } from "./textMeasure";

/**
 * The element renderer wired to a real canvas: rough.js paints the hand-drawn shapes, Path2D holds
 * the pen strokes and a hidden canvas measures text. Browser only.
 */
export function createBrowserRenderer(canvas: HTMLCanvasElement): ElementRenderer {
  const roughCanvas = rough.canvas(canvas);
  return createElementRenderer({
    generator: roughCanvas.generator,
    drawDrawable: (drawable) => roughCanvas.draw(drawable),
    createPath: (pathData) => new Path2D(pathData),
    measureText: createTextMeasurer(),
    fontMetrics: createFontMetricsReader(),
  });
}
