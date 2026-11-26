import type { SceneElement } from "@/lib/elements/types";

/**
 * The scene after going back (or forward) to the state in `target`, starting from the scene as it is
 * now (`current`).
 * - The elements come in the order of `target`, so layer changes are undone as well.
 * - An element that is different from the one in `target` gets the target's content back, with a
 *   version higher than any it had before. Versions never go down: the drawing caches and, later,
 *   merging and collaboration all rely on that.
 * - An element that exists now but not in `target` was added after it. It is hidden, not removed
 *   (deleted elements always stay in the scene), and goes at the end of the list.
 * - Elements that did not change stay the very same objects, and if nothing differs at all the very
 *   same list comes back.
 */
export function restoreElements(
  current: readonly SceneElement[],
  target: readonly SceneElement[],
): readonly SceneElement[] {
  const now = new Map(current.map((element) => [element.id, element]));
  const wanted = new Set(target.map((element) => element.id));

  const restored = target.map((element) => {
    const existing = now.get(element.id);
    if (!existing || existing === element) return element;
    return { ...element, version: Math.max(existing.version, element.version) + 1 };
  });

  const hidden = current
    .filter((element) => !wanted.has(element.id))
    .map((element) =>
      element.isDeleted ? element : { ...element, isDeleted: true, version: element.version + 1 },
    );

  const result = [...restored, ...hidden];
  const unchanged =
    result.length === current.length && result.every((element, i) => element === current[i]);
  return unchanged ? current : result;
}
