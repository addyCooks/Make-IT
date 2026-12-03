"use client";

import type { ConnectionStatus } from "@/lib/collab/status";
import { useCollabStore } from "@/store/collabStore";

const LABELS: Record<ConnectionStatus, string> = {
  connected: "Connected",
  connecting: "Connecting…",
  reconnecting: "Reconnecting…",
  offline: "Offline",
};

const DESCRIPTIONS: Record<ConnectionStatus, string> = {
  connected: "You and the others see each other's changes right away.",
  connecting: "Connecting to the others…",
  reconnecting:
    "The connection was lost. Trying again; what you draw is kept and sent when it works.",
  offline:
    "No network. What you draw is kept on this computer and shared when you are back online.",
};

const DOT: Record<ConnectionStatus, string> = {
  connected: "bg-green-500",
  connecting: "bg-amber-500",
  reconnecting: "bg-amber-500",
  offline: "bg-zinc-400",
};

/** Whether the connection to the other people works: connected, reconnecting or offline. */
export function ConnectionBadge() {
  const status = useCollabStore((state) => state.status);
  if (!status) return null;
  return (
    <div
      role="status"
      data-testid="connection-status"
      data-status={status}
      title={DESCRIPTIONS[status]}
      className="flex h-10 items-center gap-2 rounded-xl border border-zinc-300 bg-white/90 px-3 text-sm text-zinc-700 shadow-sm backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200"
    >
      <span className={`size-2.5 rounded-full ${DOT[status]}`} aria-hidden="true" />
      {/* on a narrow phone the dot says it (and a screen reader still reads the word): the row has no room for more */}
      <span className="max-[400px]:sr-only">{LABELS[status]}</span>
    </div>
  );
}
