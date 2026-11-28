import { create } from "zustand";
import type { AnyElementChanges } from "@/lib/elements/create";
import { createSceneBinding } from "@/lib/collab/binding";
import { updateBoundArrows } from "@/lib/elements/binding";
import type { SceneElement } from "@/lib/elements/types";
import { isDegenerate } from "@/lib/elements/validity";
import { applyPatches, type ElementPatch } from "@/lib/scene/patch";
import { reorder, type ZMove } from "@/lib/scene/zOrder";
import { canEditNow } from "./accessStore";

interface SceneState {
  /** Every element of the board, back to front. Deleted ones stay here, hidden (see isDeleted). */
  elements: readonly SceneElement[];
  /** The element being drawn right now. It joins `elements` when the pointer is released. */
  draft: SceneElement | null;
}

interface SceneActions {
  addElement: (element: SceneElement) => void;
  /** Adds several elements on top of the others, in the order given. */
  addElements: (elements: readonly SceneElement[]) => void;
  /** Changes one element and bumps its version. Unknown ids and no-op changes leave the scene alone. */
  updateElement: (id: string, changes: AnyElementChanges) => void;
  /**
   * Applies a list of changes at once (one update for the whole list). Arrows that are attached to a
   * changed shape follow it, and let go of a shape that was deleted.
   */
  updateElements: (patches: readonly ElementPatch[]) => void;
  /** Hides an element instead of removing it, so undo, merging and collaboration still work. */
  deleteElement: (id: string) => void;
  /** Hides several elements at once (see deleteElement). */
  deleteElements: (ids: readonly string[]) => void;
  /** Swaps the whole list of elements (used by undo and redo). */
  replaceElements: (elements: readonly SceneElement[]) => void;
  /** Moves the elements in the stacking order: to the front or back, or one step. */
  reorderElements: (ids: readonly string[], move: ZMove) => void;
  setDraft: (draft: SceneElement | null) => void;
  /** Adds the draft to the scene, unless it is too small to keep. Returns what was added, or null. */
  commitDraft: () => SceneElement | null;
  cancelDraft: () => void;
}

export const initialSceneState: SceneState = { elements: [], draft: null };

/**
 * The drawing, as plain data, for everything that draws or edits it. The shared Yjs document (see
 * `sceneBinding` below) is the source of truth: every change made here is written into it, and
 * changes that arrive in it from elsewhere (other people, undo) are read back into `elements`.
 * Element objects never change in place, which keeps this cheap.
 */
export const useSceneStore = create<SceneState & SceneActions>((set, get) => {
  /** Shows `next` and writes it into the shared document. */
  const commit = (next: readonly SceneElement[]) => {
    if (next === get().elements || !canEditNow()) return; // a viewer's changes go nowhere
    sceneBinding.write(next);
    set({ elements: next });
  };

  return {
    ...initialSceneState,

    addElement: (element) => commit([...get().elements, element]),

    updateElement: (id, changes) => get().updateElements([{ id, changes }]),

    addElements: (elements) => {
      if (elements.length > 0) commit([...get().elements, ...elements]);
    },

    updateElements: (patches) => {
      const current = get().elements;
      const patched = applyPatches(current, patches);
      if (patched === current) return;
      // arrows attached to a shape that changed follow it
      const changed = new Set(patches.map((patch) => patch.id));
      commit(applyPatches(patched, updateBoundArrows(patched, changed)));
    },

    deleteElement: (id) => get().updateElement(id, { isDeleted: true }),

    deleteElements: (ids) =>
      get().updateElements(ids.map((id) => ({ id, changes: { isDeleted: true } }))),

    replaceElements: (elements) => commit(elements),

    reorderElements: (ids, move) => commit(reorder(get().elements, ids, move)),

    setDraft: (draft) => set({ draft: canEditNow() ? draft : null }),

    commitDraft: () => {
      const { draft, elements } = get();
      if (!draft) return null;
      if (!canEditNow()) {
        set({ draft: null });
        return null;
      }
      if (isDegenerate(draft)) {
        set({ draft: null });
        return null;
      }
      const next = [...elements, draft];
      sceneBinding.write(next);
      set({ elements: next, draft: null });
      return draft;
    },

    cancelDraft: () => set({ draft: null }),
  };
});

/**
 * Connects the store to the shared Yjs document. It starts with a private document of its own (a
 * board on its own); joining a room attaches the room's document instead (see lib/collab/session).
 */
export const sceneBinding = createSceneBinding({
  getElements: () => useSceneStore.getState().elements,
  setElements: (elements) => useSceneStore.setState({ elements }),
});

/** Everything that should be drawn, back to front: the scene, then the element being drawn. */
export function selectDrawOrder(state: SceneState): readonly SceneElement[] {
  return state.draft ? [...state.elements, state.draft] : state.elements;
}
