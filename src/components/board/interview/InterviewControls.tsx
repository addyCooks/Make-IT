"use client";

import { useState } from "react";
import { Loader } from "@/components/loader/Loader";
import { useInterviewStore } from "@/store/interviewStore";

const button =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-40";
const primary = `${button} bg-indigo-600 text-white hover:bg-indigo-700`;
const secondary = `${button} border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800`;

/** What the candidate can do while the interview runs: reply, ask for a question, and end it (after asking first). */
export function InterviewControls() {
  const asking = useInterviewStore((state) => state.asking);
  const status = useInterviewStore((state) => state.status);
  const [reply, setReply] = useState("");
  const [confirming, setConfirming] = useState(false);
  const scoring = status === "scoring";

  function send() {
    if (reply.trim() === "") return;
    useInterviewStore.getState().reply(reply);
    setReply("");
  }

  if (scoring) {
    return (
      <div data-testid="interview-scoring" className="flex justify-center py-1">
        <Loader label="Scoring your interview… this takes a few seconds." size="sm" showLabel />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <textarea
          data-testid="interview-reply-input"
          aria-label="Your reply to the interviewer"
          value={reply}
          rows={2}
          maxLength={1200}
          placeholder="Your reply (Enter sends, Shift+Enter makes a new line)"
          onChange={(event) => setReply(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          }}
          className="min-h-10 flex-1 resize-none rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
        />
        <button
          type="button"
          data-testid="interview-reply-send"
          disabled={reply.trim() === ""}
          onClick={send}
          className={secondary}
        >
          Send
        </button>
      </div>

      {confirming ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm dark:bg-amber-950">
          <span>End the interview and get your score?</span>
          <span className="flex gap-2">
            <button
              type="button"
              data-testid="interview-finish-cancel"
              className={secondary}
              onClick={() => setConfirming(false)}
            >
              Keep going
            </button>
            <button
              type="button"
              data-testid="interview-finish-confirm"
              className={primary}
              onClick={() => {
                setConfirming(false);
                void useInterviewStore.getState().finish();
              }}
            >
              Get my score
            </button>
          </span>
        </div>
      ) : (
        <div className="flex justify-between gap-2">
          <button
            type="button"
            data-testid="interview-ask"
            disabled={asking}
            className={primary}
            onClick={() => void useInterviewStore.getState().ask()}
          >
            {asking ? "Asking…" : "Ask interviewer"}
          </button>
          <button
            type="button"
            data-testid="interview-finish"
            className={secondary}
            onClick={() => setConfirming(true)}
          >
            End interview
          </button>
        </div>
      )}
    </div>
  );
}
