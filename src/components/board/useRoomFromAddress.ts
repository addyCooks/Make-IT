"use client";

import { useEffect } from "react";
import { roomIdFromSearch } from "@/lib/collab/room";
import type { Size } from "@/lib/geometry/viewport";
import { useCollabStore } from "@/store/collabStore";

/**
 * Opening a link with a room in it (`/board?room=...`) joins that room: its board replaces the
 * personal one on screen, and the view is fitted to it once it has arrived. Leaving the page lets go
 * of the room.
 */
export function useRoomFromAddress(getScreenSize: () => Size, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const roomId = roomIdFromSearch(window.location.search);
    if (roomId) useCollabStore.getState().startRoom(roomId, { screen: getScreenSize });
    return () => useCollabStore.getState().leaveRoom();
  }, [getScreenSize, enabled]);
}
