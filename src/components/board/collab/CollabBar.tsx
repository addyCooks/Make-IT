"use client";

import type { Size } from "@/lib/geometry/viewport";
import { useCollabStore } from "@/store/collabStore";
import { AccountButtons } from "./AccountButtons";
import { ConnectionBadge } from "./ConnectionBadge";
import { People } from "./People";
import { ShareButton } from "./ShareButton";

/** Top right: who is here, whether the connection works, the way to share, and the way back to your own board. */
export function CollabBar({ getScreenSize }: { getScreenSize: () => Size }) {
  const inRoom = useCollabStore((state) => state.roomId !== null);

  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
      {inRoom && <People />}
      {inRoom && <ConnectionBadge />}
      {inRoom && (
        <button
          type="button"
          data-testid="leave-room"
          title="Leave this room and go back to the board that is only yours"
          onClick={() => {
            useCollabStore.getState().leaveRoom();
            // take the room out of the address and reload, so the personal board comes back from this browser
            window.history.replaceState(null, "", "/board");
            window.location.reload();
          }}
          className="h-10 rounded-xl border border-zinc-300 bg-white/90 px-3 text-sm whitespace-nowrap text-zinc-700 shadow-sm backdrop-blur hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          Leave
        </button>
      )}
      <AccountButtons />
      <ShareButton getScreenSize={getScreenSize} />
    </div>
  );
}
