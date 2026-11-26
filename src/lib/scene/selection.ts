import { getElementBounds } from "@/lib/elements/bounds";
import type { SceneElement } from "@/lib/elements/types";
import { boxContainsBox, type Box } from "@/lib/geometry/box";
import { candidatesInBox } from "@/lib/spatial/sceneIndex";
import { expandToGroups, outermostGroupId } from "./groups";

/** The keys held down while clicking. `ctrl` also stands for Cmd on a Mac. */
export interface ClickModifiers {
  shift: boolean;
  ctrl: boolean;
}

/** What a click on `hit` picks: its whole group, or just the element itself when Ctrl is held. */
function idsFor(elements: readonly SceneElement[], hit: SceneElement, ctrl: boolean): string[] {
  return ctrl ? [hit.id] : expandToGroups(elements, [hit.id]);
}

function union(first: readonly string[], second: readonly string[]): string[] {
  return [...first, ...second.filter((id) => !first.includes(id))];
}

/**
 * The selection after the mouse button goes down on `hit` (null = empty canvas).
 * - A plain press selects what was hit (its whole group; Ctrl picks one member of a group).
 * - Pressing something that is already selected keeps the selection, so that all of it can be dragged.
 * - Shift adds to the selection, and pressing empty canvas with Shift keeps it.
 */
export function selectOnPress(
  elements: readonly SceneElement[],
  selected: readonly string[],
  hit: SceneElement | null,
  modifiers: ClickModifiers,
): string[] {
  if (!hit) return modifiers.shift ? [...selected] : [];
  if (selected.includes(hit.id)) return [...selected];
  const ids = idsFor(elements, hit, modifiers.ctrl);
  return modifiers.shift ? union(selected, ids) : ids;
}

/**
 * The selection after the button is released without the pointer having moved (a real click).
 * - A plain click on one of several selected elements narrows the selection to that element.
 * - Shift + click on an element that was already selected when pressed removes it again.
 * `wasSelectedOnPress` says whether the element was already selected before the press.
 */
export function selectOnClick(
  elements: readonly SceneElement[],
  selected: readonly string[],
  hit: SceneElement | null,
  modifiers: ClickModifiers,
  wasSelectedOnPress: boolean,
): string[] {
  if (!hit) return [...selected];
  const ids = idsFor(elements, hit, modifiers.ctrl);
  if (modifiers.shift) {
    return wasSelectedOnPress ? selected.filter((id) => !ids.includes(id)) : [...selected];
  }
  return selected.includes(hit.id) ? ids : [...selected];
}

/**
 * The elements completely inside the box (as drawn, so a rotated element counts by its turned box).
 * A group is only taken when all of its members are inside.
 */
export function idsInBox(elements: readonly SceneElement[], box: Box): string[] {
  // on a big board only the elements near the box are measured (a short list comes back whole)
  const covered = candidatesInBox(elements, box).filter(
    (element) => !element.isDeleted && boxContainsBox(box, getElementBounds(element)),
  );
  const inside = new Set(covered.map((element) => element.id));

  // a group is only taken when every live member is inside; look through the list once for that
  const groups = new Set<string>();
  for (const element of covered) {
    const group = outermostGroupId(element);
    if (group !== null) groups.add(group);
  }
  const incomplete = new Set<string>();
  if (groups.size > 0) {
    for (const other of elements) {
      if (other.isDeleted || inside.has(other.id)) continue;
      const group = outermostGroupId(other);
      if (group !== null && groups.has(group)) incomplete.add(group);
    }
  }
  return covered
    .filter((element) => {
      const group = outermostGroupId(element);
      return group === null || !incomplete.has(group);
    })
    .map((element) => element.id);
}

/** Every live element, in scene order. */
export function selectAll(elements: readonly SceneElement[]): string[] {
  return elements.filter((element) => !element.isDeleted).map((element) => element.id);
}
