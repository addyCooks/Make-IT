"use client";

import { useEffect } from "react";
import { useMessageStore } from "@/store/messageStore";

/** How long a plain notice stays. Errors stay until they are dismissed. */
const INFO_SECONDS = 6;

/** The message at the top of the screen, if there is one: errors stay until dismissed, notices fade away. */
export function Toast() {
  const message = useMessageStore((state) => state.message);
  const dismiss = useMessageStore((state) => state.dismiss);
  const id = message?.id;
  const isInfo = message?.kind === "info";

  useEffect(() => {
    if (id === undefined || !isInfo) return;
    const timer = setTimeout(dismiss, INFO_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [id, isInfo, dismiss]);

  if (!message) return null;
  const isError = message.kind === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      data-testid="toast"
      className={`motion-slide-down absolute top-28 left-1/2 z-30 flex max-w-xl -translate-x-1/2 items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-md sm:top-20 ${
        isError
          ? "border-red-300 bg-red-50 text-red-900 dark:border-red-500/50 dark:bg-red-950 dark:text-red-100"
          : "border-zinc-300 bg-white text-zinc-800 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
      }`}
    >
      <p className="min-w-0 flex-1">{message.text}</p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={dismiss}
        className="rounded-md px-1.5 text-lg leading-none opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-indigo-500"
      >
        ×
      </button>
    </div>
  );
}
