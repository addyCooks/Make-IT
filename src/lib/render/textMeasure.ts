/**
 * Makes a function that tells how wide a piece of text is, in pixels, in a CSS font such as
 * `20px sans-serif`. It asks a hidden canvas, which is created the first time it is needed.
 * Browser only (the pure layout code takes this function as a parameter, so tests can fake it).
 */
export function createTextMeasurer(): (text: string, font: string) => number {
  let context: CanvasRenderingContext2D | null = null;
  return (text, font) => {
    context ??= document.createElement("canvas").getContext("2d");
    if (!context) return text.length * 10; // no canvas available: a rough guess is better than nothing
    context.font = font;
    return context.measureText(text).width;
  };
}
