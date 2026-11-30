"use client";

import { selectCanRedo, selectCanUndo, useHistoryStore } from "@/store/historyStore";

const buttonClass =
  "flex size-8 max-sm:size-10 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-100 " +
  "focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-35 " +
  "disabled:hover:bg-transparent dark:text-zinc-200 dark:hover:bg-zinc-800";

function Arrow({ flip }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M9 5 4 10l5 5" />
      <path d="M4 10h9a5 5 0 0 1 0 10h-3" />
    </svg>
  );
}

/** Bottom-left corner: the undo and redo buttons. They are dimmed when there is nothing to do. */
export function HistoryControls() {
  const canUndo = useHistoryStore(selectCanUndo);
  const canRedo = useHistoryStore(selectCanRedo);

  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-zinc-300 bg-white/90 p-1 shadow-sm backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/90">
      <button
        type="button"
        data-testid="undo-button"
        className={buttonClass}
        disabled={!canUndo}
        title="Undo — Ctrl/Cmd+Z"
        aria-label="Undo"
        onClick={() => useHistoryStore.getState().undo()}
      >
        <Arrow />
      </button>
      <button
        type="button"
        data-testid="redo-button"
        className={buttonClass}
        disabled={!canRedo}
        title="Redo — Ctrl/Cmd+Shift+Z"
        aria-label="Redo"
        onClick={() => useHistoryStore.getState().redo()}
      >
        <Arrow flip />
      </button>
    </div>
  );
}
