"use client";

import { useUiStore } from "@/store/uiStore";

/** A small "?" next to the zoom controls that opens the keyboard shortcuts (for people who have not found the key). */
export function HelpButton() {
  const openDialog = useUiStore((state) => state.openDialog);
  return (
    <button
      type="button"
      data-testid="help-button"
      aria-label="Keyboard shortcuts"
      title="Keyboard shortcuts (?)"
      onClick={() => openDialog("shortcuts")}
      className="flex size-10 items-center justify-center rounded-lg border border-zinc-300 bg-white/90 text-sm font-semibold text-zinc-700 shadow-sm backdrop-blur hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
    >
      ?
    </button>
  );
}
