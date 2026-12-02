"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { trapTarget } from "@/lib/a11y/keyboard";
import { focusableWithin } from "../dom";

interface ModalProps {
  title: string;
  testId: string;
  onClose: () => void;
  /** A wider box, for dialogs that show two pictures side by side. */
  wide?: boolean;
  children: ReactNode;
}

/**
 * A box in the middle of the screen over a dimmed board. Escape or a click outside closes it, focus
 * starts inside it (on a field that asked for it, or else on the box), and goes back to where it was
 * when it closes.
 */
export function Modal({ title, testId, onClose, wide = false, children }: ModalProps) {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    if (!boxRef.current?.contains(document.activeElement)) boxRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      // Tab goes round inside the box instead of leaving it for the board behind (dimmed, and not usable now)
      const box = boxRef.current;
      if (event.key !== "Tab" || !box) return;
      const items = focusableWithin(box);
      const target = trapTarget(
        items.length,
        items.indexOf(document.activeElement as HTMLElement),
        event.shiftKey,
      );
      if (target === null) return;
      event.preventDefault();
      if (target === "stay") box.focus();
      else items[target].focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      before?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="motion-fade absolute inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid={testId}
        tabIndex={-1}
        className={`motion-pop max-h-full w-full ${wide ? "max-w-4xl" : "max-w-md"} overflow-y-auto rounded-2xl border border-zinc-300 bg-white p-5 text-zinc-900 shadow-xl outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100`}
      >
        <h2 id={titleId} className="mb-3 text-base font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
