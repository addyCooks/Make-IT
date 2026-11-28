"use client";

import { useInterviewStore } from "@/store/interviewStore";
import { useUiStore } from "@/store/uiStore";
import { showInterviewPanel } from "./interviewActions";

/**
 * The button at the top left for the practice interview: with no interview it opens the start screen, otherwise it
 * shows or hides the interview panel (hiding it does not end the interview).
 */
export function InterviewButton() {
  const status = useInterviewStore((state) => state.status);
  const panelOpen = useInterviewStore((state) => state.panelOpen);
  const setPanelOpen = useInterviewStore((state) => state.setPanelOpen);
  const openDialog = useUiStore((state) => state.openDialog);

  function press() {
    if (status === "idle") openDialog("interview-start");
    else if (panelOpen) setPanelOpen(false);
    else showInterviewPanel();
  }

  return (
    <button
      type="button"
      data-testid="interview-button"
      aria-pressed={panelOpen}
      aria-label="Practice interview"
      title="Practice a system design interview with an AI interviewer"
      onClick={press}
      className={`flex size-10 items-center justify-center rounded-xl border shadow-sm backdrop-blur focus-visible:outline-2 focus-visible:outline-indigo-500 ${
        panelOpen
          ? "border-indigo-400 bg-indigo-100 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-200"
          : "border-zinc-300 bg-white/90 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
        <path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.7-.9 1.2M12 16.2v.1" />
      </svg>
    </button>
  );
}
