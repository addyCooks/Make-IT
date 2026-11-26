import * as Y from "yjs";
import { LOCAL_ORIGIN, type SceneDoc } from "./sceneDoc";

/** How many steps are kept. */
export const HISTORY_LIMIT = 100;
/** Changes with the same key closer together than this (in milliseconds) are one step. */
export const MERGE_WINDOW_MS = 700;

/** What the history needs to know about the selection (it lives outside the shared document). */
export interface DocHistoryIO {
  getSelection: () => readonly string[];
  setSelection: (ids: string[]) => void;
  /** Is this element there and not deleted? Undo only selects what can be seen. */
  isVisible: (id: string) => boolean;
  /** Called when something that can be undone or redone appears or goes. */
  onChange?: () => void;
}

export interface DocHistory {
  /**
   * Starts one undo step. Everything this browser changes until `commit` is undone together, which is
   * how a whole drag is one step. Starting while another step is open finishes that one first. With a
   * `mergeKey`, quick steps with the same key become one (holding an arrow key).
   */
  begin: (mergeKey?: string) => void;
  /** Ends the step. If nothing changed (a plain click), nothing is recorded. */
  commit: () => void;
  /** Runs one change as one undo step. The step is recorded even if the change throws. */
  batch: <T>(change: () => T, mergeKey?: string) => T;
  /** Goes back one step. False when there is nothing to undo. */
  undo: () => boolean;
  /** Goes forward again after an undo. False when there is nothing to redo. */
  redo: () => boolean;
  /** Forgets every step. */
  clear: () => void;
  /** True between `begin` and `commit`. */
  readonly stepOpen: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Stops listening to the document. */
  destroy: () => void;
}

/**
 * Undo and redo on top of Yjs's undo manager. It only takes back what this browser changed itself
 * (changes made with LOCAL_ORIGIN), so when several people work on one board everybody undoes only
 * their own steps, and what the others did in between stays. Each step also remembers the selection
 * to bring back with it.
 */
export function createDocHistory(scene: SceneDoc, io: DocHistoryIO): DocHistory {
  const manager = new Y.UndoManager([scene.elements, scene.order], {
    trackedOrigins: new Set([LOCAL_ORIGIN]),
    // steps are ended by `stopCapturing` (at begin and commit), never by a pause
    captureTimeout: Number.MAX_SAFE_INTEGER,
  });

  /** What was selected when the latest change of this browser began. */
  let selectionBeforeChange: readonly string[] = io.getSelection();
  /** While undo or redo runs: the selection from just before it, which the opposite step restores. */
  let selectionAtCall: readonly string[] | null = null;
  let open = false;
  let openKey: string | null = null;
  let lastKey: string | null = null;
  let lastEnd = 0;

  const onBeforeTransaction = (transaction: Y.Transaction) => {
    if (transaction.origin === LOCAL_ORIGIN) selectionBeforeChange = io.getSelection();
  };
  scene.doc.on("beforeTransaction", onBeforeTransaction);

  manager.on(
    "stack-item-added",
    ({ stackItem, type }: { stackItem: Y.UndoManager["undoStack"][number]; type: string }) => {
      // the selection to bring back when this step is applied
      stackItem.meta.set(
        "selection",
        selectionAtCall ?? (type === "undo" ? selectionBeforeChange : io.getSelection()),
      );
      if (type === "undo" && manager.undoStack.length > HISTORY_LIMIT) {
        manager.undoStack.splice(0, manager.undoStack.length - HISTORY_LIMIT);
      }
      io.onChange?.();
    },
  );
  manager.on("stack-item-popped", () => io.onChange?.());
  manager.on("stack-cleared", () => io.onChange?.());

  const history: DocHistory = {
    begin(mergeKey) {
      history.commit(); // an earlier step that was never finished is finished now
      const key = mergeKey ?? null;
      const joinsLastStep =
        key !== null &&
        key === lastKey &&
        Date.now() - lastEnd <= MERGE_WINDOW_MS &&
        manager.undoStack.length > 0;
      if (!joinsLastStep) manager.stopCapturing();
      open = true;
      openKey = key;
    },

    commit() {
      if (!open) return;
      open = false;
      lastKey = openKey;
      lastEnd = Date.now();
      // a step with a key stays open for the next step with the same key to join
      if (openKey === null) manager.stopCapturing();
    },

    batch(change, mergeKey) {
      history.begin(mergeKey);
      try {
        return change();
      } finally {
        history.commit();
      }
    },

    undo() {
      history.commit();
      return apply(() => manager.undo());
    },

    redo() {
      history.commit();
      return apply(() => manager.redo());
    },

    clear() {
      open = false;
      lastKey = null;
      manager.clear();
    },

    get stepOpen() {
      return open;
    },
    get canUndo() {
      return manager.undoStack.length > 0;
    },
    get canRedo() {
      return manager.redoStack.length > 0;
    },

    destroy() {
      scene.doc.off("beforeTransaction", onBeforeTransaction);
      manager.destroy();
    },
  };

  function apply(run: () => Y.UndoManager["undoStack"][number] | null): boolean {
    selectionAtCall = io.getSelection();
    let step: ReturnType<typeof run>;
    try {
      step = run();
    } finally {
      selectionAtCall = null;
    }
    if (!step) return false;
    const wanted = step.meta.get("selection") as readonly string[] | undefined;
    if (wanted) io.setSelection(wanted.filter((id) => io.isVisible(id)));
    return true;
  }

  return history;
}
