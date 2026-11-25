import { create } from "zustand";

/** Drawing tools in the toolbar. The tool list will grow in later phases. */
export type Tool =
  "select" | "hand" | "rectangle" | "diamond" | "ellipse" | "line" | "arrow" | "pen" | "text";

interface UiState {
  activeTool: Tool;
}

interface UiActions {
  setActiveTool: (tool: Tool) => void;
  resetTool: () => void;
}

export const initialUiState: UiState = { activeTool: "select" };

/**
 * UI-only state (which tool is active, panels, ...). The drawing itself lives in
 * the scene, not here (see docs/architecture.md).
 */
export const useUiStore = create<UiState & UiActions>((set) => ({
  ...initialUiState,
  setActiveTool: (tool) => set({ activeTool: tool }),
  resetTool: () => set({ activeTool: "select" }),
}));
