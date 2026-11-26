"use client";

import { useEffect } from "react";
import { detachArrows } from "@/lib/elements/binding";
import { createId } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { cloneElements } from "@/lib/scene/clipboard";
import { groupElements, ungroupElements } from "@/lib/scene/groups";
import { moveElements } from "@/lib/scene/move";
import { selectAll } from "@/lib/scene/selection";
import { shortcutFor, type ShortcutAction } from "@/lib/tools/shortcuts";
import { useHistoryStore } from "@/store/historyStore";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";
import { isTextEntry } from "./dom";

/** How far a duplicate is placed from the original, in scene units. */
export const DUPLICATE_OFFSET = 10;

/**
 * Runs the editing shortcut on the current selection. Returns true when it did something, so the
 * browser's own meaning of the key (scrolling, "select all", bookmarking...) can be switched off.
 */
function run(action: ShortcutAction): boolean {
  const scene = useSceneStore.getState();
  const ui = useUiStore.getState();
  const history = useHistoryStore.getState();
  const { elements } = scene;

  // undo and redo are always swallowed, so the browser never undoes something of its own instead
  if (action.type === "undo") {
    history.undo();
    return true;
  }
  if (action.type === "redo") {
    history.redo();
    return true;
  }

  if (action.type === "selectAll") {
    ui.resetTool();
    ui.setSelection(selectAll(elements));
    return true;
  }

  const chosen = new Set(ui.selectedIds);
  const selected: SceneElement[] = elements.filter((el) => !el.isDeleted && chosen.has(el.id));
  if (selected.length === 0) {
    // Delete, Escape and the arrow keys keep their normal meaning when nothing is selected. The
    // board's own Ctrl/Cmd shortcuts still stop the browser's (Ctrl+D bookmarks, Ctrl+G finds).
    return ["group", "ungroup", "duplicate", "reorder"].includes(action.type);
  }
  const ids = selected.map((el) => el.id);

  // every change is one undo step (and holding an arrow key is one step, not dozens)
  switch (action.type) {
    case "clear":
      ui.clearSelection();
      break;
    case "delete":
      history.batch(() => {
        scene.deleteElements(ids);
        ui.clearSelection();
      });
      break;
    case "nudge":
      // an arrow nudged without its shapes lets go of them, like when it is dragged
      history.batch(
        () =>
          scene.updateElements([
            ...detachArrows(elements, new Set(ids)),
            ...moveElements(selected, action.dx, action.dy),
          ]),
        "nudge",
      );
      break;
    case "group":
      history.batch(() => scene.updateElements(groupElements(elements, ids, createId())));
      break;
    case "ungroup":
      history.batch(() => scene.updateElements(ungroupElements(elements, ids)));
      break;
    case "duplicate":
      history.batch(() => {
        const copies = cloneElements(selected, { x: DUPLICATE_OFFSET, y: DUPLICATE_OFFSET });
        scene.addElements(copies);
        ui.setSelection(copies.map((copy) => copy.id));
      });
      break;
    case "reorder":
      history.batch(() => scene.reorderElements(ids, action.move));
      break;
  }
  return true;
}

/**
 * Keyboard editing of the selection: Delete, arrow keys, Ctrl/Cmd + A / G / Shift+G / D / [ / ],
 * and Escape. Typing in a text field is never touched. (Copy, cut and paste use the clipboard
 * events instead, see useClipboard.)
 */
export function useEditingShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (useUiStore.getState().textEditing || useUiStore.getState().dialog) return;
      // A slider is not a place for typing, so undo, redo and Escape still work with it focused;
      // but its arrow keys (and Delete) belong to the slider.
      const onSlider = event.target instanceof HTMLInputElement && event.target.type === "range";
      if (isTextEntry(event.target) && !onSlider) return;
      const action = shortcutFor(event);
      if (!action) return;
      if (onSlider && !["undo", "redo", "clear"].includes(action.type)) return;
      if (run(action)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
