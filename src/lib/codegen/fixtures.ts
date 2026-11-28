import { createElement } from "@/lib/elements/create";
import type {
  LinearElement,
  RectangleElement,
  SceneElement,
  TextElement,
} from "@/lib/elements/types";

/**
 * Small example diagrams for the tests: a box with words in it, and arrows between boxes. Nothing here
 * is used by the app itself.
 */

const LINE_HEIGHT = 25;
const CHAR_WIDTH = 9;

export interface Box {
  rect: RectangleElement;
  /** The words inside (one text for all the lines, or one text for each line with `split`). */
  texts: TextElement[];
  /** The rectangle and its texts, in drawing order. */
  elements: SceneElement[];
}

/** A rectangle at (x, y) with the lines written inside it, from the top. */
export function box(
  x: number,
  y: number,
  lines: readonly string[],
  options: { width?: number; split?: boolean } = {},
): Box {
  const width = options.width ?? 220;
  const height = 20 + lines.length * LINE_HEIGHT + 10;
  const rect = createElement("rectangle", { x, y, width, height });
  const makeText = (text: string, top: number, count: number) =>
    createElement("text", {
      x: x + 10,
      y: top,
      width: Math.max(...text.split("\n").map((line) => line.length), 1) * CHAR_WIDTH,
      height: count * LINE_HEIGHT,
      text,
    });
  const texts =
    lines.length === 0
      ? []
      : options.split
        ? lines.map((line, index) => makeText(line, y + 10 + index * LINE_HEIGHT, 1))
        : [makeText(lines.join("\n"), y + 10, lines.length)];
  return { rect, texts, elements: [rect, ...texts] };
}

type End = SceneElement | { id: string };

/**
 * An arrow from one shape to another. Both ends stick to the shapes they are given (any shape, a text
 * too), unless `unbound` says which end is left loose.
 */
export function arrow(
  from: End & { x: number; y: number; width?: number; height?: number },
  to: End & { x: number; y: number; width?: number; height?: number },
  options: {
    unbound?: "start" | "end" | "both";
    /** The head is at the start instead of the end. */
    reversed?: boolean;
    /** No head at all. */
    headless?: boolean;
  } = {},
): LinearElement {
  const x1 = from.x + (from.width ?? 0);
  const y1 = from.y + (from.height ?? 0) / 2;
  const x2 = to.x;
  const y2 = to.y + (to.height ?? 0) / 2;
  const loose = options.unbound;
  return createElement("arrow", {
    x: x1,
    y: y1,
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
    points: [
      { x: 0, y: 0 },
      { x: x2 - x1, y: y2 - y1 },
    ],
    startBinding: loose === "start" || loose === "both" ? null : { elementId: from.id },
    endBinding: loose === "end" || loose === "both" ? null : { elementId: to.id },
    startArrowhead: options.reversed ? "arrow" : null,
    endArrowhead: options.reversed || options.headless ? null : "arrow",
  }) as LinearElement;
}
