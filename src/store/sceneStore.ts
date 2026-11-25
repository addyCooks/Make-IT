import { create } from "zustand";
import {
  updateElement as updateElementData,
  type AnyElementChanges,
  type ElementChanges,
} from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { isDegenerate } from "@/lib/elements/validity";

interface SceneState {
  /** Every element of the board, back to front. Deleted ones stay here, hidden (see isDeleted). */
  elements: SceneElement[];
  /** The element being drawn right now. It joins `elements` when the pointer is released. */
  draft: SceneElement | null;
}

interface SceneActions {
  addElement: (element: SceneElement) => void;
  /** Changes one element and bumps its version. Unknown ids and no-op changes leave the scene alone. */
  updateElement: (id: string, changes: AnyElementChanges) => void;
  /** Hides an element instead of removing it, so undo, merging and collaboration still work. */
  deleteElement: (id: string) => void;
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

  updateElement: (id, changes) =>
    set((state) => {
      const index = state.elements.findIndex((element) => element.id === id);
      if (index === -1) return state;
      const current = state.elements[index];
      const next = updateElementData(current, changes as ElementChanges<SceneElement>);
      if (next === current) return state; // nothing changed: do not wake up anything that listens
      const elements = state.elements.slice();
      elements[index] = next;
      return { elements };
    }),

  deleteElement: (id) => get().updateElement(id, { isDeleted: true }),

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
