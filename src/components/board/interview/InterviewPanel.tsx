"use client";

import { usePanelKeyboard } from "../usePanelKeyboard";
import { formatClock, secondsLeft } from "@/lib/interview/time";
import { useInterviewStore } from "@/store/interviewStore";
import { useUiStore } from "@/store/uiStore";
import { ChatLog } from "./ChatLog";
import { InterviewControls } from "./InterviewControls";
import { InterviewSaveStatus } from "./InterviewSaveStatus";
import { ScoreView } from "./ScoreView";
import { useNow } from "./useNow";

/**
 * The panel on the right for the practice interview: the topic and the clock, the chat with the interviewer, the
 * controls while it runs, and the score when it is over.
 */
export function InterviewPanel() {
  const { status, topic, endsAt, chat, asking, error, score } = useInterviewStore();
  const setPanelOpen = useInterviewStore((state) => state.setPanelOpen);
  const running = status === "running" || status === "scoring";
  const now = useNow(running);
  const timeUp = running && secondsLeft(endsAt, now) === 0;
  const panel = usePanelKeyboard("interview-button", () => setPanelOpen(false));

  return (
    <aside
      aria-label="Practice interview"
      data-testid="interview-panel"
      {...panel}
      className="motion-slide-in absolute top-28 right-2 bottom-28 z-20 flex w-[26rem] max-w-[calc(100%-1rem)] flex-col gap-3 overflow-y-auto rounded-xl border border-zinc-300 bg-white/95 p-3 text-zinc-900 shadow-md backdrop-blur outline-none max-[400px]:bottom-36 sm:top-20 sm:right-4 sm:max-w-[calc(100%-2rem)] xl:bottom-16 dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-100"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
            Practice interview
          </p>
          <h2 data-testid="interview-topic-title" className="text-base font-semibold">
            {topic}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {running && (
            <span data-testid="interview-panel-clock" className="text-sm font-medium tabular-nums">
              {formatClock(secondsLeft(endsAt, now))}
            </span>
          )}
          <button
            type="button"
            data-testid="interview-close"
            aria-label="Hide the interview panel (the interview keeps going)"
            title="Hide this panel (the interview keeps going)"
            onClick={() => setPanelOpen(false)}
            className="rounded-md px-1.5 text-lg leading-none opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-indigo-500"
          >
            ×
          </button>
        </div>
      </div>

      {timeUp && status === "running" && (
        <p
          data-testid="interview-timeup"
          role="status"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          Time is up. You can keep going, or end the interview to get your score.
        </p>
      )}

      {status === "finished" && score ? (
        <>
          <ScoreView score={score} />
          <InterviewSaveStatus />
          <button
            type="button"
            data-testid="interview-new"
            onClick={() => {
              useInterviewStore.getState().reset();
              useInterviewStore.getState().setPanelOpen(false);
              useUiStore.getState().openDialog("interview-start");
            }}
            className="self-end rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500"
          >
            Start another interview
          </button>
        </>
      ) : (
        <>
          <ChatLog chat={chat} asking={asking} />
          {error && (
            <p
              role="alert"
              data-testid="interview-error"
              className="flex items-start justify-between gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-500/50 dark:bg-red-950 dark:text-red-100"
            >
              <span>{error}</span>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => useInterviewStore.getState().clearError()}
                className="leading-none opacity-70 hover:opacity-100"
              >
                ×
              </button>
            </p>
          )}
          <InterviewControls />
        </>
      )}
    </aside>
  );
}
