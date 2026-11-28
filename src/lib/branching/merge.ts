import type { SceneElement } from "@/lib/elements/types";
import { liveById, sameElement } from "./diff";

/**
 * Merging a branch back into its parent, like a three-way merge in Git. There are three versions of the
 * board: `base` (how it was when the branch was made), `mine` (the parent now) and `theirs` (the branch
 * now). For every element, by id:
 *
 * - changed (or drawn, or deleted) only in the branch: the branch's version is taken;
 * - changed only in the parent, or in neither: the parent's version stays;
 * - the same on both sides: nothing to decide;
 * - changed in both in different ways (or deleted on one side and changed on the other, or drawn on both
 *   sides with different content): a **conflict**, to be settled by choosing "mine" or "theirs".
 *
 * Until a choice is made a conflict keeps the parent's version, so nothing is lost by accident. The layer
 * order of the parent is kept; elements that only the branch has come after them, in the branch's order
 * (a change of layers on its own is not merged).
 */

export type ConflictKind = "changed-both" | "deleted-vs-changed" | "added-both";
export type Choice = "mine" | "theirs";

export interface Conflict {
  id: string;
  kind: ConflictKind;
  /** The element when the branch was made, or null when it did not exist then. */
  base: SceneElement | null;
  /** In the parent now, or null when it was deleted there. */
  mine: SceneElement | null;
  /** In the branch now, or null when it was deleted there. */
  theirs: SceneElement | null;
}

export interface MergeResult {
  /** The board after the merge: live elements only, with every choice applied. */
  merged: SceneElement[];
  /** Every element that needs a choice, in the order they were found. */
  conflicts: Conflict[];
  /** The conflicts that no choice has been made for yet. */
  unresolved: Conflict[];
  /** What the branch brought in without any conflict. */
  stats: { added: number; removed: number; changed: number };
}

export function mergeScenes(
  scenes: {
    base: readonly SceneElement[];
    mine: readonly SceneElement[];
    theirs: readonly SceneElement[];
  },
  choices: Readonly<Record<string, Choice>> = {},
): MergeResult {
  const base = liveById(scenes.base);
  const mine = liveById(scenes.mine);
  const theirs = liveById(scenes.theirs);

  const conflicts: Conflict[] = [];
  const stats = { added: 0, removed: 0, changed: 0 };

  const same = (a: SceneElement | undefined, b: SceneElement | undefined) =>
    a === undefined || b === undefined ? a === b : sameElement(a, b);

  /** What the board should hold for this id (undefined: nothing). */
  function decide(id: string): SceneElement | undefined {
    const b = base.get(id);
    const m = mine.get(id);
    const t = theirs.get(id);

    if (same(m, t)) return m;
    if (same(b, m)) {
      // only the branch has something to say
      if (t === undefined) stats.removed++;
      else if (b === undefined) stats.added++;
      else stats.changed++;
      return t;
    }
    if (same(b, t)) return m; // only the parent changed it

    const kind: ConflictKind =
      b === undefined
        ? "added-both"
        : m === undefined || t === undefined
          ? "deleted-vs-changed"
          : "changed-both";
    conflicts.push({ id, kind, base: b ?? null, mine: m ?? null, theirs: t ?? null });
    return choices[id] === "theirs" ? t : m;
  }

  const merged: SceneElement[] = [];
  for (const id of mine.keys()) {
    const element = decide(id);
    if (element) merged.push(element);
  }
  for (const id of theirs.keys()) {
    if (mine.has(id)) continue;
    const element = decide(id);
    if (element) merged.push(element);
  }

  return {
    merged,
    conflicts,
    unresolved: conflicts.filter((conflict) => choices[conflict.id] === undefined),
    stats,
  };
}
