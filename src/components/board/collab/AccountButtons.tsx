"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuthBoot, useBoardsApi } from "@/components/boards/useAuth";
import { friendlyMessage } from "@/lib/boards/api";
import { requestSeed } from "@/lib/boards/seedRequest";
import { useAuthStore } from "@/store/authStore";
import { useMessageStore } from "@/store/messageStore";
import { useSceneStore } from "@/store/sceneStore";

const buttonClass =
  "flex h-10 items-center rounded-xl border border-zinc-300 bg-white/90 px-3 text-sm font-medium whitespace-nowrap " +
  "text-zinc-700 shadow-sm backdrop-blur hover:bg-zinc-100 focus-visible:outline-2 " +
  "focus-visible:outline-indigo-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900/90 " +
  "dark:text-zinc-200 dark:hover:bg-zinc-800";

/**
 * Next to the quick-share button of a personal board or quick room: sign in (when the app has accounts
 * and nobody is signed in), or open "My boards" and save the board that is on screen as a new saved board.
 * Shows nothing when the app has no Supabase project.
 */
export function AccountButtons() {
  useAuthBoot();
  const status = useAuthStore((state) => state.status);
  const api = useBoardsApi();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (!api) return null;
  if (status === "signedOut") {
    return (
      <Link href="/boards" data-testid="sign-in-link" className={buttonClass}>
        Sign in
      </Link>
    );
  }
  if (status !== "signedIn") return null;

  const save = async () => {
    setBusy(true);
    try {
      // the drawing is kept for the board that opens next: leaving a room clears the screen
      const drawing = useSceneStore.getState().elements.filter((element) => !element.isDeleted);
      const board = await api.createBoard();
      requestSeed(board.id, drawing);
      router.push(`/boards/${board.id}`);
    } catch (error) {
      useMessageStore
        .getState()
        .show({ kind: "error", tag: "save-board", text: friendlyMessage(error) });
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="save-to-boards"
        title="Save this board to your account, where you can share it with roles"
        disabled={busy}
        onClick={() => void save()}
        className={buttonClass}
      >
        {busy ? "Saving…" : "Save to my boards"}
      </button>
      <Link href="/boards" data-testid="my-boards-link" className={buttonClass}>
        My boards
      </Link>
    </>
  );
}
