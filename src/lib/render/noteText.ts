/**
 * Fitting words onto a sticky note. A note has a fixed size, so its letters get smaller as there are more words, down to a
 * smallest size; after that the words are cut short with "…". All of this is plain maths on measured widths (the browser
 * measures with a canvas, tests pass a fake), and the canvas, the SVG export and the text editor all use it, so they agree
 * on where every word goes.
 */

/** The room between the edge of the paper and the words, in scene units. */
export const NOTE_PADDING = 14;
/** The biggest and the smallest letters a note uses, in scene units. */
export const NOTE_MAX_FONT = 26;
export const NOTE_MIN_FONT = 12;
/** Line height as a multiple of the font size. */
export const NOTE_LINE_HEIGHT = 1.25;

/** How wide a line is at a font size: `(line, fontSize) => width`. */
export type MeasureAtSize = (line: string, fontSize: number) => number;

/** The words of one note, ready to draw. */
export interface NoteLayout {
  /** The letter size that was chosen. */
  fontSize: number;
  lineHeightPx: number;
  /** One entry per line to draw (blank lines are empty strings). */
  lines: string[];
  /** True when even the smallest letters did not fit, so the words were cut short. */
  overflow: boolean;
}

/** The first `max` pieces that fit: cuts a word that is wider than a whole line into pieces of at least one letter. */
function breakWord(
  word: string,
  maxWidth: number,
  measureLine: (line: string) => number,
): string[] {
  const pieces: string[] = [];
  let piece = "";
  for (const letter of word) {
    if (piece !== "" && measureLine(piece + letter) > maxWidth) {
      pieces.push(piece);
      piece = letter;
    } else {
      piece += letter;
    }
  }
  if (piece !== "") pieces.push(piece);
  return pieces;
}

/**
 * Splits text into lines no wider than `maxWidth`. New lines that were typed stay (blank ones too), words are never
 * split unless one word is wider than a whole line, and runs of spaces become one. No text gives no lines.
 */
export function wrapText(
  text: string,
  maxWidth: number,
  measureLine: (line: string) => number,
): string[] {
  if (text === "") return [];
  const lines: string[] = [];
  for (const typed of text.split("\n")) {
    const words = typed.split(/ +/).filter((word) => word !== "");
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const joined = current === "" ? word : `${current} ${word}`;
      if (measureLine(joined) <= maxWidth) {
        current = joined;
        continue;
      }
      if (current !== "") lines.push(current);
      const pieces =
        measureLine(word) <= maxWidth ? [word] : breakWord(word, maxWidth, measureLine);
      lines.push(...pieces.slice(0, -1));
      current = pieces[pieces.length - 1];
    }
    lines.push(current);
  }
  return lines;
}

/** The line cut so that it, and a "…" after it, fit in `maxWidth`. */
function withEllipsis(
  line: string,
  maxWidth: number,
  measureLine: (line: string) => number,
): string {
  let cut = line.trimEnd();
  while (cut !== "" && measureLine(`${cut}…`) > maxWidth) cut = cut.slice(0, -1).trimEnd();
  return `${cut}…`;
}

/**
 * Chooses the biggest letter size (down to the smallest) at which the words fill no more than the paper inside the
 * padding, and wraps them at that size. If even the smallest letters do not fit, the lines that fit are kept and the last
 * one ends in "…". A note with no room for any line gives no lines at all.
 */
export function layoutNote(
  text: string,
  box: { width: number; height: number },
  measure: MeasureAtSize,
): NoteLayout {
  const innerWidth = box.width - 2 * NOTE_PADDING;
  const innerHeight = box.height - 2 * NOTE_PADDING;
  const lineHeightFor = (size: number) => size * NOTE_LINE_HEIGHT;

  if (text === "") {
    return {
      fontSize: NOTE_MAX_FONT,
      lineHeightPx: lineHeightFor(NOTE_MAX_FONT),
      lines: [],
      overflow: false,
    };
  }

  for (let size = NOTE_MAX_FONT; size >= NOTE_MIN_FONT; size--) {
    const lines = wrapText(text, innerWidth, (line) => measure(line, size));
    if (lines.length * lineHeightFor(size) <= innerHeight) {
      return { fontSize: size, lineHeightPx: lineHeightFor(size), lines, overflow: false };
    }
  }

  // too many words even for the smallest letters: keep the lines that fit, and end the last with "…"
  const size = NOTE_MIN_FONT;
  const measureLine = (line: string) => measure(line, size);
  const rows = Math.max(0, Math.floor(innerHeight / lineHeightFor(size)));
  const all = innerWidth > 0 ? wrapText(text, innerWidth, measureLine) : [];
  const kept = all.slice(0, rows);
  if (kept.length > 0)
    kept[kept.length - 1] = withEllipsis(kept[kept.length - 1], innerWidth, measureLine);
  return { fontSize: size, lineHeightPx: lineHeightFor(size), lines: kept, overflow: true };
}
