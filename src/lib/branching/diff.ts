import type { SceneElement } from "@/lib/elements/types";

/**
 * Comparing two versions of a board, element by element, by id. Two elements with the same id are the
 * same when every field holds the same. The `version` field is left out on purpose: it only counts
 * changes made in one browser (so the drawing caches know to redraw) and means nothing from one branch to
 * the next. An element that is deleted counts as not being there, and the order of the layers is not part
 * of the comparison.
 */

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  if (keysA.length !== Object.keys(b).length) return false;
  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

/** The names of the fields that differ between two copies of an element (not the version). */
export function changedFields(a: SceneElement, b: SceneElement): string[] {
  const left = a as unknown as Record<string, unknown>;
  const right = b as unknown as Record<string, unknown>;
  const keys = [...Object.keys(left), ...Object.keys(right).filter((key) => !(key in left))];
  return keys.filter((key) => key !== "version" && !deepEqual(left[key], right[key]));
}

export function sameElement(a: SceneElement, b: SceneElement): boolean {
  return a === b || changedFields(a, b).length === 0;
}

/** The live elements by id (if an id is there twice, the first one counts). */
export function liveById(elements: readonly SceneElement[]): Map<string, SceneElement> {
  const map = new Map<string, SceneElement>();
  for (const element of elements) {
    if (!element.isDeleted && !map.has(element.id)) map.set(element.id, element);
  }
  return map;
}

export interface ChangedElement {
  id: string;
  before: SceneElement;
  after: SceneElement;
  /** Which fields differ. */
  fields: string[];
}

export interface SceneDiff {
  /** Only in the second scene. */
  added: SceneElement[];
  /** Only in the first scene. */
  removed: SceneElement[];
  /** In both, with different content. */
  changed: ChangedElement[];
  /** In both, the same. */
  unchanged: number;
}

/**
 * What is different between two scenes: `from` is the one on the left (the parent, the older), `to` the
 * one on the right. Added, removed and changed come back in the order of the scene they come from.
 */
export function diffScenes(from: readonly SceneElement[], to: readonly SceneElement[]): SceneDiff {
  const before = liveById(from);
  const after = liveById(to);
  const diff: SceneDiff = { added: [], removed: [], changed: [], unchanged: 0 };

  for (const [id, element] of after) {
    const other = before.get(id);
    if (!other) {
      diff.added.push(element);
      continue;
    }
    const fields = changedFields(other, element);
    if (fields.length === 0) diff.unchanged++;
    else diff.changed.push({ id, before: other, after: element, fields });
  }
  for (const [id, element] of before) if (!after.has(id)) diff.removed.push(element);
  return diff;
}

export function diffIsEmpty(diff: SceneDiff): boolean {
  return diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0;
}

const FIELD_ACTIONS: Record<string, string> = {
  x: "moved",
  y: "moved",
  width: "resized",
  height: "resized",
  angle: "rotated",
  strokeColor: "restyled",
  backgroundColor: "restyled",
  fillStyle: "restyled",
  strokeWidth: "restyled",
  strokeStyle: "restyled",
  roughness: "restyled",
  opacity: "restyled",
  edges: "restyled",
  text: "text",
  fontSize: "text",
  fontFamily: "text",
  textAlign: "text",
  lineHeight: "text",
  points: "reshaped",
  startArrowhead: "reshaped",
  endArrowhead: "reshaped",
  groupIds: "regrouped",
  startBinding: "reconnected",
  endBinding: "reconnected",
};

/** What a person would call a set of changed fields: ["x", "y", "strokeColor"] becomes ["moved", "restyled"]. */
export function describeFields(fields: readonly string[]): string[] {
  const words: string[] = [];
  for (const field of fields) {
    const word = FIELD_ACTIONS[field] ?? "edited";
    if (!words.includes(word)) words.push(word);
  }
  return words;
}

const TYPE_NAMES: Record<SceneElement["type"], string> = {
  rectangle: "Rectangle",
  diamond: "Diamond",
  ellipse: "Ellipse",
  line: "Line",
  arrow: "Arrow",
  pen: "Pen stroke",
  text: "Text",
  sticky: "Sticky note",
};

/** "Rectangle", or `Text "Users"` for a text (or a sticky note) with words in it. */
export function elementLabel(element: SceneElement): string {
  if (element.type !== "text" && element.type !== "sticky") return TYPE_NAMES[element.type];
  const words = element.text.replace(/\s+/g, " ").trim();
  if (words === "") return TYPE_NAMES[element.type];
  return `${TYPE_NAMES[element.type]} "${words.length > 24 ? `${words.slice(0, 23)}…` : words}"`;
}

/** One line about one change: "Rectangle added", "Arrow moved, reshaped". */
export function describeChange(change: {
  kind: "added" | "removed" | "changed";
  element: SceneElement;
  fields?: readonly string[];
}): string {
  const label = elementLabel(change.element);
  if (change.kind === "changed")
    return `${label} ${describeFields(change.fields ?? []).join(", ")}`;
  return `${label} ${change.kind}`;
}
