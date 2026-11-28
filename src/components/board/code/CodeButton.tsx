"use client";

import { useCodeStore } from "@/store/codeStore";
import { useInterviewStore } from "@/store/interviewStore";

/** The button at the top left that opens and closes the diagram-to-code panel. */
export function CodeButton() {
  const open = useCodeStore((state) => state.open);
  const toggle = useCodeStore((state) => state.toggle);

  return (
    <button
      type="button"
      data-testid="code-button"
      aria-pressed={open}
      aria-label="Diagram to code"
      title="Turn the drawing into code: SQL, Prisma or React components"
      onClick={() => {
        if (!open) useInterviewStore.getState().setPanelOpen(false); // the interview panel is on the right too
        toggle();
      }}
      className={`flex size-10 items-center justify-center rounded-xl border shadow-sm backdrop-blur focus-visible:outline-2 focus-visible:outline-indigo-500 ${
        open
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
        <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14" />
      </svg>
    </button>
  );
}
