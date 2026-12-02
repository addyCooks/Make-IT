import { getCommonBounds } from "@/lib/elements/bounds";
import type { SceneElement } from "@/lib/elements/types";
import { fitViewport } from "@/lib/geometry/fit";
import type { Size } from "@/lib/geometry/viewport";
import type { BoardAppState } from "@/lib/export/file";
import { restoreElements } from "@/lib/history/restore";
import { useHistoryStore } from "./historyStore";
import { useSceneStore } from "./sceneStore";
import { useUiStore } from "./uiStore";
import { useViewportStore } from "./viewportStore";

/**
 * Puts a saved board on the screen in place of what is there (a branch that was switched to, the board
 * that was saved in this browser): the view, the grid and the style used last come back as they were
 * saved, the selection is cleared and there is nothing to undo.
 */
export function showBoard(elements: readonly SceneElement[], appState: BoardAppState | null): void {
  useSceneStore.getState().replaceElements(elements);
  useHistoryStore.getState().clear();
  useUiStore.getState().clearSelection();
  if (appState?.viewport) useViewportStore.getState().setViewport(appState.viewport);
  if (appState?.gridEnabled !== undefined)
    useViewportStore.getState().setGridEnabled(appState.gridEnabled);
  if (appState?.lastStyle) useUiStore.getState().setLastStyle(appState.lastStyle);
}

/** Removes everything from the board, as one step that can be undone. */
export function clearBoard(): void {
  const scene = useSceneStore.getState();
  const ids = scene.elements.filter((element) => !element.isDeleted).map((element) => element.id);
  if (ids.length === 0) return;
  useHistoryStore.getState().batch(() => {
    scene.deleteElements(ids);
    useUiStore.getState().clearSelection();
  });
}

/**
 * Makes the board show exactly these elements (a board opened from a file), as one step that can be
 * undone. What was on the board before is hidden, not removed; an element with the same id as one
 * already there replaces it (with a higher version). The view is moved to show the new board when
 * the size of the screen is known.
 */
export function openBoard(incoming: readonly SceneElement[], screen: Size | null): void {
  const scene = useSceneStore.getState();
  useHistoryStore.getState().batch(() => {
    scene.replaceElements(restoreElements(scene.elements, incoming));
    useUiStore.getState().clearSelection();
  });

  const bounds = getCommonBounds(incoming.filter((element) => !element.isDeleted));
  if (screen && bounds) {
    useViewportStore.getState().setViewport(fitViewport(bounds, screen));
  }
}
