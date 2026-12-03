"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { secondaryPill } from "./styles";

/** What the server draws before the page knows its own address (the real one replaces it at once). */
const SERVER_ORIGIN = "https://make-it-mocha.vercel.app";

const noSubscription = () => () => {};

/**
 * The address to paste into Claude: this website's own address followed by the connector's path, in a box with a Copy
 * button. It reads the address from the page, so a copy of Make IT on another website shows its own.
 */
export function ConnectorAddress({ path }: { path: string }) {
  const origin = useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => SERVER_ORIGIN,
  );
  const address = `${origin}${path}`;
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2_000);
    } catch {
      // the browser said no (an old one, or no permission): the address stays selectable in its box
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-2 pl-4 dark:border-zinc-700 dark:bg-zinc-950">
      <code
        data-testid="connector-address"
        className="min-w-0 flex-1 text-sm font-medium break-all text-zinc-800 select-all dark:text-zinc-100"
      >
        {address}
      </code>
      <button
        type="button"
        data-testid="connector-copy"
        onClick={() => void copy()}
        aria-label="Copy the connector address"
        className={`${secondaryPill} px-4! py-2!`}
      >
        <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}
