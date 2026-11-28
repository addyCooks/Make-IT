"use client";

import { useEffect } from "react";
import { toolForKey } from "@/lib/tools/tools";
import { useUiStore } from "@/store/uiStore";
import { isTypingTarget } from "./dom";

/** Picks a tool when its key is pressed (1-8, or V, H, R, D, O, A, L, P, T). */
export function useToolShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return; // typing a label: letters are just letters
      if (useUiStore.getState().dialog) return; // a dialog is open: the board is not being edited
      const tool = toolForKey(event);
      if (tool) useUiStore.getState().setActiveTool(tool);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
