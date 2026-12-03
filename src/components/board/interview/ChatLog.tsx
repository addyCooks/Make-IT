"use client";

import { useEffect, useRef } from "react";
import { Loader } from "@/components/loader/Loader";
import type { ChatEntry } from "@/store/interviewStore";

/** The conversation: the interviewer's questions on the left, the candidate's replies on the right. */
export function ChatLog({ chat, asking }: { chat: readonly ChatEntry[]; asking: boolean }) {
  const endRef = useRef<HTMLDivElement>(null);

  // keep the newest line in view
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [chat.length, asking]);

  return (
    <div
      role="log"
      aria-live="polite"
      aria-label="Interview chat"
      data-testid="interview-chat"
      className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-950"
    >
      {chat.length === 0 && !asking && (
        <p className="p-2 text-sm text-zinc-500 dark:text-zinc-400">
          No questions yet. Start drawing, then press “Ask interviewer” — or press it now for a
          first question.
        </p>
      )}
      {chat.map((entry) => {
        const mine = entry.role === "candidate";
        return (
          <div
            key={entry.id}
            data-testid="interview-message"
            data-role={entry.role}
            className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
              mine
                ? "self-end bg-indigo-600 text-white"
                : "self-start border border-zinc-200 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            }`}
          >
            <span className="mb-0.5 block text-[11px] font-medium opacity-70">
              {mine ? "You" : "Interviewer"}
            </span>
            {entry.text}
          </div>
        );
      })}
      {asking && (
        <div data-testid="interview-asking" className="self-start px-1">
          <Loader label="The interviewer is thinking…" size="sm" showLabel />
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
