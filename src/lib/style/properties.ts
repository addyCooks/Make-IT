import { DEFAULT_STROKE_COLOR, TEXT_DEFAULTS, type ElementChanges } from "@/lib/elements/create";
import type {
  Edges,
  ElementType,
  FillStyle,
  FontFamily,
  SceneElement,
  StrokeStyle,
  TextElement,
} from "@/lib/elements/types";
import { clamp } from "@/lib/geometry/clamp";
import { fontString } from "@/lib/render/fonts";
import { layoutText } from "@/lib/render/textLayout";
import type { ElementPatch } from "@/lib/scene/patch";

/** The style settings the properties panel can change. */
export interface ElementStyle {
  strokeColor: string;
  /** "transparent" or a colour. */
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  /** 0 = architect, 1 = artist, 2 = cartoonist. */
  roughness: number;
  edges: Edges;
  /** 0 to 100. */
  opacity: number;
  fontSize: number;
  fontFamily: FontFamily;
}

export type StyleProperty = keyof ElementStyle;

/** One or more settings to change, for example `{ strokeColor: "#e03131" }`. */
export type StyleChange = Partial<ElementStyle>;

/** What a new element looks like before anyone has changed a setting (the same as createElement). */
export const DEFAULT_STYLE: ElementStyle = {
  strokeColor: DEFAULT_STROKE_COLOR,
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 2,
  strokeStyle: "solid",
  roughness: 1,
  edges: "round",
  opacity: 100,
  fontSize: TEXT_DEFAULTS.fontSize,
  fontFamily: TEXT_DEFAULTS.fontFamily,
};

const SHAPES: ElementType[] = ["rectangle", "diamond", "ellipse"];
const LINES: ElementType[] = ["line", "arrow"];

/**
 * Which kinds of element each setting means something for. A sticky note has its own look (dark ink, a soft shadow, words
 * that fit the paper), so only its colour, its font and how see-through it is can change.
 */
const APPLIES_TO: Record<StyleProperty, readonly ElementType[]> = {
  strokeColor: [...SHAPES, ...LINES, "pen", "text"],
  backgroundColor: [...SHAPES, "sticky"],
  fillStyle: SHAPES,
  strokeWidth: [...SHAPES, ...LINES, "pen"],
  strokeStyle: [...SHAPES, ...LINES],
  roughness: [...SHAPES, ...LINES],
  edges: ["rectangle", "diamond"],
  opacity: [...SHAPES, ...LINES, "pen", "text", "sticky"],
  fontSize: ["text"],
  fontFamily: ["text", "sticky"],
};

export const STYLE_PROPERTIES = Object.keys(APPLIES_TO) as StyleProperty[];

/** Does this setting mean anything for this kind of element? (A line has no fill, shapes have no font.) */
export function appliesTo(property: StyleProperty, type: ElementType): boolean {
  return APPLIES_TO[property].includes(type);
}

const MIN_FONT_SIZE = 4;
const MAX_FONT_SIZE = 400;

/** Keeps a value inside what the setting allows. */
function limit<K extends StyleProperty>(property: K, value: ElementStyle[K]): ElementStyle[K] {
  if (property === "opacity") return clamp(value as number, 0, 100) as ElementStyle[K];
  if (property === "fontSize") {
    return clamp(value as number, MIN_FONT_SIZE, MAX_FONT_SIZE) as ElementStyle[K];
  }
  return value;
}

/**
 * The patches that apply a style change to every element it applies to; the others get none. A
 * text box is measured again when its font size or family changes, so it still fits its words
 * (`measure` tells the width of a piece of text in a CSS font: the browser asks a canvas, tests fake it).
 * Elements that already have the value get no patch.
 */
export function styleChanges(
  elements: readonly SceneElement[],
  change: StyleChange,
  measure: (text: string, font: string) => number,
): ElementPatch[] {
  const patches: ElementPatch[] = [];
  for (const element of elements) {
    const current = element as unknown as Record<string, unknown>;
    const changes: Record<string, unknown> = {};
    for (const property of STYLE_PROPERTIES) {
      const wanted = change[property];
      if (wanted === undefined || !appliesTo(property, element.type)) continue;
      // a note is always on coloured paper: "no fill" means nothing to it
      if (property === "backgroundColor" && element.type === "sticky" && wanted === "transparent") {
        continue;
      }
      const value = limit(property, wanted as never);
      if (!Object.is(current[property], value)) changes[property] = value;
    }

    if (element.type === "text" && ("fontSize" in changes || "fontFamily" in changes)) {
      const size = (changes.fontSize as number | undefined) ?? element.fontSize;
      const family = (changes.fontFamily as FontFamily | undefined) ?? element.fontFamily;
      const font = fontString(family, size);
      const layout = layoutText(element.text, size, element.lineHeight, (line) =>
        measure(line, font),
      );
      changes.width = layout.width;
      changes.height = layout.height;
    }

    if (Object.keys(changes).length > 0) {
      patches.push({ id: element.id, changes: changes as ElementChanges<TextElement> });
    }
  }
  return patches;
}

/** What the panel shows for a setting when the selected elements do not all agree. */
export const MIXED = "mixed" as const;

/** For each setting: the value all selected elements share, MIXED, or absent when none of them has it. */
export type StyleSummary = { [K in StyleProperty]?: ElementStyle[K] | typeof MIXED };

/** The settings of the elements, for the properties panel. Deleted elements are ignored. */
export function commonStyle(elements: readonly SceneElement[]): StyleSummary {
  const live = elements.filter((element) => !element.isDeleted);
  const summary: Record<string, unknown> = {};
  for (const property of STYLE_PROPERTIES) {
    const relevant = live.filter((element) => appliesTo(property, element.type));
    if (relevant.length === 0) continue;
    const valueOf = (element: SceneElement) =>
      (element as unknown as Record<string, unknown>)[property];
    const first = valueOf(relevant[0]);
    summary[property] = relevant.every((element) => Object.is(valueOf(element), first))
      ? first
      : MIXED;
  }
  return summary as StyleSummary;
}

/**
 * The settings a new element of this kind takes from the style that was used last (only the ones
 * that kind uses), ready to give to `createElement`.
 */
export function newElementStyle(type: ElementType, style: ElementStyle): StyleChange {
  const result: Record<string, unknown> = {};
  for (const property of STYLE_PROPERTIES) {
    if (appliesTo(property, type)) result[property] = style[property];
  }
  return result as StyleChange;
}
