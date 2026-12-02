"use client";

import { useState } from "react";
import { exportFileName } from "@/lib/export/names";
import type { SavedInterview } from "@/lib/interviews/api";
import { ScoreView } from "../board/interview/ScoreView";

const button =
  "rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-60 dark:border-zinc-600 dark:hover:bg-zinc-800";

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
      className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900"
    >
      <header>
        <h2 className="text-lg font-semibold">{interview.topic}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          {new Date(interview.startedAt).toLocaleString()} · {interview.minutes} minute interview
        </p>
      </header>

      <ScoreView score={interview.score} />

      <section aria-label="Chat">
        <h3 className="mb-1 text-sm font-semibold">The conversation</h3>
        {interview.chat.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Nothing was said in the chat.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {interview.chat.map((line) => (
              <li
                key={line.id}
                data-testid="saved-chat-line"
                data-role={line.role}
                className="rounded-lg bg-zinc-50 px-3 py-2 text-sm dark:bg-zinc-800"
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
        <h3 className="mb-1 text-sm font-semibold">The board, as the AI read it</h3>
        <pre className="max-h-60 overflow-auto rounded-lg bg-zinc-50 p-3 text-xs whitespace-pre-wrap dark:bg-zinc-800">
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
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            No copy of the board was kept.
          </span>
        )}
        {confirming ? (
          <span className="flex items-center gap-2 text-sm">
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
              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-red-400 disabled:opacity-60"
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
