import rough from "roughjs";
import type { SvgDeps } from "@/lib/export/svg";
import { textWidth } from "./graph/measure";

/** The size at the start of a CSS font such as `20px "Kalam", cursive`. */
const sizeOf = (font: string) => Number.parseFloat(font) || 16;

/**
 * What the SVG export needs that normally comes from a browser. rough.js draws the shapes without one; the width of
 * text is a careful guess (there are no real fonts here), and the picture names the same handwriting font as the app,
 * so a viewer that has it (or a handwriting font of its own) shows the words in it.
 */
export function createNodeSvgDeps(): SvgDeps {
  return {
    generator: rough.generator(),
    measureText: (text, font) => textWidth(text, sizeOf(font)),
    fontMetrics: (font) => ({ ascent: sizeOf(font) * 0.8, descent: sizeOf(font) * 0.2 }),
  };
}
