import { create } from "zustand";
import type { CodeMode } from "@/lib/codegen/generate";

export type { CodeMode };
export type ErTab = "sql" | "prisma";

interface CodeState {
  /** Is the code panel open (on the right of the board)? */
  open: boolean;
  /** Which way the drawing is read: as an ER diagram or as a component tree. */
  mode: CodeMode;
  /** In ER mode: the SQL or the Prisma schema. */
  tab: ErTab;
  /** In component mode: the path of the file being shown, or null for the first one. */
  file: string | null;
}

interface CodeActions {
  toggle: () => void;
  setOpen: (open: boolean) => void;
  /** Changes how the drawing is read. A file chosen in the other mode does not exist in this one. */
  setMode: (mode: CodeMode) => void;
  setTab: (tab: ErTab) => void;
  selectFile: (path: string | null) => void;
}

export const initialCodeState: CodeState = { open: false, mode: "er", tab: "sql", file: null };

/** UI-only state of the "diagram to code" panel. The code itself is worked out from the scene when it is shown. */
export const useCodeStore = create<CodeState & CodeActions>((set, get) => ({
  ...initialCodeState,
  toggle: () => set({ open: !get().open }),
  setOpen: (open) => set({ open }),
  setMode: (mode) => {
    if (mode !== get().mode) set({ mode, file: null });
  },
  setTab: (tab) => set({ tab }),
  selectFile: (file) => set({ file }),
}));
