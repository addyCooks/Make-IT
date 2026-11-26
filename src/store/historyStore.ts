import { create } from "zustand";
import {
  canRedo,
  canUndo,
  emptyHistory,
  recordChange,
  redoStep,
  undoStep,
  type HistoryState,
  type Snapshot,
} from "@/lib/history/history";
import { restoreElements } from "@/lib/history/restore";
import { useSceneStore } from "./sceneStore";
import { useUiStore } from "./uiStore";

interface HistoryStoreState {
  history: HistoryState;
  /** A gesture or change that has begun and not finished: what the scene looked like before it. */
  pending: { before: Snapshot; mergeKey: string | null } | null;
}

interface HistoryActions {
  /**
   * Starts one undo step. Everything that changes the scene until `commit` is undone together, which
   * is how a whole drag is one step. Starting while another step is open finishes that one first.
   * With a `mergeKey`, quick steps with the same key become one (holding an arrow key).
   */
  begin: (mergeKey?: string) => void;
  /** Ends the step. If the elements did not change (a plain click), nothing is recorded. */
  commit: () => void;
  /** Runs one change as one undo step. The step is recorded even if the change throws. */
  batch: <T>(change: () => T, mergeKey?: string) => T;
  /** Goes back one step. False when there is nothing to undo. */
  undo: () => boolean;
  /** Goes forward again after an undo. False when there is nothing to redo. */
  redo: () => boolean;
  clear: () => void;
}

export const initialHistoryState: HistoryStoreState = { history: emptyHistory, pending: null };

export const selectCanUndo = (state: HistoryStoreState) => canUndo(state.history);
export const selectCanRedo = (state: HistoryStoreState) => canRedo(state.history);

/** The scene and the selection as they are right now. */
function snapshot(): Snapshot {
  return {
    elements: useSceneStore.getState().elements,
    selectedIds: useUiStore.getState().selectedIds,
  };
}

/** Puts the scene and the selection back to a snapshot. */
function apply(target: Snapshot): void {
  const scene = useSceneStore.getState();
  const elements = restoreElements(scene.elements, target.elements);
  scene.replaceElements(elements);
  const visible = new Set(elements.filter((element) => !element.isDeleted).map((el) => el.id));
  useUiStore.getState().setSelection(target.selectedIds.filter((id) => visible.has(id)));
}

/**
 * Undo and redo for the whole board. It remembers the scene (and what was selected) from before each
 * step; elements never change in place, so that costs almost nothing. (Phase 7 replaces this with
 * Yjs's own undo manager, so that everyone only undoes their own changes.)
 */
export const useHistoryStore = create<HistoryStoreState & HistoryActions>((set, get) => ({
  ...initialHistoryState,

  begin: (mergeKey) => {
    get().commit(); // an earlier step that was never finished is finished now
    set({ pending: { before: snapshot(), mergeKey: mergeKey ?? null } });
  },

  commit: () => {
    const { pending, history } = get();
    if (!pending) return;
    set({ pending: null });
    if (useSceneStore.getState().elements === pending.before.elements) return;
    set({
      history: recordChange(history, pending.before, {
        now: Date.now(),
        mergeKey: pending.mergeKey,
      }),
    });
  },

  batch: (change, mergeKey) => {
    get().begin(mergeKey);
    try {
      return change();
    } finally {
      get().commit();
    }
  },

  undo: () => {
    get().commit();
    const step = undoStep(get().history, snapshot());
    if (!step) return false;
    set({ history: step.history });
    apply(step.target);
    return true;
  },

  redo: () => {
    get().commit();
    const step = redoStep(get().history, snapshot());
    if (!step) return false;
    set({ history: step.history });
    apply(step.target);
    return true;
  },

  clear: () => set(initialHistoryState),
}));
