"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { delayed } from "@/components/landing/motion";
import { smallOutlinePill } from "@/components/landing/styles";
import {
  friendlyInterviewMessage,
  type InterviewsApi,
  type SavedInterview,
  type SavedInterviewSummary,
} from "@/lib/interviews/api";
import { interviewCountLabel } from "@/lib/interviews/interviewsLook";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import { useAuthStore, type AuthUser } from "@/store/authStore";
import { AppBar } from "../boards/AppBar";
import { AuthGate } from "../boards/AuthGate";
import { InterviewCard } from "./InterviewCard";
import {
  InterviewOpening,
  InterviewsLoading,
  NoInterviews,
  PickAnInterview,
} from "./InterviewsStates";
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
    <main className="relative min-h-screen overflow-x-clip text-zinc-900 dark:text-zinc-50">
      {/* the dots of the landing page's top section, as their own layer that fades out towards the bottom */}
      <div
        data-testid="interviews-dots"
        aria-hidden="true"
        className="bg-dots pointer-events-none absolute inset-x-0 top-0 h-[30rem]"
      />
      <div className="relative">
        <AppBar
          name={user.name}
          onSignOut={() => void signOut()}
          links={
            <Link href="/boards" data-testid="my-boards-link" className={smallOutlinePill}>
              My boards
            </Link>
          }
        />

        <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <header className="pt-12 pb-10 sm:pt-16">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <h1
                style={delayed(60)}
                className="motion-rise text-5xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl"
              >
                My practice <span className="text-indigo-600 dark:text-indigo-400">interviews</span>
              </h1>
              {list && (
                <span
                  data-testid="interview-count"
                  className="motion-pop rounded-full px-4 py-1.5 text-sm font-semibold"
                  style={{ backgroundColor: PASTEL_COLORS.blue, color: NOTE_INK }}
                >
                  {interviewCountLabel(list.length)}
                </span>
              )}
            </div>
            <p
              style={delayed(180)}
              className="motion-rise mt-4 max-w-xl text-lg text-zinc-600 dark:text-zinc-300"
            >
              Every interview you finish on the board is kept here, with its score, the chat and
              your drawing.
            </p>
            <div style={delayed(300)} className="motion-rise mt-6 flex flex-wrap gap-3">
              <a href="/board" className={smallOutlinePill}>
                Back to the board
              </a>
            </div>
          </header>

          <section aria-label="Your interviews">
            {problem && (
              <p
                role="alert"
                className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
              >
                {problem}
              </p>
            )}
            {list === null ? (
              <InterviewsLoading />
            ) : list.length === 0 ? (
              <NoInterviews />
            ) : (
              <div className="grid gap-6 md:grid-cols-[20rem_minmax(0,1fr)]">
                <ul className="flex flex-col gap-3">
                  {list.map((item, index) => (
                    <InterviewCard
                      key={item.id}
                      interview={item}
                      index={index}
                      selected={item.id === openId}
                      onOpen={() => open(item.id)}
                    />
                  ))}
                </ul>
                <div className="min-w-0">
                  {opened ? (
                    <SavedInterviewView
                      interview={opened}
                      busy={busy}
                      error={detailError}
                      onDelete={() => void remove()}
                    />
                  ) : detailError ? (
                    <p
                      role="alert"
                      className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
                    >
                      {detailError}
                    </p>
                  ) : openId ? (
                    <InterviewOpening />
                  ) : (
                    <PickAnInterview />
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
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
