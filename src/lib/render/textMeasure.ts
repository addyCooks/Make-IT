let sharedContext: CanvasRenderingContext2D | null | undefined;

/** A hidden canvas context for measuring text. Created the first time it is needed. */
function measuringContext(): CanvasRenderingContext2D | null {
  if (sharedContext === undefined) {
    sharedContext = document.createElement("canvas").getContext("2d");
  }
  return sharedContext;
}

/**
 * Makes a function that tells how wide a piece of text is, in pixels, in a CSS font such as
 * `20px sans-serif`. Browser only (the pure layout code takes this function as a parameter, so
 * tests can fake it).
 */
export function createTextMeasurer(): (text: string, font: string) => number {
  return (text, font) => {
    const context = measuringContext();
    if (!context) return text.length * 10; // no canvas available: a rough guess is better than nothing
    context.font = font;
    return context.measureText(text).width;
  };
}

/**
 * Makes a function that tells how far a CSS font reaches above and below its baseline. This is the
 * font's full height, the same one a browser uses to lay out a line of text, not the height of one letter.
 */
export function createFontMetricsReader(): (font: string) => { ascent: number; descent: number } {
  return (font) => {
    const context = measuringContext();
    const size = Number.parseFloat(font) || 16; // the font string starts with its size, e.g. "20px ..."
    const fallback = { ascent: size * 0.8, descent: size * 0.2 };
    if (!context) return fallback;
    context.font = font;
    const metrics = context.measureText("Hg");
    // older browsers do not report the font's own box; then a typical split is the best guess
    if (!metrics.fontBoundingBoxAscent && !metrics.fontBoundingBoxDescent) return fallback;
    return { ascent: metrics.fontBoundingBoxAscent, descent: metrics.fontBoundingBoxDescent };
  };
}
