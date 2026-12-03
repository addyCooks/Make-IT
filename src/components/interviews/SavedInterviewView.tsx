"use client";

import { useState } from "react";
import { smallOutlinePill } from "@/components/landing/styles";
import { exportFileName } from "@/lib/export/names";
import type { SavedInterview } from "@/lib/interviews/api";
import { ScoreView } from "../board/interview/ScoreView";

const button = `${smallOutlinePill} disabled:opacity-60`;
const dangerButton =
  "motion-press inline-flex items-center justify-center rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-60";

/** Hands text to the browser as a file to save. */
function saveAsFile(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One saved interview in full: the score and feedback, the chat, the board as the AI saw it, and what can be done with it. */
export function SavedInterviewView({
  interview,
  busy,
  error,
  onDelete,
}: {
  interview: SavedInterview;
  busy: boolean;
  error: string | null;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  return (
    <article
      data-testid="saved-interview-detail"
      className="motion-rise flex flex-col gap-5 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <header>
        <h2 className="text-2xl font-bold tracking-tight">{interview.topic}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          {new Date(interview.startedAt).toLocaleString()} · {interview.minutes} minute interview
        </p>
      </header>

      <ScoreView score={interview.score} />

      <section aria-label="Chat">
        <h3 className="mb-2 text-sm font-semibold">The conversation</h3>
        {interview.chat.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-300">Nothing was said in the chat.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {interview.chat.map((line) => (
              <li
                key={line.id}
                data-testid="saved-chat-line"
                data-role={line.role}
                className={`rounded-2xl px-4 py-2.5 text-sm ${
                  line.role === "interviewer"
                    ? "bg-zinc-100 dark:bg-zinc-800"
                    : "bg-indigo-50 dark:bg-indigo-950"
                }`}
              >
                <span className="font-medium">
                  {line.role === "interviewer" ? "Interviewer" : "You"}:{" "}
                </span>
                {line.text}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="The board">
        <h3 className="mb-2 text-sm font-semibold">The board, as the AI read it</h3>
        <pre className="max-h-60 overflow-auto rounded-2xl bg-zinc-100 p-4 text-xs whitespace-pre-wrap dark:bg-zinc-800">
          {interview.boardText || "The board was empty."}
        </pre>
      </section>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {interview.scene ? (
          <button
            type="button"
            data-testid="saved-interview-download"
            className={button}
            onClick={() =>
              saveAsFile(
                interview.scene!,
                exportFileName("makeit", new Date(interview.startedAt), { selection: false }),
              )
            }
          >
            Download the board (.makeit)
          </button>
        ) : (
          <span className="text-xs text-zinc-600 dark:text-zinc-300">
            No copy of the board was kept.
          </span>
        )}
        {confirming ? (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            Delete this interview for good?
            <button
              type="button"
              data-testid="saved-interview-delete-cancel"
              className={button}
              onClick={() => setConfirming(false)}
            >
              Keep it
            </button>
            <button
              type="button"
              data-testid="saved-interview-delete-confirm"
              disabled={busy}
              className={dangerButton}
              onClick={onDelete}
            >
              Delete
            </button>
          </span>
        ) : (
          <button
            type="button"
            data-testid="saved-interview-delete"
            className={button}
            onClick={() => setConfirming(true)}
          >
            Delete…
          </button>
        )}
      </div>
    </article>
  );
}
