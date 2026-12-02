"use client";

import { can } from "@/lib/boards/permissions";
import { TOOLS } from "@/lib/tools/tools";
import { useAccessStore } from "@/store/accessStore";
import { useUiStore } from "@/store/uiStore";
import { ToolIcon } from "./ToolIcons";

/** The row of drawing tools at the top of the screen. Each button shows its shortcut key. */
export function Toolbar() {
  const activeTool = useUiStore((state) => state.activeTool);
  const setActiveTool = useUiStore((state) => state.setActiveTool);
  // a viewer can look around and select, not draw
  const role = useAccessStore((state) => state.role);
  const tools =
    role === null || can(role, "edit")
      ? TOOLS
      : TOOLS.filter(({ tool }) => tool === "hand" || tool === "select");

  return (
    <div
      role="toolbar"
      aria-label="Drawing tools"
      className={`motion-fade absolute bottom-14 left-1/2 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0 overflow-x-auto rounded-xl border border-zinc-300 bg-white/90 p-0.5 shadow-sm backdrop-blur sm:gap-0.5 sm:p-1 xl:top-4 xl:bottom-auto dark:border-zinc-700 dark:bg-zinc-900/90 ${
        // ten 36 px buttons do not fit a narrow phone: two rows of five (a viewer's two tools stay in one row)
        tools.length > 5 ? "max-[400px]:grid max-[400px]:grid-cols-[repeat(5,2.25rem)]" : ""
      }`}
    >
      {tools.map(({ tool, label, hint }) => {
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
            className={`relative flex size-9 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-500 ${
              selected
                ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            <ToolIcon tool={tool} />
            <span
              className={`absolute right-1 bottom-0.5 text-[9px] leading-none font-medium ${
                // on the light indigo of the chosen tool, grey is too faint
                selected
                  ? "text-indigo-800 dark:text-indigo-200"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              {hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
