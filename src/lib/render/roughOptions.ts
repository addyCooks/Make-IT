import type { Options } from "roughjs/bin/core";
import type { SceneElement, StrokeStyle } from "@/lib/elements/types";

/** Dash lengths for dashed and dotted lines, scaled with the line width. Solid lines have none. */
function dashPattern(style: StrokeStyle, strokeWidth: number): number[] | undefined {
  if (style === "dashed") return [strokeWidth * 5, strokeWidth * 3];
  if (style === "dotted") return [strokeWidth, strokeWidth * 3];
  return undefined;
}

/**
 * Turns an element's style fields into the options rough.js understands. The `seed` is what keeps
 * the wobble the same on every redraw. Opacity is left out on purpose: it is applied to the whole
 * element when drawing, so a fill and its outline do not show through each other.
 */
export function roughOptionsFor(element: SceneElement): Options {
  const width = element.strokeWidth;
  return {
    seed: element.seed,
    roughness: element.roughness,
    stroke: element.strokeColor,
    strokeWidth: width,
    fill: element.backgroundColor === "transparent" ? undefined : element.backgroundColor,
    fillStyle: element.fillStyle,
    fillWeight: width / 2,
    hachureGap: Math.max(4, width * 4),
    strokeLineDash: dashPattern(element.strokeStyle, width),
    // at roughness 0 the second, slightly shifted stroke would only draw the same line twice
    disableMultiStroke: element.roughness === 0,
  };
}
