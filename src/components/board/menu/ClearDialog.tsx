"use client";

import { clearBoard } from "@/store/boardActions";
import { useUiStore } from "@/store/uiStore";
import { Modal } from "./Modal";

const secondary =
  "rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:hover:bg-zinc-800";

/** "Clear the whole board?" with a Cancel and a confirm button. Clearing can still be undone. */
export function ClearDialog() {
  const close = useUiStore((state) => state.closeDialog);

  return (
    <Modal title="Clear the board?" testId="clear-dialog" onClose={close}>
      <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-300">
        This removes everything from the board. You can still bring it back with Undo (Ctrl+Z).
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" data-testid="clear-cancel" className={secondary} onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          data-testid="clear-confirm"
          className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-red-400"
          onClick={() => {
            clearBoard();
            close();
          }}
        >
          Clear the board
        </button>
      </div>
    </Modal>
  );
}
