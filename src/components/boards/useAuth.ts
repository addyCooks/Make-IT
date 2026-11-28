"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createBoardsApi, type BoardsApi } from "@/lib/boards/api";
import { getAuthClient, getSupabase } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/authStore";

/**
 * Starts following the login (every page that needs to know who is signed in calls this; asking again is
 * fine). It is never stopped by a page: the login belongs to the whole app, and pages that come and go
 * while the person moves around must not cut each other's connection.
 */
export function useAuthBoot(): void {
  useEffect(() => {
    void useAuthStore.getState().connect(getAuthClient());
  }, []);
}

let boardsApi: BoardsApi | null | undefined;
function currentApi(): BoardsApi | null {
  if (boardsApi === undefined) {
    const client = getSupabase();
    boardsApi = client
      ? createBoardsApi(client, () => useAuthStore.getState().user?.id ?? null)
      : null;
  }
  return boardsApi;
}
const subscribeToNothing = () => () => {};

/** The boards API, or null when the app has no Supabase project (and on the server, where nothing is signed in). */
export function useBoardsApi(): BoardsApi | null {
  return useSyncExternalStore(subscribeToNothing, currentApi, () => null);
}
