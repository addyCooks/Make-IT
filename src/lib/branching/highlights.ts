import { getElementBounds } from "@/lib/elements/bounds";
import type { SceneElement } from "@/lib/elements/types";
import type { Box } from "@/lib/geometry/box";
import { exportBounds } from "@/lib/export/bounds";
import type { SceneDiff } from "./diff";

/** What a coloured box in the compare view means. */
export type ChangeKind = "added" | "removed" | "changed";

/** Green for what was added, red for what was removed, yellow for what changed. */
export const CHANGE_COLORS: Record<ChangeKind, string> = {
  added: "#2f9e44",
  removed: "#e03131",
  changed: "#f59f00",
};

/** How far a coloured box reaches past the element it marks, in scene units. */
export const HIGHLIGHT_MARGIN = 6;

export interface HighlightBox {
  id: string;
  kind: ChangeKind;
  /** In scene units. */
  box: Box;
}

function boxAround(element: SceneElement): Box {
  const box = getElementBounds(element);
  return {
    x: box.x - HIGHLIGHT_MARGIN,
    y: box.y - HIGHLIGHT_MARGIN,
    width: box.width + 2 * HIGHLIGHT_MARGIN,
    height: box.height + 2 * HIGHLIGHT_MARGIN,
  };
}

/**
 * The coloured boxes to draw on one side of the compare view. The left board is shown as it was: what
 * was removed is red and what changed is yellow. The right board is shown as it is now: what was added is
 * green and what changed is yellow. (Each changed element is marked on both sides, in its own place.)
 */
export function highlightBoxes(diff: SceneDiff, side: "left" | "right"): HighlightBox[] {
  const changed = diff.changed.map((change) => ({
    id: change.id,
    kind: "changed" as const,
    box: boxAround(side === "left" ? change.before : change.after),
  }));
  const others =
    side === "left"
      ? diff.removed.map((e) => ({ id: e.id, kind: "removed" as const, box: boxAround(e) }))
      : diff.added.map((e) => ({ id: e.id, kind: "added" as const, box: boxAround(e) }));
  return [...changed, ...others];
}

/** How many elements of each kind there are in the diff. */
export function countHighlights(diff: SceneDiff): Record<ChangeKind, number> {
  return { added: diff.added.length, removed: diff.removed.length, changed: diff.changed.length };
}

/**
 * One box around both boards. Drawing both with this box (at the same scale) puts every element at the
 * same place on both sides, so they can be compared by eye. Null when both boards are empty.
 */
export function comparisonBounds(
  left: readonly SceneElement[],
  right: readonly SceneElement[],
): Box | null {
  return exportBounds([...left, ...right]);
}
