import { create } from "zustand";
import type { AnyElementChanges } from "@/lib/elements/create";
import { updateBoundArrows } from "@/lib/elements/binding";
import type { SceneElement } from "@/lib/elements/types";
import { isDegenerate } from "@/lib/elements/validity";
import { applyPatches, type ElementPatch } from "@/lib/scene/patch";
import { reorder, type ZMove } from "@/lib/scene/zOrder";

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
 * The drawing itself, as plain data. (Phase 7 moves the source of truth into a Yjs document; the
 * rest of the app only talks to this store, so that change stays in one place.)
 */
export const useSceneStore = create<SceneState & SceneActions>((set, get) => ({
  ...initialSceneState,

  addElement: (element) => set((state) => ({ elements: [...state.elements, element] })),

  updateElement: (id, changes) => get().updateElements([{ id, changes }]),

  addElements: (elements) => {
    if (elements.length > 0) set((state) => ({ elements: [...state.elements, ...elements] }));
  },

  updateElements: (patches) =>
    set((state) => {
      const patched = applyPatches(state.elements, patches);
      if (patched === state.elements) return state;
      // arrows attached to a shape that changed follow it
      const changed = new Set(patches.map((patch) => patch.id));
      const elements = applyPatches(patched, updateBoundArrows(patched, changed));
      return { elements };
    }),

  deleteElement: (id) => get().updateElement(id, { isDeleted: true }),

  deleteElements: (ids) =>
    get().updateElements(ids.map((id) => ({ id, changes: { isDeleted: true } }))),

  replaceElements: (elements) => set({ elements }),

  reorderElements: (ids, move) =>
    set((state) => {
      const elements = reorder(state.elements, ids, move);
      return elements === state.elements ? state : { elements };
    }),

  setDraft: (draft) => set({ draft }),

  commitDraft: () => {
    const { draft } = get();
    if (!draft) return null;
    if (isDegenerate(draft)) {
      set({ draft: null });
      return null;
    }
    set((state) => ({ elements: [...state.elements, draft], draft: null }));
    return draft;
  },

  cancelDraft: () => set({ draft: null }),
}));

/** Everything that should be drawn, back to front: the scene, then the element being drawn. */
export function selectDrawOrder(state: SceneState): readonly SceneElement[] {
  return state.draft ? [...state.elements, state.draft] : state.elements;
}
