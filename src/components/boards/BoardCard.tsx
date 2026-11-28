"use client";

import Link from "next/link";
import { useState } from "react";
import type { BoardSummary } from "@/lib/boards/api";
import { can, roleLabel } from "@/lib/boards/permissions";
import { formatLastEdited } from "@/lib/boards/time";

/** One board on the dashboard: its picture, name (rename in place), role, last change and a delete button. */
export function BoardCard({
  board,
  onRename,
  onDelete,
}: {
  board: BoardSummary;
  onRename: (name: string) => Promise<void>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(board.name);
  const [problem, setProblem] = useState<string | null>(null);
  const isOwner = can(board.role, "rename");

  const finish = async (save: boolean) => {
    setEditing(false);
    if (!save || draft.trim() === board.name) return;
    try {
      setProblem(null);
      await onRename(draft);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not rename the board.");
    }
  };

  return (
    <li
      data-testid="board-card"
      data-board-id={board.id}
      data-board-name={board.name}
      className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
    >
      <Link
        href={`/boards/${board.id}`}
        data-testid="board-open"
        aria-label={`Open ${board.name}`}
        className="block aspect-[16/10] bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:bg-zinc-800"
      >
        {board.thumbnail ? (
          <div
            role="img"
            aria-label={`Picture of ${board.name}`}
            style={{ backgroundImage: `url(${board.thumbnail})` }}
            className="size-full bg-contain bg-center bg-no-repeat"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
            Nothing drawn yet
          </div>
        )}
      </Link>
      <div className="flex flex-col gap-1 p-3">
        {editing ? (
          <input
            autoFocus
            data-testid="board-name-input"
            aria-label="Board name"
            value={draft}
            maxLength={100}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => void finish(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void finish(true);
              if (event.key === "Escape") void finish(false);
            }}
            className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm font-medium text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-50"
          />
        ) : (
          <h2
            className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50"
            title={board.name}
          >
            {board.name}
          </h2>
        )}
        <p className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
          <span
            data-testid="board-role"
            className="rounded-full bg-zinc-100 px-2 py-0.5 font-medium dark:bg-zinc-800"
          >
            {roleLabel(board.role)}
          </span>
          <span data-testid="board-edited" title={board.updatedAt}>
            Edited {formatLastEdited(board.updatedAt)}
          </span>
        </p>
        {problem && (
          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
            {problem}
          </p>
        )}
        {isOwner && (
          <div className="mt-1 flex gap-2">
            <button
              type="button"
              data-testid="board-rename"
              onClick={() => {
                setDraft(board.name);
                setEditing(true);
              }}
              className="rounded-md px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Rename
            </button>
            <button
              type="button"
              data-testid="board-delete"
              onClick={onDelete}
              className="rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-500 dark:text-red-300 dark:hover:bg-red-950"
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
