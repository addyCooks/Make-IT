"use client";

import type { Point } from "@/lib/geometry/viewport";
import { formatZoom } from "@/lib/geometry/zoom";
import { useViewportStore } from "@/store/viewportStore";

const buttonClass =
  "rounded-md px-2.5 py-1 max-sm:min-h-10 max-sm:min-w-10 text-sm font-medium tabular-nums text-zinc-700 hover:bg-zinc-100 " +
  "focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-200 dark:hover:bg-zinc-800";

interface ZoomControlsProps {
  /** The middle of the visible canvas in screen pixels: "reset" zooms around it. */
  getViewCenter: () => Point;
}

/** Bottom-left corner: the zoom level (click it to go back to 100%) and the grid switch. */
export function ZoomControls({ getViewCenter }: ZoomControlsProps) {
  const zoom = useViewportStore((state) => state.viewport.zoom);
  const gridEnabled = useViewportStore((state) => state.gridEnabled);
  const resetZoom = useViewportStore((state) => state.resetZoom);
  const toggleGrid = useViewportStore((state) => state.toggleGrid);

  return (
    <div className="flex items-center gap-1 rounded-lg border border-zinc-300 bg-white/90 p-1 shadow-sm backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/90">
      <button
        type="button"
        data-testid="zoom-indicator"
        className={buttonClass}
        title="Reset zoom to 100%"
        aria-label={`Reset zoom to 100% (now ${formatZoom(zoom)})`}
        onClick={() => resetZoom(getViewCenter())}
      >
        {formatZoom(zoom)}
      </button>
      <button
        type="button"
        data-testid="grid-toggle"
        className={`${buttonClass} ${gridEnabled ? "bg-zinc-200 dark:bg-zinc-700" : ""}`}
        aria-pressed={gridEnabled}
        title="Show or hide the dotted grid"
        onClick={toggleGrid}
      >
        Grid
      </button>
    </div>
  );
}
