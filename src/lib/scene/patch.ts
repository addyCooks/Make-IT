import { updateElement, type AnyElementChanges, type ElementChanges } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";

/** "Change this element like this": the way moving, resizing, grouping and so on report their result. */
export interface ElementPatch {
  id: string;
  changes: AnyElementChanges;
}

/**
 * Applies the patches and returns the new list (same order). Elements without a patch are the very
 * same objects as before, and when nothing changes at all the very same list comes back.
 */
export function applyPatches(
  elements: readonly SceneElement[],
  patches: readonly ElementPatch[],
): readonly SceneElement[] {
  if (patches.length === 0) return elements;

  const byId = new Map<string, AnyElementChanges[]>();
  for (const patch of patches) {
    const list = byId.get(patch.id);
    if (list) list.push(patch.changes);
    else byId.set(patch.id, [patch.changes]);
  }

  let changed = false;
  const next = elements.map((element) => {
    const list = byId.get(element.id);
    if (!list) return element;
    let result = element;
    for (const changes of list) {
      result = updateElement(result, changes as ElementChanges<SceneElement>);
    }
    if (result !== element) changed = true;
    return result;
  });
  return changed ? next : elements;
}
