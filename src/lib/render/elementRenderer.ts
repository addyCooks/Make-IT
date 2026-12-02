import type { Drawable } from "roughjs/bin/core";
import type { SceneElement } from "@/lib/elements/types";
import type { Box } from "@/lib/geometry/box";
import { themeColor, themeFill, type Theme } from "@/lib/style/theme";
import { visibleElements } from "./culling";
import { getPenOutline, outlineToPath } from "./penPath";
import { fontString } from "./fonts";
import { drawNote } from "./notePaint";
import { layoutNote, type NoteLayout } from "./noteText";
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
  /** How far the given CSS font reaches above and below its baseline (its full height, not one letter's). */
  fontMetrics: (font: string) => { ascent: number; descent: number };
}

export interface RenderOptions {
  /**
   * The part of the scene that is on screen, in scene units. Elements that cannot touch it are not
   * drawn (and no drawing is built for them). Without it everything is drawn.
   */
  visible?: Box;
  /** One more element to draw on top of the list, such as the shape that is being drawn right now. */
  extra?: SceneElement | null;
  /**
   * Elements that are arriving right now (by id): drawn scaled around their middle and this solid, on top of
   * their own opacity. Used for the pop-in of new shapes and notes.
   */
  appear?: ReadonlyMap<string, { scale: number; opacity: number }>;
}

export interface ElementRenderer {
  /**
   * Draws the elements back to front (list order), skipping deleted ones and the ids in `hiddenIds`,
   * and, when `options.visible` is given, everything that is off screen. It returns how many
   * elements were drawn. The context must already be set up for scene coordinates (see renderBoard).
   */
  renderElements(
    ctx: DrawingContext,
    elements: readonly SceneElement[],
    hiddenIds?: ReadonlySet<string>,
    options?: RenderOptions,
  ): number;
  /**
   * Draws in a theme from now on. In the dark theme the colours are mapped (see themeColor). The
   * stored elements are not touched. Changing the theme builds the drawings again.
   */
  setTheme(theme: Theme): void;
  /**
   * Forgets everything that was cached. Used when a font has finished loading: text that was measured
   * with a stand-in font must be measured again, and everything is drawn fresh.
   */
  invalidate(): void;
  /** How many drawings are currently cached (for tests). */
  cacheSize(): number;
}

/**
 * Draws scene elements. Building a rough.js drawing, a pen outline or a text layout is slow, so each
 * is cached by element id and version and only rebuilt when the element changes.
 */
export function createElementRenderer(deps: ElementRendererDeps): ElementRenderer {
  let theme: Theme = "light";

  // The rough.js drawings have the colours built in, so they are made from a copy with the theme's colours.
  const shapeCache = createVersionCache<Drawable[]>((el) =>
    createDrawables(
      deps.generator,
      theme === "light"
        ? el
        : {
            ...el,
            strokeColor: themeColor(el.strokeColor, theme),
            backgroundColor: themeFill(el.backgroundColor, theme),
          },
    ),
  );

  const penCache = createVersionCache<Path2D | null>((el) => {
    if (el.type !== "pen" || el.points.length === 0) return null;
    return deps.createPath(outlineToPath(getPenOutline(el)));
  });

  const textCache = createVersionCache<TextLayout | null>((el) => {
    if (el.type !== "text") return null;
    const font = fontString(el.fontFamily, el.fontSize);
    return layoutText(el.text, el.fontSize, el.lineHeight, (line) => deps.measureText(line, font));
  });

  // where the words of a sticky note go: wrapped to its paper, in the biggest letters that fit
  const noteCache = createVersionCache<NoteLayout | null>((el) => {
    if (el.type !== "sticky") return null;
    return layoutNote(el.text, el, (line, size) =>
      deps.measureText(line, fontString(el.fontFamily, size)),
    );
  });

  function drawText(ctx: DrawingContext, el: SceneElement): void {
    const layout = textCache.get(el);
    if (el.type !== "text" || !layout) return;

    const font = fontString(el.fontFamily, el.fontSize);
    ctx.font = font;
    ctx.fillStyle = themeColor(el.strokeColor, theme);
    ctx.textAlign = "left"; // we place every line ourselves, see lineOffsetX
    ctx.textBaseline = "alphabetic";

    // Place the baseline exactly like a CSS line box does, so the text does not move when the text
    // editor (a normal text field on the page) closes: the font's full height is centred in the line.
    const { ascent, descent } = deps.fontMetrics(font);
    const baseline = (layout.lineHeightPx - (ascent + descent)) / 2 + ascent;
    layout.lines.forEach((line, i) => {
      if (line === "") return;
      const offset = lineOffsetX(el.textAlign, el.width, deps.measureText(line, font));
      ctx.fillText(line, el.x + offset, el.y + i * layout.lineHeightPx + baseline);
    });
  }

  function drawElement(ctx: DrawingContext, el: SceneElement): void {
    switch (el.type) {
      case "pen": {
        const path = penCache.get(el);
        if (!path) return;
        ctx.fillStyle = themeColor(el.strokeColor, theme);
        ctx.fill(path);
        return;
      }
      case "text":
        drawText(ctx, el);
        return;
      case "sticky": {
        const layout = noteCache.get(el);
        if (layout) drawNote(ctx, el, layout, deps.fontMetrics);
        return;
      }
      default:
        for (const drawable of shapeCache.get(el)) deps.drawDrawable(drawable);
    }
  }

  const cacheSize = () => shapeCache.size + penCache.size + textCache.size + noteCache.size;

  return {
    invalidate() {
      const none = new Set<string>();
      shapeCache.prune(none);
      penCache.prune(none);
      textCache.prune(none);
      noteCache.prune(none);
    },
    setTheme(next) {
      if (next === theme) return;
      theme = next;
      shapeCache.prune(new Set()); // the colours are part of the cached drawings
    },
    renderElements(ctx, elements, hiddenIds, options) {
      const extra = options?.extra ?? null;
      let liveCount = extra && !extra.isDeleted ? 1 : 0;
      for (const el of elements) if (!el.isDeleted) liveCount++;

      const toDraw = options?.visible ? visibleElements(elements, options.visible) : elements;
      let drawnCount = 0;
      const drawOne = (el: SceneElement) => {
        if (el.isDeleted || hiddenIds?.has(el.id)) return;
        drawnCount++;
        ctx.save();
        const arriving = options?.appear?.get(el.id);
        ctx.globalAlpha = (el.opacity / 100) * (arriving?.opacity ?? 1);
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        if (arriving) {
          ctx.translate(cx, cy);
          ctx.scale(arriving.scale, arriving.scale);
          ctx.translate(-cx, -cy);
        }
        if (el.angle !== 0) {
          ctx.translate(cx, cy);
          ctx.rotate(el.angle);
          ctx.translate(-cx, -cy);
        }
        drawElement(ctx, el);
        ctx.restore();
      };
      for (const el of toDraw) drawOne(el);
      if (extra) drawOne(extra);

      // More cached drawings than live elements means some elements are gone: forget their drawings.
      // (Elements that are off screen keep theirs, so panning back to them costs nothing.)
      if (cacheSize() > liveCount) {
        const liveIds = new Set(elements.filter((el) => !el.isDeleted).map((el) => el.id));
        if (extra) liveIds.add(extra.id);
        shapeCache.prune(liveIds);
        penCache.prune(liveIds);
        textCache.prune(liveIds);
        noteCache.prune(liveIds);
      }
      return drawnCount;
    },
    cacheSize,
  };
}
