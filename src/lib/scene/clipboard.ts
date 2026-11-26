import { getCommonBounds } from "@/lib/elements/bounds";
import { createElement, createId, type NewElementProps } from "@/lib/elements/create";
import type { ElementType, SceneElement } from "@/lib/elements/types";
import { boxCenter } from "@/lib/geometry/box";
import type { Point } from "@/lib/geometry/viewport";

/** Marks our JSON on the clipboard, so other text (and other apps' JSON) is not mistaken for elements. */
const CLIPBOARD_TAG = "rea/elements";

/**
 * The picked elements as the text that goes on the clipboard: JSON, so it can also be pasted into
 * another browser tab (or another computer). Deleted elements are left out. Null if nothing is picked.
 */
export function serializeElements(
  elements: readonly SceneElement[],
  ids: readonly string[],
): string | null {
  const wanted = new Set(ids);
  const picked = elements.filter((element) => !element.isDeleted && wanted.has(element.id));
  if (picked.length === 0) return null;
  return JSON.stringify({ type: CLIPBOARD_TAG, version: 1, elements: picked });
}

type Json = Record<string, unknown>;

const ELEMENT_TYPES = new Set<string>([
  "rectangle",
  "diamond",
  "ellipse",
  "line",
  "arrow",
  "pen",
  "text",
]);
/** Fields that, when present, must be one of a few words. Anything else could break drawing. */
const CHOICES: Record<string, readonly unknown[]> = {
  fillStyle: ["hachure", "cross-hatch", "solid"],
  strokeStyle: ["solid", "dashed", "dotted"],
  edges: ["sharp", "round"],
  fontFamily: ["hand", "sans", "mono"],
  textAlign: ["left", "center", "right"],
  startArrowhead: [null, "arrow"],
  endArrowhead: [null, "arrow"],
};
const NUMBER_FIELDS = [
  "angle",
  "strokeWidth",
  "roughness",
  "opacity",
  "seed",
  "version",
  "fontSize",
  "lineHeight",
];
const STRING_FIELDS = ["strokeColor", "backgroundColor", "text"];

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isPoint = (value: unknown): boolean =>
  isRecord(value) && isNumber(value.x) && isNumber(value.y);
const isBinding = (value: unknown): boolean =>
  value === null || (isRecord(value) && typeof value.elementId === "string");

/** A checked copy of something read from the clipboard, or null if it is not a proper element. */
function readElement(value: unknown): SceneElement | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id === "") return null;
  if (typeof value.type !== "string" || !ELEMENT_TYPES.has(value.type)) return null;
  if (!["x", "y", "width", "height"].every((key) => isNumber(value[key]))) return null;

  for (const key of NUMBER_FIELDS) {
    if (key in value && !isNumber(value[key])) return null;
  }
  for (const key of STRING_FIELDS) {
    if (key in value && typeof value[key] !== "string") return null;
  }
  for (const [key, allowed] of Object.entries(CHOICES)) {
    if (key in value && !allowed.includes(value[key])) return null;
  }
  if ("groupIds" in value) {
    if (!Array.isArray(value.groupIds) || !value.groupIds.every((g) => typeof g === "string")) {
      return null;
    }
  }
  if ("points" in value) {
    if (!Array.isArray(value.points) || !value.points.every(isPoint)) return null;
  }
  for (const key of ["startBinding", "endBinding"]) {
    if (key in value && !isBinding(value[key])) return null;
  }

  // createElement fills in whatever is missing; nothing pasted can come back as deleted
  const element = createElement(
    value.type as ElementType,
    value as unknown as NewElementProps<ElementType>,
  );
  return { ...element, isDeleted: false } as SceneElement;
}

/**
 * Reads the clipboard text. Gives the elements in it, or null when it is not our JSON or any element
 * in it is broken (then nothing is pasted at all). Missing style fields are filled with defaults.
 */
export function parseClipboard(text: string): SceneElement[] | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(data) || data.type !== CLIPBOARD_TAG) return null;
  if (!Array.isArray(data.elements) || data.elements.length === 0) return null;

  const elements: SceneElement[] = [];
  for (const raw of data.elements) {
    const element = readElement(raw);
    if (!element) return null;
    elements.push(element);
  }
  return elements;
}

/**
 * Fresh copies of the elements, moved by `shift`. Every copy has a new id and version 1. Copied
 * groups get new group ids (shared by their copies), and an arrow stays attached to the copy of its
 * shape; if the shape was not copied too, the arrow end is simply free.
 */
export function cloneElements(
  elements: readonly SceneElement[],
  shift: Point,
  newId: () => string = createId,
): SceneElement[] {
  const ids = new Map(elements.map((element) => [element.id, newId()]));
  const groups = new Map<string, string>();
  const groupFor = (oldId: string): string => {
    let id = groups.get(oldId);
    if (!id) {
      id = newId();
      groups.set(oldId, id);
    }
    return id;
  };
  const rebind = (binding: { elementId: string } | null) => {
    const target = binding ? ids.get(binding.elementId) : undefined;
    return target ? { elementId: target } : null;
  };

  return elements.map((element) => {
    const copy = {
      ...element,
      id: ids.get(element.id)!,
      x: element.x + shift.x,
      y: element.y + shift.y,
      version: 1,
      isDeleted: false,
      groupIds: element.groupIds.map(groupFor),
    } as SceneElement;
    if (copy.type === "line" || copy.type === "arrow") {
      copy.points = copy.points.map((p) => ({ ...p }));
      copy.startBinding = rebind(copy.startBinding);
      copy.endBinding = rebind(copy.endBinding);
    } else if (copy.type === "pen") {
      copy.points = copy.points.map((p) => ({ ...p }));
    }
    return copy;
  });
}

/** How far to move the elements so that the box around all of them is centred on `center`. */
export function shiftToCenter(elements: readonly SceneElement[], center: Point): Point {
  const bounds = getCommonBounds(elements);
  if (!bounds) return { x: 0, y: 0 };
  const middle = boxCenter(bounds);
  return { x: center.x - middle.x, y: center.y - middle.y };
}
