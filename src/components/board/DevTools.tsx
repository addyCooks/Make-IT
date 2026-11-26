"use client";

import { useRef, useSyncExternalStore } from "react";
import { isStressElement, makeStressBatch } from "@/lib/dev/stressBoard";
import type { Size } from "@/lib/geometry/viewport";
import { useHistoryStore } from "@/store/historyStore";
import { useSceneStore } from "@/store/sceneStore";
import { useViewportStore } from "@/store/viewportStore";
import { useFrameStats } from "./useFrameStats";

const buttonClass =
  "rounded-md px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 " +
  "focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-zinc-200 dark:hover:bg-zinc-800";

// The panel is on in development; "?devtools=off" hides it (for example for screenshots). Reading the
// address through useSyncExternalStore keeps the server's and the browser's first render the same.
const subscribeToNothing = () => () => {};
const panelWanted = () => new URLSearchParams(window.location.search).get("devtools") !== "off";
const notOnServer = () => false;

const format = (value: number) => value.toLocaleString("en-US");

function Panel({ getScreenSize }: { getScreenSize: () => Size }) {
  const stats = useFrameStats();
  const batches = useRef(0);

  const add = (count: number) => {
    batches.current += 1;
    const tag = `${Date.now().toString(36)}${batches.current}`;
    const shapes = makeStressBatch(
      count,
      useViewportStore.getState().viewport,
      getScreenSize(),
      tag,
    );
    // one undo step for the whole batch
    useHistoryStore.getState().batch(() => useSceneStore.getState().addElements(shapes));
  };

  const remove = () => {
    const ids = useSceneStore
      .getState()
      .elements.filter((element) => !element.isDeleted && isStressElement(element))
      .map((element) => element.id);
    if (ids.length === 0) return;
    useHistoryStore.getState().batch(() => useSceneStore.getState().deleteElements(ids));
  };

  return (
    <div
      data-testid="dev-panel"
      className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-dashed border-amber-500 bg-white/90 px-2 py-1 text-xs shadow-sm backdrop-blur dark:bg-zinc-900/90"
    >
      <span className="font-semibold text-amber-700 dark:text-amber-400">dev</span>
      <span data-testid="dev-fps" className="w-14 text-right tabular-nums">
        {stats.fps} FPS
      </span>
      <span
        data-testid="dev-shapes"
        className="tabular-nums"
        title="shapes drawn / shapes on the board"
      >
        {format(stats.drawn)} / {format(stats.shapes)} shapes
      </span>
      <button
        type="button"
        data-testid="dev-add-1000"
        className={buttonClass}
        onClick={() => add(1000)}
      >
        +1,000
      </button>
      <button
        type="button"
        data-testid="dev-add-5000"
        className={buttonClass}
        onClick={() => add(5000)}
      >
        +5,000
      </button>
      <button
        type="button"
        data-testid="dev-remove"
        className={buttonClass}
        title="Remove every shape the stress test added"
        onClick={remove}
      >
        Remove test shapes
      </button>
    </div>
  );
}

/**
 * A small panel for development only: the frame rate, how many shapes are drawn, and buttons that
 * add 1,000 or 5,000 random shapes (for the stress test). The Board only loads this file when the
 * app is not a production build, so none of it is shipped.
 */
export function DevTools({ getScreenSize }: { getScreenSize: () => Size }) {
  const wanted = useSyncExternalStore(subscribeToNothing, panelWanted, notOnServer);
  return wanted ? <Panel getScreenSize={getScreenSize} /> : null;
}
