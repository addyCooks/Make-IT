"use client";

import { useCallback, useEffect, type RefObject } from "react";
import { menuTarget } from "@/lib/a11y/keyboard";

const TRIGGER = '[aria-haspopup="menu"]';
const ITEMS = '[role^="menuitem"]';

function itemsOf(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(ITEMS)].filter(
    (item) => !(item as HTMLButtonElement).disabled,
  );
}

/**
 * Makes a drop-down menu work from the keyboard (the pattern screen reader users expect): the first item gets the
 * focus when it opens, the arrow keys, Home and End move between the items, Escape closes it and gives the focus
 * back to the button, and so does moving the focus out of it. A press anywhere else closes it too.
 * `rootRef` is the box around the button and the menu. Returns `closeMenu`, which the items use when they are
 * chosen, so the focus is back on the button before a dialog opens (and returns there when the dialog closes).
 */
export function useMenuKeys(
  open: boolean,
  setOpen: (open: boolean) => void,
  rootRef: RefObject<HTMLElement | null>,
): { closeMenu: () => void } {
  const closeMenu = useCallback(() => {
    setOpen(false);
    rootRef.current?.querySelector<HTMLElement>(TRIGGER)?.focus();
  }, [setOpen, rootRef]);

  useEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    if (!root) return;
    itemsOf(root)[0]?.focus();

    const onPointerDown = (event: PointerEvent) => {
      if (!root.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
        return;
      }
      if (!root.contains(document.activeElement)) return;
      const items = itemsOf(root);
      const target = menuTarget(
        items.length,
        items.indexOf(document.activeElement as HTMLElement),
        event.key,
      );
      if (target === null) return;
      event.preventDefault();
      items[target].focus();
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && !root.contains(next)) setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    root.addEventListener("focusout", onFocusOut);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      root.removeEventListener("focusout", onFocusOut);
    };
  }, [open, setOpen, rootRef, closeMenu]);

  return { closeMenu };
}
