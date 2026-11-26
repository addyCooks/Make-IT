import { create } from "zustand";
import type { Box } from "@/lib/geometry/box";
import type { Tool } from "@/lib/tools/tools";

export type { Tool };

/** The text that is open in the text editor right now. */
export interface TextEditing {
  /** The element being edited, or null for a brand-new text that has no element until it is finished. */
  elementId: string | null;
  /** Top-left corner of the text, in scene coordinates. */
  x: number;
  y: number;
  /** What is in the editor when it opens. */
  initialText: string;
}

interface UiState {
  activeTool: Tool;
  textEditing: TextEditing | null;
  /** The ids of the selected elements. A group is always selected as a whole. */
  selectedIds: readonly string[];
  /** The box being dragged on empty canvas to select several elements, in scene coordinates. */
  selectionBox: Box | null;
}

interface UiActions {
  /** Picks a tool. Any tool except Selection also clears the selection. */
  setActiveTool: (tool: Tool) => void;
  resetTool: () => void;
  startTextEditing: (editing: TextEditing) => void;
  stopTextEditing: () => void;
  /** Replaces the selection. Setting what is already selected changes nothing. */
  setSelection: (ids: readonly string[]) => void;
  clearSelection: () => void;
  setSelectionBox: (box: Box | null) => void;
}

export const initialUiState: UiState = {
  activeTool: "select",
  textEditing: null,
  selectedIds: [],
  selectionBox: null,
};

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * UI-only state (which tool is active, which text is being edited, panels, ...). The drawing itself
 * lives in the scene, not here (see docs/architecture.md).
 */
export const useUiStore = create<UiState & UiActions>((set, get) => ({
  ...initialUiState,
  setActiveTool: (tool) =>
    // picking a tool to draw (or the hand) leaves the selection behind; Selection itself keeps it
    set(tool === "select" ? { activeTool: tool } : { activeTool: tool, selectedIds: [] }),
  resetTool: () => set({ activeTool: "select" }),
  startTextEditing: (editing) => set({ textEditing: editing }),
  stopTextEditing: () => set({ textEditing: null }),
  setSelection: (ids) => {
    if (!sameIds(get().selectedIds, ids)) set({ selectedIds: [...ids] });
  },
  clearSelection: () => {
    if (get().selectedIds.length > 0) set({ selectedIds: [] });
  },
  setSelectionBox: (box) => set({ selectionBox: box }),
}));
