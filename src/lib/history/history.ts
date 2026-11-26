import type { SceneElement } from "@/lib/elements/types";

/** Everything that undo brings back: the elements and which of them were selected. */
export interface Snapshot {
  elements: readonly SceneElement[];
  selectedIds: readonly string[];
}

/**
 * One undo step: the state from before a change. Elements never change in place, so a snapshot
 * only holds a list of references to them and costs very little memory.
 */
export interface HistoryEntry extends Snapshot {
  /** Quick changes with the same key become one step (for example holding down an arrow key). */
  mergeKey: string | null;
  /** When the latest change of this step was made, in milliseconds. */
  at: number;
}

export interface HistoryState {
  /** Steps that can be undone, oldest first. */
  past: readonly HistoryEntry[];
  /** States that can be redone, the next one last. */
  future: readonly Snapshot[];
}

export const emptyHistory: HistoryState = { past: [], future: [] };

/** How many steps are kept. */
export const HISTORY_LIMIT = 100;
/** Changes with the same key closer together than this (in milliseconds) are one step. */
export const MERGE_WINDOW_MS = 700;

export const canUndo = (history: HistoryState) => history.past.length > 0;
export const canRedo = (history: HistoryState) => history.future.length > 0;

/**
 * Remembers that something changed. `before` is the state from before the change. A change throws
 * away everything that could be redone. If it has the same `mergeKey` as the step before it and
 * comes soon after it, the two become one step (and that step goes back to the earlier `before`).
 */
export function recordChange(
  history: HistoryState,
  before: Snapshot,
  options: { now: number; mergeKey?: string | null; limit?: number },
): HistoryState {
  const mergeKey = options.mergeKey ?? null;
  const limit = options.limit ?? HISTORY_LIMIT;
  const last = history.past.at(-1);

  if (
    last &&
    mergeKey !== null &&
    last.mergeKey === mergeKey &&
    options.now - last.at <= MERGE_WINDOW_MS
  ) {
    return { past: [...history.past.slice(0, -1), { ...last, at: options.now }], future: [] };
  }

  const past = [...history.past, { ...before, mergeKey, at: options.now }];
  return { past: past.slice(-limit), future: [] };
}

/** Takes one step back. `current` is the state right now, kept so the step can be redone. */
export function undoStep(
  history: HistoryState,
  current: Snapshot,
): { history: HistoryState; target: Snapshot } | null {
  const entry = history.past.at(-1);
  if (!entry) return null;
  return {
    history: { past: history.past.slice(0, -1), future: [...history.future, current] },
    target: { elements: entry.elements, selectedIds: entry.selectedIds },
  };
}

/** Takes one step forward again after an undo. */
export function redoStep(
  history: HistoryState,
  current: Snapshot,
): { history: HistoryState; target: Snapshot } | null {
  const target = history.future.at(-1);
  if (!target) return null;
  const entry: HistoryEntry = { ...current, mergeKey: null, at: 0 };
  return {
    history: { past: [...history.past, entry], future: history.future.slice(0, -1) },
    target,
  };
}
