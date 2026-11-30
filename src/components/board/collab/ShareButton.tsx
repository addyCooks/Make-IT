"use client";

import { roomIdFromSearch } from "@/lib/collab/room";
import type { Size } from "@/lib/geometry/viewport";
import { useCollabStore } from "@/store/collabStore";
import { useMessageStore } from "@/store/messageStore";

const buttonClass =
  "flex h-10 items-center gap-2 rounded-xl border max-sm:w-10 max-sm:justify-center max-sm:px-0 border-zinc-300 bg-white/90 px-3 text-sm font-medium " +
  "text-zinc-700 shadow-sm backdrop-blur hover:bg-zinc-100 focus-visible:outline-2 " +
  "focus-visible:outline-indigo-500 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800";

/**
 * Starts a shared room from the board (or, in a room already, copies its link again) and puts the
 * link on the clipboard. The address of the page gets the room in it, so reloading comes back to it.
 */
export function ShareButton({ getScreenSize }: { getScreenSize: () => Size }) {
  const share = async () => {
    const link = useCollabStore.getState().shareBoard({ screen: getScreenSize });

    const roomId = roomIdFromSearch(new URL(link).search);
    if (roomId) {
      const address = new URL(window.location.href);
      address.searchParams.set("room", roomId);
      window.history.replaceState(null, "", address.pathname + address.search);
    }

    const message = useMessageStore.getState();
    try {
      await navigator.clipboard.writeText(link);
      message.show({
        kind: "info",
        tag: "share",
        text: "Link copied. Anyone who has it can join this board and draw on it.",
      });
    } catch {
      // the browser did not allow the clipboard: show the link so it can be copied by hand
      message.show({ kind: "info", tag: "share", text: `Send this link to join: ${link}` });
    }
  };

  return (
    <button
      type="button"
      data-testid="share-button"
      title="Share this board: anyone with the link can join and draw on it"
      onClick={() => void share()}
      className={buttonClass}
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
      </svg>
      {/* on a phone the icon alone is enough, and the row of buttons stays short */}
      <span className="max-sm:sr-only">Share</span>
    </button>
  );
}
