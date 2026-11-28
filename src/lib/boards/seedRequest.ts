import type { SceneElement } from "@/lib/elements/types";

/**
 * "Save to my boards" makes a new board and then opens it; the drawing that was on screen is meant to
 * be its first content. The page change in between lets go of that drawing (leaving a room clears the
 * screen), so the drawing is kept here, in the page's memory. It stays until the new board's room has
 * connected, because the room can be started more than once while the page settles (React starts and
 * stops effects again in development, and a page that was hidden is shown again). It is gone after a
 * reload, and is never used for a board that was not asked for.
 */
const wanted = new Map<string, readonly SceneElement[]>();

export function requestSeed(boardId: string, drawing: readonly SceneElement[]): void {
  wanted.set(boardId, drawing);
}

/** The drawing a new board should start from, or null for a board that was not asked to. */
export function peekSeedRequest(boardId: string): readonly SceneElement[] | null {
  return wanted.get(boardId) ?? null;
}

/** The new board has what it needs: forget the request. */
export function clearSeedRequest(boardId: string): void {
  wanted.delete(boardId);
}
