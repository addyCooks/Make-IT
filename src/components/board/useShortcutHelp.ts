"use client";

import { useEffect } from "react";
import { isHelpKey } from "@/lib/tools/shortcutHelp";
import { useUiStore } from "@/store/uiStore";
import { isTypingTarget } from "./dom";

/** The question mark shows the keyboard shortcuts, and hides them again. It is a plain character in a text box. */
export function useShortcutHelp(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isHelpKey(event) || isTypingTarget(event.target)) return;
      const ui = useUiStore.getState();
      if (ui.textEditing) return;
      if (ui.dialog === "shortcuts") ui.closeDialog();
      else if (ui.dialog === null) ui.openDialog("shortcuts");
      else return; // some other dialog is open: leave it alone
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
