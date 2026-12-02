import { NOTE_SIZE, TEXT_DEFAULTS } from "@/lib/elements/create";
import type { NodeKind } from "./types";

// There is no browser here, so no real fonts to measure with. These sizes are a careful guess for the handwriting font
// (a little on the wide side, so words never spill out of their shape). When a board is opened in Make IT its texts are
// measured again with the real font (see lib/elements/refit), so a small error here never shows.

export const LABEL_FONT_SIZE = TEXT_DEFAULTS.fontSize;
const LINE_HEIGHT = TEXT_DEFAULTS.lineHeight;
/** The width of an average letter, as a part of the font size. */
const LETTER_WIDTH = 0.56;
/** A single-line label longer than this is split into lines at spaces. */
const WRAP_AT = 30;

const roundUp = (value: number) => Math.ceil(value / 10) * 10;

/**
 * The lines of a label. Lines the writer chose (with a line break) are kept as they are, because an entity table or a
 * component's details depend on them. A long single line is wrapped at spaces (after `wrapAt` letters), so a shape does not get very wide.
 */
export function labelLines(label: string, wrapAt: number = WRAP_AT): string[] {
  const written = label
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (written.length !== 1 || written[0].length <= wrapAt) return written;

  const lines: string[] = [];
  for (const word of written[0].split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= wrapAt)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** How much room these lines take when written, in board units. */
export function labelSize(
  lines: readonly string[],
  fontSize: number = LABEL_FONT_SIZE,
): { width: number; height: number } {
  const longest = Math.max(0, ...lines.map((line) => line.length));
  return {
    width: Math.ceil(longest * fontSize * LETTER_WIDTH),
    height: Math.ceil(lines.length * fontSize * LINE_HEIGHT),
  };
}

/** The size of a shape (or note) that holds these lines comfortably. Whole numbers, in steps of ten. */
export function shapeSize(
  kind: NodeKind,
  lines: readonly string[],
): { width: number; height: number } {
  const text = labelSize(lines);
  switch (kind) {
    case "box":
      return {
        width: roundUp(Math.max(120, text.width + 44)),
        height: roundUp(Math.max(60, text.height + 36)),
      };
    case "ellipse":
      return {
        width: roundUp(Math.max(130, text.width * 1.35 + 40)),
        height: roundUp(Math.max(76, text.height * 1.5 + 30)),
      };
    case "diamond":
      // the words only fit in the middle half of a diamond, so it needs twice the room
      return {
        width: roundUp(Math.max(150, text.width * 2 + 40)),
        height: roundUp(Math.max(100, text.height * 2 + 36)),
      };
    case "note": {
      const letters = lines.join(" ").length;
      const side = letters <= 70 ? NOTE_SIZE : letters <= 150 ? 240 : 300;
      return { width: side, height: side };
    }
  }
}

/** How many letters of a label fit across a box of this width (the other way round from shapeSize for a box). */
export function charsThatFit(boxWidth: number): number {
  return Math.max(1, Math.floor((boxWidth - 44) / (LABEL_FONT_SIZE * LETTER_WIDTH)));
}

/** How wide a line of text is when written in this font size (a careful guess: there are no real fonts here). */
export function textWidth(text: string, fontSize: number): number {
  return Math.ceil(text.length * fontSize * LETTER_WIDTH);
}
