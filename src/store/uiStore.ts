import { create } from "zustand";
import type { Tool } from "@/lib/tools/tools";

export type { Tool };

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
