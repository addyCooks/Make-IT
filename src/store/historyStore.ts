import { create } from "zustand";
import { createDocHistory, type DocHistory } from "@/lib/collab/docHistory";
import { LOCAL_ORIGIN, UNTRACKED_ORIGIN, type SceneDoc } from "@/lib/collab/sceneDoc";
import type { SceneElement } from "@/lib/elements/types";
import { sceneBinding, useSceneStore } from "./sceneStore";
import { useUiStore } from "./uiStore";

interface HistoryStoreState {
  /** Is there a step of this browser's own to take back? (Kept here so the buttons can follow it.) */
  canUndo: boolean;
  canRedo: boolean;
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
  /** Goes back one of your own steps. False when there is nothing to undo. */
  undo: () => boolean;
  /** Goes forward again after an undo. False when there is nothing to redo. */
  redo: () => boolean;
  clear: () => void;
}

export const initialHistoryState: HistoryStoreState = { canUndo: false, canRedo: false };

export const selectCanUndo = (state: HistoryStoreState) => state.canUndo;
export const selectCanRedo = (state: HistoryStoreState) => state.canRedo;

/** The history of the document that is on the board now. It is replaced when the document is. */
let current: DocHistory;

let visibleFor: readonly SceneElement[] | null = null;
let visibleIds = new Set<string>();

const io = {
  getSelection: () => useUiStore.getState().selectedIds,
  setSelection: (ids: string[]) => useUiStore.getState().setSelection(ids),
  isVisible: (id: string) => {
    const { elements } = useSceneStore.getState();
    if (elements !== visibleFor) {
      visibleFor = elements;
      visibleIds = new Set(elements.filter((el) => !el.isDeleted).map((el) => el.id));
    }
    return visibleIds.has(id);
  },
  onChange: () => useHistoryStore.setState({ canUndo: current.canUndo, canRedo: current.canRedo }),
};

/**
 * Undo and redo for the whole board, on top of Yjs's undo manager (see lib/collab/docHistory):
 * you only ever undo your own steps, so what other people did in between stays. A step is opened
 * with `begin` and closed with `commit` (a whole drag, resize, rotation or drawn shape is one step;
 * a click that changes nothing records nothing), or run in one go with `batch` (delete, group,
 * paste, a typed text, a style change). Changes made outside a step (loading a saved board) are
 * shared but cannot be undone. The selection comes back with each step.
 */
export const useHistoryStore = create<HistoryStoreState & HistoryActions>(() => ({
  ...initialHistoryState,
  begin: (mergeKey) => current.begin(mergeKey),
  commit: () => current.commit(),
  batch: (change, mergeKey) => current.batch(change, mergeKey),
  undo: () => current.undo(),
  redo: () => current.redo(),
  clear: () => {
    current.clear();
    useHistoryStore.setState(initialHistoryState);
  },
}));

function connect(scene: SceneDoc): void {
  current?.destroy();
  current = createDocHistory(scene, io);
  useHistoryStore.setState(initialHistoryState);
}

connect(sceneBinding.scene);
// a history belongs to one document: a new board (a room, say) starts with an empty one
sceneBinding.onAttach(connect);
// only changes made inside a step are undoable
sceneBinding.setOriginProvider(() => (current.stepOpen ? LOCAL_ORIGIN : UNTRACKED_ORIGIN));
