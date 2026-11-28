"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  friendlyInterviewMessage,
  type InterviewsApi,
  type SavedInterview,
  type SavedInterviewSummary,
} from "@/lib/interviews/api";
import { useAuthStore, type AuthUser } from "@/store/authStore";
import { AuthGate } from "../boards/AuthGate";
import { SavedInterviewView } from "./SavedInterviewView";
import { useInterviewsApi } from "./useInterviewsApi";

function Interviews({ user, api }: { user: AuthUser; api: InterviewsApi }) {
  const signOut = useAuthStore((state) => state.signOut);
  const [list, setList] = useState<SavedInterviewSummary[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [opened, setOpened] = useState<SavedInterview | null>(null);
  const [busy, setBusy] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .list()
      .then((items) => {
        if (!cancelled) setList(items);
      })
      .catch((error) => {
        if (!cancelled) {
          setList([]);
          setProblem(friendlyInterviewMessage(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  useEffect(() => {
    if (!openId) return;
    let cancelled = false;
    api
      .get(openId)
      .then((interview) => {
        if (!cancelled) setOpened(interview);
      })
      .catch((error) => {
        if (!cancelled) setDetailError(friendlyInterviewMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [api, openId]);

  function open(id: string) {
    if (id === openId) return;
    setOpenId(id);
    setOpened(null);
    setDetailError(null);
  }

  async function remove() {
    if (!opened) return;
    setBusy(true);
    setDetailError(null);
    try {
      await api.remove(opened.id);
      setList((items) => items?.filter((item) => item.id !== opened.id) ?? null);
      setOpenId(null);
      setOpened(null);
    } catch (error) {
      setDetailError(friendlyInterviewMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6">
        <h1 className="text-2xl font-semibold">My practice interviews</h1>
        <div className="flex items-center gap-3 text-sm">
          <a
            href="/board"
            className="rounded-lg px-3 py-2 font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Back to the board
          </a>
          <Link
            href="/boards"
            className="rounded-lg px-3 py-2 font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            My boards
          </Link>
          <span className="text-zinc-600 dark:text-zinc-300">{user.name}</span>
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-lg border border-zinc-300 px-3 py-2 font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:hover:bg-zinc-800"
          >
            Sign out
          </button>
        </div>
      </header>

      <section className="mx-auto grid max-w-5xl gap-6 px-4 pb-16 md:grid-cols-[18rem_1fr]">
        <div>
          {problem && (
            <p role="alert" className="mb-3 text-sm text-red-700 dark:text-red-300">
              {problem}
            </p>
          )}
          {list === null ? (
            <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
              Loading your interviews…
            </p>
          ) : list.length === 0 ? (
            <p
              data-testid="saved-interviews-empty"
              className="rounded-2xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-600 dark:border-zinc-600 dark:text-zinc-300"
            >
              No saved interviews yet. Start one with the chat button on the board; when you finish
              it, it is saved here.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {list.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    data-testid="saved-interview"
                    aria-current={item.id === openId}
                    onClick={() => open(item.id)}
                    className={`w-full rounded-xl border p-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                      item.id === openId
                        ? "border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950"
                        : "border-zinc-200 bg-white hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                    }`}
                  >
                    <span className="block font-medium">{item.topic}</span>
                    <span className="block text-xs text-zinc-600 dark:text-zinc-300">
                      {new Date(item.startedAt).toLocaleDateString()} · {item.minutes} min ·{" "}
                      {item.overall} / 10
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          {opened ? (
            <SavedInterviewView
              interview={opened}
              busy={busy}
              error={detailError}
              onDelete={() => void remove()}
            />
          ) : openId ? (
            <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
              {detailError ?? "Opening…"}
            </p>
          ) : (
            list &&
            list.length > 0 && (
              <p className="text-sm text-zinc-600 dark:text-zinc-300">
                Pick an interview to see its score, chat and board.
              </p>
            )
          )}
        </div>
      </section>
    </main>
  );
}

/** The list of the signed-in person's saved practice interviews, with the chosen one open next to it. */
export function InterviewsPage() {
  return (
    <AuthGate next="/interviews" title="Sign in to see your interviews">
      {({ user }) => <WithApi user={user} />}
    </AuthGate>
  );
}

function WithApi({ user }: { user: AuthUser }) {
  const api = useInterviewsApi();
  if (!api) return null; // the gate has already said accounts are not set up
  return <Interviews user={user} api={api} />;
}
