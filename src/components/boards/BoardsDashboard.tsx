"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { delayed } from "@/components/landing/motion";
import { smallOutlinePill } from "@/components/landing/styles";
import { friendlyMessage, type BoardSummary, type BoardsApi } from "@/lib/boards/api";
import { boardCountLabel, firstName } from "@/lib/boards/dashboardLook";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import { useAuthStore, type AuthUser } from "@/store/authStore";
import { AuthGate } from "./AuthGate";
import { BoardCard } from "./BoardCard";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { DashboardBar } from "./DashboardBar";
import { BoardsSkeleton, NoBoards } from "./DashboardStates";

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
    <main className="relative min-h-screen overflow-x-clip text-zinc-900 dark:text-zinc-50">
      {/* the dots of the landing page's top section, as their own layer that fades out towards the bottom */}
      <div
        data-testid="dashboard-dots"
        aria-hidden="true"
        className="bg-dots pointer-events-none absolute inset-x-0 top-0 h-[30rem]"
      />
      <div className="relative">
        <DashboardBar
          name={user.name}
          creating={creating}
          onCreate={() => void create()}
          onSignOut={() => void signOut()}
        />

        <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <header className="pt-12 pb-10 sm:pt-16">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <h1
                style={delayed(60)}
                className="motion-rise text-5xl leading-[1.05] font-bold tracking-tight sm:text-6xl"
              >
                My <span className="text-indigo-600 dark:text-indigo-400">boards</span>
              </h1>
              {boards && (
                <span
                  data-testid="board-count"
                  className="motion-pop rounded-full px-4 py-1.5 text-sm font-semibold"
                  style={{ backgroundColor: PASTEL_COLORS.yellow, color: NOTE_INK }}
                >
                  {boardCountLabel(boards.length)}
                </span>
              )}
            </div>
            <p
              data-testid="dashboard-welcome"
              style={delayed(180)}
              className="motion-rise mt-4 max-w-xl text-lg text-zinc-600 dark:text-zinc-300"
            >
              Welcome back, {firstName(user.name)}. Everything you have drawn is saved here.
            </p>
            <div style={delayed(300)} className="motion-rise mt-6 flex flex-wrap gap-3">
              <a href="/board" className={smallOutlinePill}>
                My board on this computer
              </a>
              <a href="/interviews" data-testid="my-interviews-link" className={smallOutlinePill}>
                My practice interviews
              </a>
            </div>
          </header>

          <section aria-label="Your boards">
            {problem && (
              <p
                role="alert"
                data-testid="dashboard-problem"
                className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
              >
                {problem}
              </p>
            )}
            {boards === null ? (
              <BoardsSkeleton />
            ) : boards.length === 0 ? (
              <NoBoards creating={creating} onCreate={() => void create()} />
            ) : (
              <ul data-testid="board-list" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {boards.map((board, index) => (
                  <BoardCard
                    key={board.id}
                    board={board}
                    index={index}
                    onRename={(name) => rename(board, name)}
                    onDelete={() => setDeleting({ board, busy: false, error: null })}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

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
