import { create } from "zustand";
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
}

interface UiActions {
  setActiveTool: (tool: Tool) => void;
  resetTool: () => void;
  startTextEditing: (editing: TextEditing) => void;
  stopTextEditing: () => void;
}

export const initialUiState: UiState = { activeTool: "select", textEditing: null };

/**
 * UI-only state (which tool is active, which text is being edited, panels, ...). The drawing itself
 * lives in the scene, not here (see docs/architecture.md).
 */
export const useUiStore = create<UiState & UiActions>((set) => ({
  ...initialUiState,
  setActiveTool: (tool) => set({ activeTool: tool }),
  resetTool: () => set({ activeTool: "select" }),
  startTextEditing: (editing) => set({ textEditing: editing }),
  stopTextEditing: () => set({ textEditing: null }),
}));
