import type { TextAlign } from "@/lib/elements/types";

export interface TextLayout {
  lines: string[];
  /** Height of one line in scene units. */
  lineHeightPx: number;
  /** Width of the widest line. */
  width: number;
  /** All the lines together. */
  height: number;
}

/**
 * Splits text into lines and works out the size of its box. `measureLine` tells how wide one line is
 * (in the browser it asks the canvas; tests pass a fake), so this stays a pure function.
 * Empty text still counts as one empty line, so an empty text box has a height.
 */
export function layoutText(
  text: string,
  fontSize: number,
  lineHeight: number,
  measureLine: (line: string) => number,
): TextLayout {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const lineHeightPx = fontSize * lineHeight;
  return {
    lines,
    lineHeightPx,
    width: Math.max(0, ...lines.map(measureLine)),
    height: lines.length * lineHeightPx,
  };
}

/** How far from the left edge of the text box a line starts, given the alignment. */
export function lineOffsetX(align: TextAlign, boxWidth: number, lineWidth: number): number {
  if (align === "center") return (boxWidth - lineWidth) / 2;
  if (align === "right") return boxWidth - lineWidth;
  return 0;
}
