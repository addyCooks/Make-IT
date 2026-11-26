"use client";

import type { SaveStatus as Status } from "@/lib/storage/autosave";

const LABELS: Record<Status["state"], string> = {
  saved: "All changes saved in this browser",
  unsaved: "Changes not saved yet",
  saving: "Saving…",
  error: "Could not save",
};

/**
 * Tells screen readers (and tests) where saving stands. It is not drawn on screen: a problem with
 * saving is shown as a message that stays until it is dismissed (see Toast).
 */
export function SaveStatus({ status }: { status: Status }) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="save-status"
      data-status={status.state}
      className="sr-only"
    >
      {LABELS[status.state]}
    </div>
  );
}
