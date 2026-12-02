import { create } from "zustand";
import type { Box } from "@/lib/geometry/box";
import type { PastelName } from "@/lib/style/palette";
import { DEFAULT_STYLE, type ElementStyle, type StyleChange } from "@/lib/style/properties";
import type { Tool } from "@/lib/tools/tools";
import { canEditNow } from "./accessStore";

export type { Tool };

/** The dialogs the board can show ("fork" to "snapshots" belong to branches, see components/board/branches; "interview-start" to the practice interview). */
export type Dialog =
  | "export"
  | "clear"
  | "fork"
  | "rename-branch"
  | "delete-branch"
  | "compare"
  | "merge"
  | "snapshots"
  | "interview-start"
  | "shortcuts";

/** The text that is open in the text editor right now. */
export interface TextEditing {
  /** The element being edited, or null for a brand-new text that has no element until it is finished. */
  elementId: string | null;
  /** Top-left corner of the text, in scene coordinates. */
  x: number;
  y: number;
  /** What is in the editor when it opens. */
  initialText: string;
  /**
   * Set when the editor is for a sticky note (which then has the note's paper, and x and y are the note's top-left corner):
   * the paper colour and the tilt. A new note has them chosen before it exists; an existing note shows its own.
   */
  note?: { background: string; angle: number };
}

interface UiState {
  activeTool: Tool;
  textEditing: TextEditing | null;
  /** The ids of the selected elements. A group is always selected as a whole. */
  selectedIds: readonly string[];
  /** The box being dragged on empty canvas to select several elements, in scene coordinates. */
  selectionBox: Box | null;
  /** The style that was used last: new elements start with it (only the settings their kind uses). */
  lastStyle: ElementStyle;
  /**
   * New shapes get a random pastel fill. It stays on until somebody chooses a background colour in the style panel
   * (then new shapes take that colour), and the Random swatch turns it back on.
   */
  randomFill: boolean;
  /** The pastel the last random fill used, so the next one is always a different colour. */
  lastPastel: PastelName | null;
  /** The dialog that is open (it covers the board until it is closed), or none. */
  dialog: Dialog | null;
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
  /** Remembers settings that were just chosen, so the next shape looks the same. */
  setLastStyle: (change: StyleChange) => void;
  setRandomFill: (on: boolean) => void;
  rememberPastel: (pastel: PastelName | null) => void;
  /** Opens a dialog. Only one is open at a time, so this replaces the one that was. */
  openDialog: (dialog: Dialog) => void;
  closeDialog: () => void;
}

export const initialUiState: UiState = {
  activeTool: "select",
  textEditing: null,
  selectedIds: [],
  selectionBox: null,
  lastStyle: DEFAULT_STYLE,
  randomFill: true,
  lastPastel: null,
  dialog: null,
};

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * UI-only state (which tool is active, which text is being edited, panels, ...). The drawing itself
 * lives in the scene, not here (see docs/architecture.md).
 */
export const useUiStore = create<UiState & UiActions>((set, get) => ({
  ...initialUiState,
  setActiveTool: (tool) => {
    // a viewer can look around and select, but not draw
    if (tool !== "select" && tool !== "hand" && !canEditNow()) return;
    // picking a tool to draw (or the hand) leaves the selection behind; Selection itself keeps it
    set(tool === "select" ? { activeTool: tool } : { activeTool: tool, selectedIds: [] });
  },
  resetTool: () => set({ activeTool: "select" }),
  startTextEditing: (editing) => {
    if (canEditNow()) set({ textEditing: editing });
  },
  stopTextEditing: () => set({ textEditing: null }),
  setSelection: (ids) => {
    if (!sameIds(get().selectedIds, ids)) set({ selectedIds: [...ids] });
  },
  clearSelection: () => {
    if (get().selectedIds.length > 0) set({ selectedIds: [] });
  },
  setSelectionBox: (box) => set({ selectionBox: box }),
  openDialog: (dialog) => set({ dialog }),
  closeDialog: () => set({ dialog: null }),
  setRandomFill: (on) => set({ randomFill: on }),
  rememberPastel: (pastel) => set({ lastPastel: pastel }),
  setLastStyle: (change) => {
    const current = get().lastStyle;
    const entries = Object.entries(change).filter(
      ([key, value]) => value !== undefined && current[key as keyof ElementStyle] !== value,
    );
    if (entries.length > 0) set({ lastStyle: { ...current, ...Object.fromEntries(entries) } });
  },
}));
