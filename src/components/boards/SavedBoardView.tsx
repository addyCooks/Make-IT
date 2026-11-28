"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Board } from "@/components/board/Board";
import { friendlyMessage, type BoardSummary, type BoardsApi } from "@/lib/boards/api";
import type { Role } from "@/lib/boards/permissions";
import { AuthGate } from "./AuthGate";

type Loaded =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "error"; message: string }
  | { state: "ready"; board: BoardSummary; role: Role };

const centered = "flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950";

function OpenBoard({ boardId, api }: { boardId: string; api: BoardsApi }) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [lostAccess, setLostAccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getBoard(boardId)
      .then((found) => {
        if (cancelled) return;
        setLoaded(
          found ? { state: "ready", board: found.board, role: found.role } : { state: "missing" },
        );
      })
      .catch((error) => {
        if (!cancelled) setLoaded({ state: "error", message: friendlyMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [api, boardId]);

  if (loaded.state === "loading") {
    return (
      <main className={centered}>
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
          Opening the board…
        </p>
      </main>
    );
  }
  if (loaded.state === "missing" || loaded.state === "error" || lostAccess) {
    const text =
      loaded.state === "error"
        ? loaded.message
        : lostAccess
          ? "You are not on this board any more."
          : "This board does not exist, or you are not on it. If somebody sent you a link, open that link.";
    return (
      <main className={centered}>
        <div
          role="alert"
          data-testid="board-unavailable"
          className="max-w-md text-sm text-zinc-700 dark:text-zinc-200"
        >
          <h1 className="mb-2 text-lg font-semibold">Can not open this board</h1>
          <p className="mb-3">{text}</p>
          <Link
            href="/boards"
            className="font-medium text-indigo-700 underline dark:text-indigo-300"
          >
            Go to my boards
          </Link>
        </div>
      </main>
    );
  }
  return (
    <Board
      saved={{
        board: loaded.board,
        role: loaded.role,
        api,
        onLostAccess: () => setLostAccess(true),
      }}
    />
  );
}

/** A saved board: sign in if needed, find out the role, then the board itself. */
export function SavedBoardView({ boardId }: { boardId: string }) {
  return (
    <AuthGate next={`/boards/${boardId}`} title="Sign in to open this board">
      {({ api }) => <OpenBoard boardId={boardId} api={api} />}
    </AuthGate>
  );
}
