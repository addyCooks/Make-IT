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
  const { elements } = scene;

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

  switch (action.type) {
    case "clear":
      ui.clearSelection();
      break;
    case "delete":
      scene.deleteElements(ids);
      ui.clearSelection();
      break;
    case "nudge":
      // an arrow nudged without its shapes lets go of them, like when it is dragged
      scene.updateElements([
        ...detachArrows(elements, new Set(ids)),
        ...moveElements(selected, action.dx, action.dy),
      ]);
      break;
    case "group":
      scene.updateElements(groupElements(elements, ids, createId()));
      break;
    case "ungroup":
      scene.updateElements(ungroupElements(elements, ids));
      break;
    case "duplicate": {
      const copies = cloneElements(selected, { x: DUPLICATE_OFFSET, y: DUPLICATE_OFFSET });
      scene.addElements(copies);
      ui.setSelection(copies.map((copy) => copy.id));
      break;
    }
    case "reorder":
      scene.reorderElements(ids, action.move);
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
      if (isTextEntry(event.target) || useUiStore.getState().textEditing) return;
      const action = shortcutFor(event);
      if (action && run(action)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
