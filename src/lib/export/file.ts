import { CHOICES, isRecord, validateElement } from "@/lib/elements/validate";
import type { SceneElement } from "@/lib/elements/types";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/geometry/zoom";
import type { Viewport } from "@/lib/geometry/viewport";
import type { ElementStyle } from "@/lib/style/properties";

/** What kind of file a .rea file is. */
export const FILE_TYPE = "rea";
/** The version of the file layout. A newer version number than this one means a newer REA made the file. */
export const FILE_VERSION = 1;

/**
 * What autosave remembers besides the drawing: where the view was, whether the grid was on, and the
 * style used last. Every part is optional.
 */
export interface ReaAppState {
  viewport?: Viewport;
  gridEnabled?: boolean;
  lastStyle?: Partial<ElementStyle>;
}

export type ParseResult =
  | { ok: true; elements: SceneElement[]; appState: ReaAppState | null }
  | { ok: false; error: string };

/**
 * The text of a .rea file (JSON) for these elements. Deleted elements are left out. `appState` is
 * only given when autosaving; a file that is exported to share has no view or style in it.
 */
export function serializeScene(
  elements: readonly SceneElement[],
  options: { appState?: ReaAppState; now?: Date } = {},
): string {
  return JSON.stringify({
    type: FILE_TYPE,
    version: FILE_VERSION,
    exportedAt: (options.now ?? new Date()).toISOString(),
    elements: elements.filter((element) => !element.isDeleted),
    ...(options.appState ? { appState: options.appState } : {}),
  });
}

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** The numeric settings of a style and the range each may have. */
const NUMBER_RANGES: Record<string, [number, number]> = {
  strokeWidth: [0.5, 50],
  roughness: [0, 2],
  opacity: [0, 100],
  fontSize: [4, 400],
};
const COLOR_KEYS = ["strokeColor", "backgroundColor"];

/** Keeps the good parts of the saved view and style and drops the damaged ones, so a bad piece never blocks the file. */
function readAppState(value: unknown): ReaAppState | null {
  if (!isRecord(value)) return null;
  const state: ReaAppState = {};

  const view = value.viewport;
  if (
    isRecord(view) &&
    isNumber(view.x) &&
    isNumber(view.y) &&
    isNumber(view.zoom) &&
    view.zoom >= MIN_ZOOM &&
    view.zoom <= MAX_ZOOM
  ) {
    state.viewport = { x: view.x, y: view.y, zoom: view.zoom };
  }
  if (typeof value.gridEnabled === "boolean") state.gridEnabled = value.gridEnabled;

  if (isRecord(value.lastStyle)) {
    const style: Record<string, unknown> = {};
    for (const [key, saved] of Object.entries(value.lastStyle)) {
      if (COLOR_KEYS.includes(key) && typeof saved === "string") style[key] = saved;
      else if (key in CHOICES && CHOICES[key].includes(saved)) style[key] = saved;
      else if (key in NUMBER_RANGES && isNumber(saved)) {
        const [min, max] = NUMBER_RANGES[key];
        if (saved >= min && saved <= max) style[key] = saved;
      }
    }
    if (Object.keys(style).length > 0) state.lastStyle = style as Partial<ElementStyle>;
  }

  return Object.keys(state).length > 0 ? state : null;
}

const NOT_REA =
  "This file isn't a REA board. Open a file that was saved from REA (it ends in .rea).";

/**
 * Reads the text of a .rea file. Never throws: a file that cannot be used gives a plain-language
 * message that says what is wrong, ready to show to the person who chose it.
 */
export function parseScene(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error:
        "This file isn't a REA board: it isn't valid JSON, so it may be damaged or a different kind of file.",
    };
  }
  if (!isRecord(data) || data.type !== FILE_TYPE) return { ok: false, error: NOT_REA };

  if (!isNumber(data.version) || !Number.isInteger(data.version) || data.version < 1) {
    return {
      ok: false,
      error: "This REA file doesn't say which version of REA made it, so it can't be opened.",
    };
  }
  if (data.version > FILE_VERSION) {
    return {
      ok: false,
      error: `This board was saved by a newer version of REA (file version ${data.version}; this REA reads up to version ${FILE_VERSION}). Update REA and try again.`,
    };
  }
  if (!Array.isArray(data.elements)) {
    return {
      ok: false,
      error: "This REA file has no list of elements, so there is nothing to open.",
    };
  }

  const elements: SceneElement[] = [];
  const seen = new Map<string, number>();
  for (const [index, raw] of data.elements.entries()) {
    const result = validateElement(raw);
    const number = index + 1;
    if (!result.ok) {
      const kind = isRecord(raw) && typeof raw.type === "string" ? ` (${raw.type})` : "";
      return { ok: false, error: `Element ${number}${kind} is broken: ${result.reason}.` };
    }
    const first = seen.get(result.element.id);
    if (first !== undefined) {
      return {
        ok: false,
        error: `Elements ${first} and ${number} have the same id ("${result.element.id}"), so this file is damaged.`,
      };
    }
    seen.set(result.element.id, number);
    if (!result.element.isDeleted) elements.push(result.element);
  }

  return { ok: true, elements, appState: readAppState(data.appState) };
}
