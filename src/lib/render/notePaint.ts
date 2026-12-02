import type { StickyElement } from "@/lib/elements/types";
import { noteInk, paperColor } from "@/lib/style/notes";
import { fontString } from "./fonts";
import { NOTE_PADDING, type NoteLayout } from "./noteText";
import type { DrawingContext } from "./renderBoard";

/** How round the corners of the paper are, in scene units. */
export const NOTE_RADIUS = 6;

/** The soft shadow under a note on the canvas (the SVG export stacks a few see-through shapes to look the same). */
export const NOTE_SHADOW = { color: "rgba(30, 27, 60, 0.22)", blur: 14, offsetY: 5 } as const;

/** A rounded rectangle as a path (the canvas context here has no `roundRect`). */
function paperPath(ctx: DrawingContext, x: number, y: number, w: number, h: number, r: number) {
  const quarter = Math.PI / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -quarter, 0);
  ctx.lineTo(x + w, y + h - r);
  ctx.arc(x + w - r, y + h - r, r, 0, quarter);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + h - r, r, quarter, Math.PI);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI + quarter);
  ctx.closePath();
}

/**
 * Paints one sticky note in scene coordinates (the renderer has already turned the context for the note's tilt): the
 * coloured paper with its soft shadow, then the words in the ink, from the top left, fitted by `layout`. The baseline is
 * where a CSS line box would put it, so the words do not move when the note editor (a text field) closes.
 */
export function drawNote(
  ctx: DrawingContext,
  element: StickyElement,
  layout: NoteLayout,
  fontMetrics: (font: string) => { ascent: number; descent: number },
): void {
  const paper = paperColor(element.backgroundColor);
  const radius = Math.min(NOTE_RADIUS, element.width / 2, element.height / 2);

  ctx.shadowColor = NOTE_SHADOW.color;
  ctx.shadowBlur = NOTE_SHADOW.blur;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = NOTE_SHADOW.offsetY;
  ctx.fillStyle = paper;
  paperPath(ctx, element.x, element.y, element.width, element.height, radius);
  ctx.fill();

  // the words are not shadowed
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (layout.lines.length === 0) return;
  const font = fontString(element.fontFamily, layout.fontSize);
  ctx.font = font;
  ctx.fillStyle = noteInk(paper);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const { ascent, descent } = fontMetrics(font);
  const baseline = (layout.lineHeightPx - (ascent + descent)) / 2 + ascent;
  layout.lines.forEach((line, index) => {
    if (line === "") return;
    ctx.fillText(
      line,
      element.x + NOTE_PADDING,
      element.y + NOTE_PADDING + index * layout.lineHeightPx + baseline,
    );
  });
}
