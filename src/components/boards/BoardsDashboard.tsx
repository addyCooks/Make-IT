"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { friendlyMessage, type BoardSummary, type BoardsApi } from "@/lib/boards/api";
import { useAuthStore, type AuthUser } from "@/store/authStore";
import { AuthGate } from "./AuthGate";
import { BoardCard } from "./BoardCard";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";

function Dashboard({ user, api }: { user: AuthUser; api: BoardsApi }) {
  const router = useRouter();
  const signOut = useAuthStore((state) => state.signOut);
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<{
    board: BoardSummary;
    busy: boolean;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .listBoards()
      .then((list) => {
        if (!cancelled) setBoards(list);
      })
      .catch((error) => {
        if (!cancelled) {
          setBoards([]);
          setProblem(friendlyMessage(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const create = async () => {
    setCreating(true);
    setProblem(null);
    try {
      const board = await api.createBoard();
      router.push(`/boards/${board.id}`);
    } catch (error) {
      setProblem(friendlyMessage(error));
      setCreating(false);
    }
  };

  const rename = useCallback(
    async (board: BoardSummary, name: string) => {
      await api.renameBoard(board.id, name).catch((error) => {
        throw new Error(friendlyMessage(error));
      });
      const clean = name.replace(/\s+/g, " ").trim();
      setBoards(
        (list) =>
          list?.map((item) => (item.id === board.id ? { ...item, name: clean } : item)) ?? null,
      );
    },
    [api],
  );

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleting({ ...deleting, busy: true, error: null });
    try {
      await api.deleteBoard(deleting.board.id);
      const gone = deleting.board.id;
      setBoards((list) => list?.filter((item) => item.id !== gone) ?? null);
      setDeleting(null);
    } catch (error) {
      setDeleting({ ...deleting, busy: false, error: friendlyMessage(error) });
    }
  };

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6">
        <h1 className="text-2xl font-semibold">My boards</h1>
        <div className="flex items-center gap-3 text-sm">
          <a
            href="/board"
            className="rounded-lg px-3 py-2 font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            My board on this computer
          </a>
          <a
            href="/interviews"
            data-testid="my-interviews-link"
            className="rounded-lg px-3 py-2 font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            My practice interviews
          </a>
          <span data-testid="signed-in-as" className="text-zinc-600 dark:text-zinc-300">
            {user.name}
          </span>
          <button
            type="button"
            data-testid="sign-out"
            onClick={() => void signOut()}
            className="rounded-lg border border-zinc-300 px-3 py-2 font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:hover:bg-zinc-800"
          >
            Sign out
          </button>
          <button
            type="button"
            data-testid="new-board"
            disabled={creating}
            onClick={() => void create()}
            className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-60"
          >
            {creating ? "Creating…" : "New board"}
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 pb-16">
        {problem && (
          <p
            role="alert"
            data-testid="dashboard-problem"
            className="mb-4 text-sm text-red-700 dark:text-red-300"
          >
            {problem}
          </p>
        )}
        {boards === null ? (
          <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
            Loading your boards…
          </p>
        ) : boards.length === 0 ? (
          <p
            data-testid="no-boards"
            className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-600 dark:border-zinc-600 dark:text-zinc-300"
          >
            You have no boards yet. Make one with “New board”, or open a link somebody sent you.
          </p>
        ) : (
          <ul data-testid="board-list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((board) => (
              <BoardCard
                key={board.id}
                board={board}
                onRename={(name) => rename(board, name)}
                onDelete={() => setDeleting({ board, busy: false, error: null })}
              />
            ))}
          </ul>
        )}
      </section>

      {deleting && (
        <ConfirmDeleteDialog
          boardName={deleting.board.name}
          busy={deleting.busy}
          error={deleting.error}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </main>
  );
}

/** The page that lists the boards of the signed-in person: make, rename, delete, open. */
export function BoardsDashboard() {
  return (
    <AuthGate next="/boards" title="Sign in to see your boards">
      {({ user, api }) => <Dashboard user={user} api={api} />}
    </AuthGate>
  );
}
