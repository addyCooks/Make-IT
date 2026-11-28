"use client";

import { useInterviewStore } from "@/store/interviewStore";

const link =
  "font-medium text-indigo-700 underline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300";
const small =
  "rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:hover:bg-zinc-800";

/** Under the score: whether the interview was saved to the account, what to do if not, and the way to the list. */
export function InterviewSaveStatus() {
  const saveStatus = useInterviewStore((state) => state.saveStatus);
  const saveError = useInterviewStore((state) => state.saveError);
  const saveNow = () => void useInterviewStore.getState().saveNow();

  return (
    <div
      data-testid="interview-save-status"
      data-status={saveStatus}
      className="flex flex-col gap-1.5 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-700"
    >
      {saveStatus === "saving" && <p role="status">Saving to your account…</p>}
      {saveStatus === "saved" && <p role="status">Saved to your account.</p>}
      {saveStatus === "not_signed_in" && (
        <p>
          <a href="/interviews" className={link}>
            Sign in
          </a>{" "}
          to save this interview to your account. It is kept in this browser until you do, and you
          can press “Save to my account” when you are back.
        </p>
      )}
      {saveStatus === "failed" && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {saveError ?? "The interview could not be saved."}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        {saveStatus === "idle" || saveStatus === "not_signed_in" || saveStatus === "failed" ? (
          <button
            type="button"
            data-testid="interview-save-retry"
            className={small}
            onClick={saveNow}
          >
            {saveStatus === "failed" ? "Try again" : "Save to my account"}
          </button>
        ) : (
          <span />
        )}
        <a href="/interviews" data-testid="interview-history-link" className={link}>
          My past interviews
        </a>
      </div>
    </div>
  );
}
