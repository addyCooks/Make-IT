import type { Drawable } from "roughjs/bin/core";
import type { SceneElement } from "@/lib/elements/types";
import { getPenOutline, outlineToPath } from "./penPath";
import { fontString } from "./fonts";
import type { DrawingContext } from "./renderBoard";
import { createDrawables, type ShapeGenerator } from "./shapeDrawables";
import { layoutText, lineOffsetX, type TextLayout } from "./textLayout";
import { createVersionCache } from "./versionCache";

/** The browser-specific pieces, passed in so the rest can be tested without a browser. */
export interface ElementRendererDeps {
  /** rough.js's generator: builds the drawings. */
  generator: ShapeGenerator;
  /** Paints one rough.js drawing onto the canvas (rough.js's `canvas.draw`). */
  drawDrawable: (drawable: Drawable) => void;
  /** Makes a Path2D from SVG path data. */
  createPath: (pathData: string) => Path2D;
  /** How wide the text is, in pixels, in the given CSS font. */
  measureText: (text: string, font: string) => number;
}

export interface ElementRenderer {
  /**
   * Draws the elements back to front (list order), skipping deleted ones and the ids in `hiddenIds`.
   * The context must already be set up for scene coordinates (see renderBoard).
   */
  renderElements(
    ctx: DrawingContext,
    elements: readonly SceneElement[],
    hiddenIds?: ReadonlySet<string>,
  ): void;
  /** How many drawings are currently cached (for tests). */
  cacheSize(): number;
}

/**
 * Draws scene elements. Building a rough.js drawing, a pen outline or a text layout is slow, so each
 * is cached by element id and version and only rebuilt when the element changes.
 */
export function createElementRenderer(deps: ElementRendererDeps): ElementRenderer {
  const shapeCache = createVersionCache<Drawable[]>((el) => createDrawables(deps.generator, el));

  const penCache = createVersionCache<Path2D | null>((el) => {
    if (el.type !== "pen" || el.points.length === 0) return null;
    return deps.createPath(outlineToPath(getPenOutline(el)));
  });

  const textCache = createVersionCache<TextLayout | null>((el) => {
    if (el.type !== "text") return null;
    const font = fontString(el.fontFamily, el.fontSize);
    return layoutText(el.text, el.fontSize, el.lineHeight, (line) => deps.measureText(line, font));
  });

  function drawText(ctx: DrawingContext, el: SceneElement): void {
    const layout = textCache.get(el);
    if (el.type !== "text" || !layout) return;

    ctx.font = fontString(el.fontFamily, el.fontSize);
    ctx.fillStyle = el.strokeColor;
    ctx.textAlign = "left"; // we place every line ourselves, see lineOffsetX
    ctx.textBaseline = "top";
    // sit the text in the middle of its line, which is what a text field on the page does too
    const leading = (layout.lineHeightPx - el.fontSize) / 2;
    layout.lines.forEach((line, i) => {
      if (line === "") return;
      const offset = lineOffsetX(el.textAlign, el.width, deps.measureText(line, ctx.font));
      ctx.fillText(line, el.x + offset, el.y + i * layout.lineHeightPx + leading);
    });
  }

  function drawElement(ctx: DrawingContext, el: SceneElement): void {
    switch (el.type) {
      case "pen": {
        const path = penCache.get(el);
        if (!path) return;
        ctx.fillStyle = el.strokeColor;
        ctx.fill(path);
        return;
      }
      case "text":
        drawText(ctx, el);
        return;
      default:
        for (const drawable of shapeCache.get(el)) deps.drawDrawable(drawable);
    }
  }

  const cacheSize = () => shapeCache.size + penCache.size + textCache.size;

  return {
    renderElements(ctx, elements, hiddenIds) {
      let liveCount = 0;
      for (const el of elements) {
        if (el.isDeleted) continue;
        liveCount++;
        if (hiddenIds?.has(el.id)) continue;

        ctx.save();
        ctx.globalAlpha = el.opacity / 100;
        if (el.angle !== 0) {
          const cx = el.x + el.width / 2;
          const cy = el.y + el.height / 2;
          ctx.translate(cx, cy);
          ctx.rotate(el.angle);
          ctx.translate(-cx, -cy);
        }
        drawElement(ctx, el);
        ctx.restore();
      }

      // More cached drawings than live elements means some elements are gone: forget their drawings.
      if (cacheSize() > liveCount) {
        const liveIds = new Set(elements.filter((el) => !el.isDeleted).map((el) => el.id));
        shapeCache.prune(liveIds);
        penCache.prune(liveIds);
        textCache.prune(liveIds);
      }
    },
    cacheSize,
  };
}
