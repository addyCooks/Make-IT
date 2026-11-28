import type { SceneElement } from "@/lib/elements/types";

/**
 * "Save to my boards" makes a new board and then opens it; the drawing that was on screen is meant to
 * be its first content. The page change in between lets go of that drawing (leaving a room clears the
 * screen), so the drawing is kept here, in the page's memory: it is gone after a reload, and a board
 * that is opened later never takes the drawing of another one by mistake.
 */
const wanted = new Map<string, readonly SceneElement[]>();

export function requestSeed(boardId: string, drawing: readonly SceneElement[]): void {
  wanted.set(boardId, drawing);
}

/** The drawing a new board should start from (once), or null for a board that was not asked to. */
export function consumeSeedRequest(boardId: string): readonly SceneElement[] | null {
  const drawing = wanted.get(boardId) ?? null;
  wanted.delete(boardId);
  return drawing;
}
