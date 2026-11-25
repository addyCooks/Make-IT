"use client";

import { TOOLS } from "@/lib/tools/tools";
import { useUiStore } from "@/store/uiStore";
import { ToolIcon } from "./ToolIcons";

/** The row of drawing tools at the top of the screen. Each button shows its shortcut key. */
export function Toolbar() {
  const activeTool = useUiStore((state) => state.activeTool);
  const setActiveTool = useUiStore((state) => state.setActiveTool);

  return (
    <div
      role="toolbar"
      aria-label="Drawing tools"
      className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-zinc-300 bg-white/90 p-1 shadow-sm backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/90"
    >
      {TOOLS.map(({ tool, label, hint }) => {
        const selected = tool === activeTool;
        return (
          <button
            key={tool}
            type="button"
            data-testid={`tool-${tool}`}
            aria-pressed={selected}
            aria-label={`${label}, shortcut ${hint}`}
            title={`${label} — ${hint}`}
            onClick={() => setActiveTool(tool)}
            className={`relative flex size-9 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-500 ${
              selected
                ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            <ToolIcon tool={tool} />
            <span className="absolute right-1 bottom-0.5 text-[9px] leading-none font-medium text-zinc-500 dark:text-zinc-400">
              {hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
