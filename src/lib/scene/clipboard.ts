import { getCommonBounds } from "@/lib/elements/bounds";
import { createId } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { isRecord, validateElement } from "@/lib/elements/validate";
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

/** A checked copy of something read from the clipboard, or null if it is not a proper element. */
function readElement(value: unknown): SceneElement | null {
  const result = validateElement(value);
  // nothing pasted can come back as deleted
  return result.ok ? { ...result.element, isDeleted: false } : null;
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
