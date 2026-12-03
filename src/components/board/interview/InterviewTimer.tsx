"use client";

import { formatClock, secondsLeft } from "@/lib/interview/time";
import { useInterviewStore } from "@/store/interviewStore";
import { showInterviewPanel } from "./interviewActions";
import { useNow } from "./useNow";

/**
 * The countdown on the board while an interview runs. Pressing it opens the interview panel. (The clock only
 * exists while an interview is running, so its time is never older than the start of the interview.)
 */
export function InterviewTimer() {
  const status = useInterviewStore((state) => state.status);
  return status === "running" || status === "scoring" ? <RunningTimer /> : null;
}

function RunningTimer() {
  const endsAt = useInterviewStore((state) => state.endsAt);
  const topic = useInterviewStore((state) => state.topic);
  const now = useNow(true);

  const left = secondsLeft(endsAt, now);
  const urgent = left <= 5 * 60;
  return (
    <button
      type="button"
      data-testid="interview-timer"
      data-seconds-left={left}
      title={`Practice interview: ${topic}. Press to open it.`}
      onClick={showInterviewPanel}
      // on the narrowest phones the clock has to squeeze in beside five buttons: no icon, less padding
      className={`flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-medium tabular-nums shadow-sm backdrop-blur focus-visible:outline-2 focus-visible:outline-indigo-500 max-[360px]:px-2 ${
        left === 0
          ? "border-red-400 bg-red-50 text-red-800 dark:border-red-500 dark:bg-red-950 dark:text-red-200"
          : urgent
            ? "border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200"
            : "border-zinc-300 bg-white/90 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
      }`}
    >
      <span aria-hidden="true" className="max-[360px]:hidden">
        ⏱
      </span>
      <span aria-label="Time left">{formatClock(left)}</span>
    </button>
  );
}
