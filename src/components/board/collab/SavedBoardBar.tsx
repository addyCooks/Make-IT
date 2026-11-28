"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { friendlyMessage } from "@/lib/boards/api";
import { can, roleLabel } from "@/lib/boards/permissions";
import { useAccessStore } from "@/store/accessStore";
import { useCollabStore } from "@/store/collabStore";
import type { SavedBoard } from "../useSavedBoardRoom";
import { ConnectionBadge } from "./ConnectionBadge";
import { People } from "./People";
import { SharePanel } from "./SharePanel";

const chip =
  "flex h-10 items-center gap-2 rounded-xl border border-zinc-300 bg-white/90 px-3 text-sm text-zinc-700 " +
  "shadow-sm backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200";
const buttonChip = `${chip} font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-zinc-800`;

/**
 * The bar of a saved board: the way back to the dashboard and the name (the owner can rename it) on the
 * left; who is here, the connection, your role, Share and Leave on the right.
 */
export function SavedBoardBar({ saved }: { saved: SavedBoard }) {
  const router = useRouter();
  const role = useAccessStore((state) => state.role) ?? saved.role;
  const inRoom = useCollabStore((state) => state.roomId !== null);
  const [name, setName] = useState(saved.board.name);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [sharing, setSharing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const rename = async (save: boolean) => {
    setEditing(false);
    const clean = draft.replace(/\s+/g, " ").trim();
    if (!save || clean === name) return;
    try {
      setProblem(null);
      await saved.api.renameBoard(saved.board.id, clean);
      setName(clean);
    } catch (error) {
      setProblem(friendlyMessage(error));
    }
  };

  const leave = async () => {
    try {
      await saved.api.leaveBoard(saved.board.id);
      router.push("/boards");
    } catch (error) {
      setProblem(friendlyMessage(error));
    }
  };

  return (
    <>
      <div className="absolute top-4 left-28 flex items-center gap-2">
        <Link href="/boards" data-testid="back-to-boards" className={buttonChip}>
          ← Boards
        </Link>
        {editing ? (
          <input
            autoFocus
            data-testid="saved-board-name-input"
            aria-label="Board name"
            value={draft}
            maxLength={100}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => void rename(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void rename(true);
              if (event.key === "Escape") void rename(false);
            }}
            className="h-10 w-56 rounded-xl border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-50"
          />
        ) : can(role, "rename") ? (
          <button
            type="button"
            data-testid="saved-board-name"
            title="Rename this board"
            onClick={() => {
              setDraft(name);
              setEditing(true);
            }}
            className={`${buttonChip} max-w-56 truncate`}
          >
            {name}
          </button>
        ) : (
          <span data-testid="saved-board-name" className={`${chip} max-w-56 truncate`}>
            {name}
          </span>
        )}
        {problem && (
          <span role="alert" className={`${chip} text-red-700 dark:text-red-300`}>
            {problem}
          </span>
        )}
      </div>

      <div className="absolute top-4 right-4 flex items-center gap-2">
        {inRoom && <People />}
        {inRoom && <ConnectionBadge />}
        <span data-testid="my-role" data-role={role} className={chip}>
          {role === "viewer" ? "View only" : roleLabel(role)}
        </span>
        <button
          type="button"
          data-testid="share-board"
          onClick={() => setSharing(true)}
          className={buttonChip}
        >
          Share
        </button>
        {can(role, "leave") && (
          <button
            type="button"
            data-testid="leave-board"
            onClick={() => void leave()}
            className={buttonChip}
          >
            Leave
          </button>
        )}
      </div>

      {sharing && (
        <SharePanel
          boardId={saved.board.id}
          role={role}
          api={saved.api}
          onClose={() => setSharing(false)}
        />
      )}
    </>
  );
}
