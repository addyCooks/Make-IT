export interface CanvasPixelSize {
  /** Width of the canvas bitmap in real device pixels. */
  width: number;
  /** Height of the canvas bitmap in real device pixels. */
  height: number;
  /** Device pixels per CSS pixel. Scale the drawing context by this so we can draw in CSS pixels. */
  scale: number;
}

function validLength(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Works out how big the canvas bitmap must be so it is sharp on high-DPI screens.
 * A canvas that is 800 CSS pixels wide on a 2x screen needs a 1600 pixel wide bitmap, otherwise
 * the browser stretches it and everything looks blurry.
 */
export function getCanvasPixelSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
): CanvasPixelSize {
  const scale = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return {
    width: Math.max(1, Math.round(validLength(cssWidth) * scale)),
    height: Math.max(1, Math.round(validLength(cssHeight) * scale)),
    scale,
  };
}
