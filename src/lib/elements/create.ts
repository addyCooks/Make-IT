import { PASTEL_COLORS } from "@/lib/style/palette";
import type {
  BaseElement,
  ElementOf,
  ElementType,
  LinearElement,
  PenElement,
  RectangleElement,
  SceneElement,
  StickyElement,
  TextElement,
} from "./types";

/** What you must or may give when creating an element of type T: a position, and any other field. */
export type NewElementProps<T extends ElementType> = Partial<Omit<ElementOf<T>, "type">> &
  Pick<BaseElement, "x" | "y">;

/** The fields of an element that can be changed with updateElement (id, type and version cannot). */
export type ElementChanges<T extends SceneElement> = Partial<Omit<T, "id" | "type" | "version">>;

/**
 * Changes for an element whose exact type is not known yet. Which fields are allowed depends on the
 * type (only lines and pen strokes have `points`, only text has `text`), so this is one option per kind.
 */
export type AnyElementChanges =
  | ElementChanges<RectangleElement>
  | ElementChanges<LinearElement>
  | ElementChanges<PenElement>
  | ElementChanges<TextElement>
  | ElementChanges<StickyElement>;

/** A new unique id. `crypto.randomUUID` only exists on secure pages, so there is a fallback. */
export function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Array.from({ length: 4 }, () => Math.random().toString(16).slice(2, 10)).join("-");
}

export const DEFAULT_STROKE_COLOR = "#1e1e1e";

/** What a new text element looks like. Exported so the text editor can match it before the element exists. */
export const TEXT_DEFAULTS = {
  fontSize: 20,
  fontFamily: "hand",
  textAlign: "left",
  lineHeight: 1.25,
} as const;

/** How big a new sticky note is (a square, in scene units) and what it looks like before anyone chooses a colour. */
export const NOTE_SIZE = 180;
export const NOTE_DEFAULTS = {
  width: NOTE_SIZE,
  height: NOTE_SIZE,
  backgroundColor: PASTEL_COLORS.yellow,
  fontFamily: "hand",
  text: "",
} as const;

function createSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** Fields that depend on the element type. */
function typeDefaults(type: ElementType): Record<string, unknown> {
  switch (type) {
    case "line":
      return {
        points: [],
        startArrowhead: null,
        endArrowhead: null,
        startBinding: null,
        endBinding: null,
      };
    case "arrow":
      return {
        points: [],
        startArrowhead: null,
        endArrowhead: "arrow",
        startBinding: null,
        endBinding: null,
      };
    case "pen":
      return { points: [] };
    case "text":
      return { text: "", ...TEXT_DEFAULTS };
    case "sticky":
      return { ...NOTE_DEFAULTS };
    default:
      return {};
  }
}

/**
 * Makes a new element with the default style. Anything in `props` overrides the defaults.
 * Call this from event handlers and effects (it uses random numbers), not while rendering.
 */
export function createElement<T extends ElementType>(
  type: T,
  props: NewElementProps<T>,
): ElementOf<T> {
  const element = {
    id: createId(),
    width: 0,
    height: 0,
    angle: 0,
    strokeColor: DEFAULT_STROKE_COLOR,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    edges: type === "rectangle" || type === "diamond" ? "round" : "sharp",
    opacity: 100,
    seed: createSeed(),
    version: 1,
    isDeleted: false,
    groupIds: [],
    ...typeDefaults(type),
    ...props,
    type,
  };
  return element as unknown as ElementOf<T>;
}

/**
 * Returns a copy of the element with the changes applied and `version` one higher. The original is
 * not touched. If nothing really changes, the same element comes back (so caches stay valid).
 */
export function updateElement<T extends SceneElement>(element: T, changes: ElementChanges<T>): T {
  const record = element as unknown as Record<string, unknown>;
  const entries = Object.entries(changes);
  const changed = entries.some(([key, value]) => !Object.is(record[key], value));
  if (!changed) return element;
  return { ...element, ...changes, version: element.version + 1 };
}
