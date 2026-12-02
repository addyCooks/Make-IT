import type { Edges, FillStyle, FontFamily, StrokeStyle } from "@/lib/elements/types";
import { PASTEL_COLORS, PASTEL_NAMES } from "./palette";

/** One choice in a row of buttons: the value that is stored, and its name. */
export interface Option<T> {
  value: T;
  label: string;
  /** The full name for the tooltip, when the label on the button is a short form of it. */
  title?: string;
}

export const STROKE_WIDTH_OPTIONS: readonly Option<number>[] = [
  { value: 1, label: "Thin" },
  { value: 2, label: "Medium" },
  { value: 4, label: "Bold" },
];

export const STROKE_STYLE_OPTIONS: readonly Option<StrokeStyle>[] = [
  { value: "solid", label: "Solid" },
  { value: "dashed", label: "Dashed" },
  { value: "dotted", label: "Dotted" },
];

/** The "sloppiness" of the hand-drawn look. */
export const ROUGHNESS_OPTIONS: readonly Option<number>[] = [
  { value: 0, label: "Architect" },
  { value: 1, label: "Artist" },
  { value: 2, label: "Cartoonist" },
];

export const EDGE_OPTIONS: readonly Option<Edges>[] = [
  { value: "sharp", label: "Sharp" },
  { value: "round", label: "Round" },
];

export const FILL_STYLE_OPTIONS: readonly Option<FillStyle>[] = [
  { value: "hachure", label: "Hachure" },
  { value: "cross-hatch", label: "Cross", title: "Cross-hatch" },
  { value: "solid", label: "Solid" },
];

export const FONT_SIZE_OPTIONS: readonly Option<number>[] = [
  { value: 16, label: "S" },
  { value: 20, label: "M" },
  { value: 28, label: "L" },
  { value: 36, label: "XL" },
];

export const FONT_FAMILY_OPTIONS: readonly Option<FontFamily>[] = [
  { value: "hand", label: "Hand" },
  { value: "sans", label: "Sans" },
  { value: "mono", label: "Mono" },
];

/** Ten colours for lines and text. */
export const STROKE_COLORS: readonly string[] = [
  "#1e1e1e",
  "#e03131",
  "#2f9e44",
  "#1971c2",
  "#f08c00",
  "#6741d9",
  "#c2255c",
  "#0c8599",
  "#868e96",
  "#ffffff",
];

/**
 * Colours for filling shapes: "no fill", then the six pastels of the new look (the palette's order), a warm grey and
 * white. A seventh choice, "Random", sits beside them in the panel: it is a setting, not a colour.
 */
export const BACKGROUND_COLORS: readonly string[] = [
  "transparent",
  ...PASTEL_NAMES.map((name) => PASTEL_COLORS[name]),
  "#e7e5de",
  "#ffffff",
];
