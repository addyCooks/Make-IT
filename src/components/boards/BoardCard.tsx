"use client";

import Link from "next/link";
import { useState } from "react";
import { delayed, liftOnHover } from "@/components/landing/motion";
import type { BoardSummary } from "@/lib/boards/api";
import { roleTint, staggerDelay } from "@/lib/boards/dashboardLook";
import { can, roleLabel } from "@/lib/boards/permissions";
import { formatLastEdited } from "@/lib/boards/time";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";

const quietButton =
  "rounded-full px-3 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500";

/**
 * One board on the dashboard, as a white rounded card like the landing page's: its picture, name (rename in place),
 * a pastel tag for the role, the last change and, for the owner, rename and delete. It lifts when the pointer is on it.
 */
export function BoardCard({
  board,
  index = 0,
  onRename,
  onDelete,
}: {
  board: BoardSummary;
  /** Where it is in the list: the cards arrive one after another. */
  index?: number;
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
      style={delayed(staggerDelay(index))}
      className={`motion-rise ${liftOnHover} flex flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white p-3 shadow-md dark:border-zinc-800 dark:bg-zinc-900`}
    >
      <Link
        href={`/boards/${board.id}`}
        data-testid="board-open"
        aria-label={`Open ${board.name}`}
        className="block aspect-[16/10] overflow-hidden rounded-2xl bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:bg-zinc-800"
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
      <div className="flex flex-col gap-2 px-2 pt-3 pb-1">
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
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-base font-semibold text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-50"
          />
        ) : (
          <h2
            className="truncate text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
            title={board.name}
          >
            {board.name}
          </h2>
        )}
        <p className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
          <span
            data-testid="board-role"
            className="rounded-full px-3 py-1 font-semibold"
            style={{ backgroundColor: PASTEL_COLORS[roleTint(board.role)], color: NOTE_INK }}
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
          <div className="mt-1 flex gap-1 border-t border-zinc-100 pt-2 dark:border-zinc-800">
            <button
              type="button"
              data-testid="board-rename"
              onClick={() => {
                setDraft(board.name);
                setEditing(true);
              }}
              className={`${quietButton} text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800`}
            >
              Rename
            </button>
            <button
              type="button"
              data-testid="board-delete"
              onClick={onDelete}
              className={`${quietButton} text-red-700 hover:bg-red-50 focus-visible:outline-red-500 dark:text-red-300 dark:hover:bg-red-950`}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
