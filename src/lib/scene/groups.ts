import type { SceneElement } from "@/lib/elements/types";
import type { ElementPatch } from "./patch";

/**
 * Groups are just ids listed in each member's `groupIds`, innermost group first. A group inside a
 * group therefore has its outer id last. The outermost group is the one you pick when you click.
 */
export function outermostGroupId(element: SceneElement): string | null {
  return element.groupIds.at(-1) ?? null;
}

/**
 * The ids plus every other live element that shares an outermost group with one of them, in scene
 * order and without repeats. Clicking one member of a group therefore selects the whole group.
 */
export function expandToGroups(
  elements: readonly SceneElement[],
  ids: readonly string[],
): string[] {
  const wanted = new Set(ids);
  const groups = new Set<string>();
  for (const element of elements) {
    if (element.isDeleted || !wanted.has(element.id)) continue;
    const group = outermostGroupId(element);
    if (group) groups.add(group);
  }
  return elements
    .filter((element) => {
      if (element.isDeleted) return false;
      const group = outermostGroupId(element);
      return wanted.has(element.id) || (group !== null && groups.has(group));
    })
    .map((element) => element.id);
}

/**
 * Puts the picked elements in a new group (`groupId` is the new, outermost group). A group needs at
 * least two elements, and picking what already is exactly one group changes nothing.
 */
export function groupElements(
  elements: readonly SceneElement[],
  ids: readonly string[],
  groupId: string,
): ElementPatch[] {
  const wanted = new Set(ids);
  const picked = elements.filter((element) => !element.isDeleted && wanted.has(element.id));
  if (picked.length < 2) return [];

  const first = outermostGroupId(picked[0]);
  if (first !== null && picked.every((element) => outermostGroupId(element) === first)) return [];

  return picked.map((element) => ({
    id: element.id,
    changes: { groupIds: [...element.groupIds, groupId] },
  }));
}

/** Takes the picked elements out of their outermost group. Inner groups stay as they are. */
export function ungroupElements(
  elements: readonly SceneElement[],
  ids: readonly string[],
): ElementPatch[] {
  const wanted = new Set(ids);
  return elements
    .filter(
      (element) => !element.isDeleted && wanted.has(element.id) && element.groupIds.length > 0,
    )
    .map((element) => ({ id: element.id, changes: { groupIds: element.groupIds.slice(0, -1) } }));
}
