"use client";

import { useEffect } from "react";
import {
  cloneElements,
  parseClipboard,
  serializeElements,
  shiftToCenter,
} from "@/lib/scene/clipboard";
import { screenToScene, type Point } from "@/lib/geometry/viewport";
import { useHistoryStore } from "@/store/historyStore";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";
import { isTextEntry } from "./dom";

/** Each paste of the same thing lands this far further to the side, so copies do not hide each other. */
const PASTE_CASCADE = 20;

/**
 * Copy, cut and paste of the selection through the browser's clipboard events (so Ctrl/Cmd + C, X
 * and V, the Edit menu and the context menu all work). What goes on the clipboard is JSON text, so
 * it can be pasted into another tab or another computer. Pasted shapes are centred on the screen
 * (`getViewCenter`, in screen pixels) and selected. Text fields keep their own copy and paste.
 */
export function useClipboard(getViewCenter: () => Point): void {
  useEffect(() => {
    let lastPasted: string | null = null;
    let repeats = 0;

    const skip = (event: Event) =>
      isTextEntry(event.target) ||
      !!useUiStore.getState().textEditing ||
      useUiStore.getState().dialog !== null;

    const writeSelection = (event: ClipboardEvent): boolean => {
      const { elements } = useSceneStore.getState();
      const text = serializeElements(elements, useUiStore.getState().selectedIds);
      if (!text || !event.clipboardData) return false; // nothing selected: let the browser copy as usual
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
      lastPasted = null; // a new copy starts the cascade over
      return true;
    };

    const onCopy = (event: ClipboardEvent) => {
      if (!skip(event)) writeSelection(event);
    };

    const onCut = (event: ClipboardEvent) => {
      if (skip(event) || !writeSelection(event)) return;
      const ui = useUiStore.getState();
      useHistoryStore.getState().batch(() => {
        useSceneStore.getState().deleteElements(ui.selectedIds);
        ui.clearSelection();
      });
    };

    const onPaste = (event: ClipboardEvent) => {
      if (skip(event)) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      const copied = parseClipboard(text);
      if (!copied) return; // not ours (some other text or image): leave it alone
      event.preventDefault();

      repeats = text === lastPasted ? repeats + 1 : 0;
      lastPasted = text;

      const { viewport } = useViewportStore.getState();
      const center = screenToScene(viewport, getViewCenter());
      const shift = shiftToCenter(copied, center);
      const copies = cloneElements(copied, {
        x: shift.x + repeats * PASTE_CASCADE,
        y: shift.y + repeats * PASTE_CASCADE,
      });
      useHistoryStore.getState().batch(() => useSceneStore.getState().addElements(copies));
      const ui = useUiStore.getState();
      ui.resetTool();
      ui.setSelection(copies.map((copy) => copy.id));
    };

    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("paste", onPaste);
    };
  }, [getViewCenter]);
}
