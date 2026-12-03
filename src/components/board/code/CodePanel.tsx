"use client";

import { usePanelKeyboard } from "../usePanelKeyboard";
import { useCodeStore, type CodeMode } from "@/store/codeStore";
import { ComponentsView } from "./ComponentsView";
import { ErView } from "./ErView";
import { ProblemList } from "./ProblemList";
import { useGeneratedCode } from "./useGeneratedCode";

const MODES: { id: CodeMode; label: string }[] = [
  { id: "er", label: "ER diagram" },
  { id: "components", label: "Component tree" },
];

const HELP: Record<CodeMode, string> = {
  er: "Draw a rectangle for each table. Write the table's name on the first line and one column on each line after it, like “id: uuid pk” or “email: text unique”. An arrow from one table to another is a foreign key.",
  components:
    "Draw a rectangle for each component and write its name inside. An arrow from one component to another means “renders”.",
};

/**
 * The panel on the right that turns what is drawn into code, live: SQL and a Prisma schema for an ER diagram, or
 * folders and files for a component tree. When the drawing can not be converted it says why instead.
 */
export function CodePanel() {
  const mode = useCodeStore((state) => state.mode);
  const setMode = useCodeStore((state) => state.setMode);
  const setOpen = useCodeStore((state) => state.setOpen);
  const result = useGeneratedCode(mode);
  const panel = usePanelKeyboard("code-button", () => setOpen(false));

  return (
    <aside
      aria-label="Diagram to code"
      data-testid="code-panel"
      {...panel}
      className="motion-slide-in absolute top-28 right-2 bottom-28 z-20 flex w-[26rem] max-w-[calc(100%-1rem)] flex-col gap-3 overflow-y-auto rounded-xl border border-zinc-300 bg-white/95 p-3 text-zinc-900 shadow-md backdrop-blur outline-none max-[400px]:bottom-36 sm:top-20 sm:right-4 sm:max-w-[calc(100%-2rem)] xl:bottom-16 dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-100"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Diagram to code</h2>
        <button
          type="button"
          data-testid="code-close"
          aria-label="Close the code panel"
          onClick={() => setOpen(false)}
          className="rounded-md px-1.5 text-lg leading-none opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-indigo-500"
        >
          ×
        </button>
      </div>

      <div role="radiogroup" aria-label="Kind of diagram" className="flex gap-4 text-sm">
        {MODES.map((candidate) => (
          <label key={candidate.id} className="flex items-center gap-1.5">
            <input
              type="radio"
              name="code-mode"
              data-testid={`code-mode-${candidate.id}`}
              checked={mode === candidate.id}
              onChange={() => setMode(candidate.id)}
              className="accent-indigo-500"
            />
            {candidate.label}
          </label>
        ))}
      </div>

      <ProblemList problems={result.problems} />

      {result.empty && (
        <p data-testid="code-empty" className="text-sm text-zinc-600 dark:text-zinc-300">
          {HELP[mode]}
        </p>
      )}
      {result.ok && !result.empty && result.mode === "er" && <ErView result={result} />}
      {result.ok && !result.empty && result.mode === "components" && (
        <ComponentsView result={result} />
      )}
    </aside>
  );
}
