"use client";

import { useEffect, useState } from "react";
import type { BoardSummary, BoardsApi } from "@/lib/boards/api";
import type { Role } from "@/lib/boards/permissions";
import { clearSeedRequest, peekSeedRequest } from "@/lib/boards/seedRequest";
import type { Size } from "@/lib/geometry/viewport";
import { useAuthStore } from "@/store/authStore";
import { useCollabStore } from "@/store/collabStore";

/** How often a person's role on the board is looked up again, in seconds (so a change or a removal shows up). */
const ROLE_CHECK_SECONDS = Number(process.env.NEXT_PUBLIC_ROLE_CHECK_SECONDS) || 15;

export interface SavedBoard {
  board: BoardSummary;
  role: Role;
  api: BoardsApi;
  /** Called when the person is no longer on the board. */
  onLostAccess: () => void;
}

/**
 * Opens a saved board: joins its room with the person's login (the sync server checks it and the role),
 * keeps the login fresh when Supabase renews it, and looks the role up again now and then. Leaving the
 * page lets go of the room.
 */
export function useSavedBoardRoom(saved: SavedBoard | null, getScreenSize: () => Size): void {
  // what the room was opened with; a later change of role must not close and reopen it
  const [opened] = useState(() => saved);
  const boardId = opened?.board.id;

  useEffect(() => {
    if (!opened) return;
    const token = useAuthStore.getState().accessToken;
    if (!token) return;

    const collab = useCollabStore.getState();
    collab.startRoom(`board-${opened.board.id}`, {
      seed: peekSeedRequest(opened.board.id) ?? false,
      board: { token, role: opened.role },
      screen: getScreenSize,
    });

    // once the room is connected the new board has its first drawing: the request is used up
    const stopWatchingConnection = useCollabStore.subscribe((state) => {
      if (state.status === "connected") clearSeedRequest(opened.board.id);
    });

    const stopFollowingLogin = useAuthStore.subscribe((state, previous) => {
      if (state.accessToken && state.accessToken !== previous.accessToken) {
        useCollabStore.getState().setAuthToken(state.accessToken);
      }
    });

    const timer = setInterval(() => {
      opened.api
        .getBoard(opened.board.id)
        .then((current) => {
          if (current) useCollabStore.getState().setBoardRole(current.role);
          else opened.onLostAccess();
        })
        .catch(() => {
          /* no connection to Supabase for a moment: keep what is on screen */
        });
    }, ROLE_CHECK_SECONDS * 1000);

    return () => {
      clearInterval(timer);
      stopWatchingConnection();
      stopFollowingLogin();
      useCollabStore.getState().leaveRoom();
    };
    // the room belongs to this board; everything else it was opened with is read once
  }, [boardId, opened, getScreenSize]);
}
