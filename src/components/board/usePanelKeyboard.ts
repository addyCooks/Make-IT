"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { focusByTestId } from "./dom";

/**
 * Keyboard behaviour for a side panel that a button opens (the code panel, the interview panel):
 * - opened with the keyboard (or a press on the button), the focus moves into the panel, so the next Tab reaches
 *   its controls instead of the rest of the page; a panel that opens by itself (a practice interview that comes
 *   back after a reload) leaves the focus where it was;
 * - Escape from anywhere inside hides the panel and gives the focus back to the button.
 * Spread the result on the panel's element.
 */
export function usePanelKeyboard(openerTestId: string, close: () => void) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const opener = document.querySelector(`[data-testid="${openerTestId}"]`);
    if (opener && document.activeElement === opener) ref.current?.focus();
  }, [openerTestId]);

  return {
    ref,
    tabIndex: -1,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
      focusByTestId(openerTestId);
    },
  };
}
