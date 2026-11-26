import * as Y from "yjs";
import type { SceneElement } from "@/lib/elements/types";
import { validateElement } from "@/lib/elements/validate";

/**
 * How the board is stored in a Yjs document, which is what people share:
 *
 * - `elements`: a map from an element's id to a small map of that element's fields. One field per
 *   entry means two people who change different things on the same shape (one moves it, one colours
 *   it) both keep their change; two who change the same field end up with the same value (the
 *   later one wins, the same for everybody).
 * - `order`: a list of ids, back to front, which is the stacking order.
 *
 * The `version` of an element is not shared. It only tells this browser's drawing caches that
 * something changed, so every browser counts its own.
 */
export interface SceneDoc {
  doc: Y.Doc;
  elements: Y.Map<Y.Map<unknown>>;
  order: Y.Array<string>;
}

/** The origin of changes made by this browser's own editing (see Y.UndoManager's trackedOrigins). */
export const LOCAL_ORIGIN = "rea-local";
/**
 * The origin of changes this browser makes that are not an undo step of their own: they are shared
 * like any other, but undo does not take them back (loading a saved board, for example).
 */
export const UNTRACKED_ORIGIN = "rea-untracked";

/** Did this browser itself make the change (as opposed to other people, the saved copy or undo)? */
export const isOwnOrigin = (origin: unknown): boolean =>
  origin === LOCAL_ORIGIN || origin === UNTRACKED_ORIGIN;

export function getSceneDoc(doc: Y.Doc): SceneDoc {
  return {
    doc,
    elements: doc.getMap<Y.Map<unknown>>("elements"),
    order: doc.getArray<string>("order"),
  };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) =>
    deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

/** The fields of an element that are shared: all of them but the version. */
function sharedFields(element: SceneElement): Array<[string, unknown]> {
  return Object.entries(element).filter(([key]) => key !== "version");
}

type Operation =
  | { kind: "create"; element: SceneElement }
  | { kind: "set"; map: Y.Map<unknown>; key: string; value: unknown }
  | { kind: "unset"; map: Y.Map<unknown>; key: string };

/** Makes the stored order equal `wanted`, moving as little as possible. */
function applyOrder(order: Y.Array<string>, wanted: readonly string[]): void {
  const current = order.toArray();
  // the usual case: everything that was there stays, new ids come at the end
  if (current.length <= wanted.length && current.every((id, i) => id === wanted[i])) {
    if (current.length < wanted.length) order.push(wanted.slice(current.length));
    return;
  }
  for (let i = 0; i < wanted.length; i++) {
    if (current[i] === wanted[i]) continue;
    const later = current.indexOf(wanted[i], i + 1);
    if (later !== -1) {
      order.delete(later, 1);
      current.splice(later, 1);
    }
    order.insert(i, [wanted[i]]);
    current.splice(i, 0, wanted[i]);
  }
  if (current.length > wanted.length) order.delete(wanted.length, current.length - wanted.length);
}

function sameIdSequence(a: readonly SceneElement[], b: readonly SceneElement[]): boolean {
  return a.length === b.length && a.every((element, i) => element.id === b[i].id);
}

/**
 * Writes the difference between two lists of elements into the document, as one change made by this
 * browser: new elements are added, changed fields are set (only those), elements that are gone are
 * removed and the stacking order is brought in line. Elements that are the very same object in both
 * lists cost nothing, and if nothing differs the document is not touched at all.
 */
export function writeScene(
  scene: SceneDoc,
  previous: readonly SceneElement[],
  next: readonly SceneElement[],
  origin: unknown = LOCAL_ORIGIN,
): void {
  if (previous === next) return;
  const before = new Map(previous.map((element) => [element.id, element]));
  const nextIds = new Set(next.map((element) => element.id));

  // first work out what has to be done, so that nothing is opened when there is nothing to do
  const operations: Operation[] = [];
  for (const element of next) {
    if (before.get(element.id) === element) continue;
    const map = scene.elements.get(element.id);
    if (!map) {
      operations.push({ kind: "create", element });
      continue;
    }
    const fields = sharedFields(element);
    const present = new Set(fields.map(([key]) => key));
    for (const [key, value] of fields) {
      if (!map.has(key) || !deepEqual(map.get(key), value)) {
        operations.push({ kind: "set", map, key, value });
      }
    }
    for (const key of map.keys()) {
      if (!present.has(key)) operations.push({ kind: "unset", map, key });
    }
  }
  const removed = previous.filter((element) => !nextIds.has(element.id));
  const orderChanged = !sameIdSequence(previous, next);
  if (operations.length === 0 && removed.length === 0 && !orderChanged) return;

  scene.doc.transact(() => {
    for (const operation of operations) {
      if (operation.kind === "create") {
        scene.elements.set(operation.element.id, new Y.Map(sharedFields(operation.element)));
      } else if (operation.kind === "set") {
        operation.map.set(operation.key, operation.value);
      } else {
        operation.map.delete(operation.key);
      }
    }
    for (const element of removed) scene.elements.delete(element.id);
    if (orderChanged) {
      applyOrder(
        scene.order,
        next.map((element) => element.id),
      );
    }
  }, origin);
}

/**
 * One element as stored, or null when what is stored is not a usable element (other people's data
 * is checked like a file would be). When `previous` has the same content the very same object comes
 * back, so unchanged elements stay unchanged for the drawing caches and the grid; otherwise the
 * element is new, with a version one higher than `previous` had.
 */
export function readElement(
  id: string,
  stored: unknown,
  previous?: SceneElement,
): SceneElement | null {
  if (!(stored instanceof Y.Map)) return null;
  const raw = stored.toJSON() as Record<string, unknown>;
  if (raw.id !== id) return null;

  if (previous) {
    const fields = sharedFields(previous);
    if (
      Object.keys(raw).length === fields.length &&
      fields.every(([key, value]) => deepEqual(raw[key], value))
    ) {
      return previous;
    }
  }
  const checked = validateElement({ ...raw, version: 1 });
  if (!checked.ok) return null;
  return { ...checked.element, version: (previous?.version ?? 0) + 1 };
}

/** The ids in stacking order, once each, only those that have an element; strays go last. */
export function orderedIds(scene: SceneDoc): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const id of scene.order.toArray()) {
    if (seen.has(id) || !scene.elements.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  const strays = [...scene.elements.keys()].filter((id) => !seen.has(id)).sort();
  return [...ids, ...strays];
}

/**
 * Every element of the document, back to front. Pass the elements as they were before (`previous`)
 * and the ones that did not change come back as the same objects (and the same list when nothing
 * changed at all).
 */
export function readScene(scene: SceneDoc, previous?: readonly SceneElement[]): SceneElement[] {
  const before = previous ? new Map(previous.map((element) => [element.id, element])) : null;
  const result: SceneElement[] = [];
  for (const id of orderedIds(scene)) {
    const element = readElement(id, scene.elements.get(id), before?.get(id));
    if (element) result.push(element);
  }
  if (
    previous &&
    result.length === previous.length &&
    result.every((el, i) => el === previous[i])
  ) {
    return previous as SceneElement[];
  }
  return result;
}
