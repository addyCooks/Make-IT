import type { Point } from "@/lib/geometry/viewport";

export type ElementType =
  "rectangle" | "diamond" | "ellipse" | "line" | "arrow" | "pen" | "text" | "sticky";

export type FillStyle = "hachure" | "cross-hatch" | "solid";
export type StrokeStyle = "solid" | "dashed" | "dotted";
export type Edges = "sharp" | "round";
export type Arrowhead = "arrow" | null;
export type TextAlign = "left" | "center" | "right";
/** A named font choice, turned into a real CSS font stack when drawing (see lib/render/fonts). */
export type FontFamily = "hand" | "sans" | "mono";

/**
 * The fields every element has. An element is plain data: no functions, no classes, nothing that
 * cannot be saved as JSON. (See docs/architecture.md, section 3.)
 */
export interface BaseElement {
  /** Unique and stable. Branching and collaboration both rely on it. */
  id: string;
  type: ElementType;
  /** Top-left corner of the element's box, in scene units. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Rotation around the centre of the box, in radians. */
  angle: number;
  strokeColor: string;
  /** "transparent" or a CSS colour. */
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  /** 0 = architect (clean), 1 = artist, 2 = cartoonist (very wobbly). */
  roughness: number;
  edges: Edges;
  /** 0 to 100. */
  opacity: number;
  /** Random number that fixes the hand-drawn wobble, so a shape looks the same every time. */
  seed: number;
  /** +1 on every change. Used for caching and for deciding who wins when merging. */
  version: number;
  /** Deleted elements stay in the scene (hidden), so merges and undo keep working. */
  isDeleted: boolean;
  /** Innermost group first. */
  groupIds: string[];
}

export interface RectangleElement extends BaseElement {
  type: "rectangle";
}

export interface DiamondElement extends BaseElement {
  type: "diamond";
}

export interface EllipseElement extends BaseElement {
  type: "ellipse";
}

/**
 * An arrow end that sticks to a shape. Only the shape's id is stored: where the arrow meets the
 * shape's outline is worked out from the shapes' positions every time (see lib/elements/binding),
 * so the arrow keeps pointing at the shape however it is moved, resized or turned.
 */
export interface Binding {
  elementId: string;
}

/** A line or arrow. `points` are relative to (x, y), the top-left of the element's box. */
export interface LinearElement extends BaseElement {
  type: "line" | "arrow";
  points: Point[];
  startArrowhead: Arrowhead;
  endArrowhead: Arrowhead;
  /** The shape the first point sticks to, or null. Only arrows use this. */
  startBinding: Binding | null;
  /** The shape the last point sticks to, or null. Only arrows use this. */
  endBinding: Binding | null;
}

/** A freehand stroke. `points` are relative to (x, y), the top-left of the element's box. */
export interface PenElement extends BaseElement {
  type: "pen";
  points: Point[];
}

export interface TextElement extends BaseElement {
  type: "text";
  /** The text, lines separated by "\n". */
  text: string;
  fontSize: number;
  fontFamily: FontFamily;
  textAlign: TextAlign;
  /** Line height as a multiple of the font size. */
  lineHeight: number;
}

/**
 * A coloured sticky note. Its paper colour is `backgroundColor` (a pastel), its tilt is `angle`, and the words
 * are fitted to the paper when it is drawn: the letters get smaller as there are more words (see lib/render/noteText),
 * so no font size is stored. The ink is always the same dark colour, in both themes.
 */
export interface StickyElement extends BaseElement {
  type: "sticky";
  /** The words, lines separated by "\n". Long lines are wrapped to the note's width when it is drawn. */
  text: string;
  fontFamily: FontFamily;
}

export type SceneElement =
  | RectangleElement
  | DiamondElement
  | EllipseElement
  | LinearElement
  | PenElement
  | TextElement
  | StickyElement;

/**
 * The element interface that goes with a given `type` string, for example ElementOf<"arrow"> is a
 * LinearElement. (`Extract<SceneElement, { type: T }>` would not work: LinearElement's type is
 * "line" | "arrow", which is not assignable to just "line".)
 */
export type ElementOf<T extends ElementType> = SceneElement extends infer E
  ? E extends SceneElement
    ? T extends E["type"]
      ? E
      : never
    : never
  : never;
