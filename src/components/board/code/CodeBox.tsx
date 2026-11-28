"use client";

const button =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-40";
export const panelButton = `${button} border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800`;
export const primaryPanelButton = `${button} bg-indigo-600 text-white hover:bg-indigo-700`;

/** The code, as plain text in a box that scrolls. */
export function CodeBox({ text, label }: { text: string; label: string }) {
  return (
    <pre
      data-testid="code-output"
      aria-label={label}
      tabIndex={0}
      className="min-h-32 flex-1 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs leading-relaxed whitespace-pre text-zinc-800 select-text focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
    >
      {text}
    </pre>
  );
}
