"use client";

import { useEffect, useRef } from "react";

/** Asks before a board is deleted for good: the board, its saved drawing and who it is shared with go. */
export function ConfirmDeleteDialog({
  boardName,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  boardName: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus(); // the safe choice is the one that is ready
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        data-testid="confirm-delete"
        className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
      >
        <h2 id="delete-title" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Delete “{boardName}”?
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
          The drawing is deleted for good and everybody it is shared with loses it. This can not be
          undone.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            data-testid="confirm-delete-cancel"
            onClick={onCancel}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-delete-yes"
            disabled={busy}
            onClick={onConfirm}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-red-500 disabled:opacity-60"
          >
            {busy ? "Deleting…" : "Delete board"}
          </button>
        </div>
      </div>
    </div>
  );
}
