import { type BoardSummary } from "@/lib/boards/api";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { ToolError } from "../../errors";
import type { RoomAccess } from "../room";
import { createHostedBoards, type BoardsApiLike, type RoomsLike } from "../store";

// Pretend parts for the tests of the hosted code: a boards service and a sync server that keep everything in memory.

export const SHOP = "3f2b8c1e-5a4d-4c3b-9e2f-1a2b3c4d5e6f";
export const BLOG = "7a1d2c3b-4e5f-4a6b-8c9d-0e1f2a3b4c5d";
export const NOTES = "9b8a7c6d-5e4f-4b3a-8d2c-1f0e9d8c7b6a";

export const summary = (
  id: string,
  name: string,
  role: BoardSummary["role"] = "owner",
): BoardSummary => ({
  id,
  ownerId: "user-1",
  name,
  thumbnail: null,
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-02T10:00:00Z",
  role,
});
export const box = (id: string) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 100, height: 60 });

/** A pretend boards service and a pretend sync server, in memory. */
export function pretend(boards: BoardSummary[]) {
  const drawings = new Map<string, SceneElement[]>([[SHOP, [box("a")]]]);
  const state = { next: 0, failFill: false };
  const calls: Array<{ kind: "read" | "edit"; access: RoomAccess }> = [];
  const api: BoardsApiLike = {
    listBoards: async () => boards,
    createBoard: async (name) => {
      const created = summary(`00000000-0000-4000-8000-00000000000${++state.next}`, name);
      boards.push(created);
      drawings.set(created.id, []);
      return created;
    },
  };
  const rooms: RoomsLike = {
    read: async (access) => {
      calls.push({ kind: "read", access });
      return [...(drawings.get(access.boardId) ?? [])];
    },
    edit: async (access, compute) => {
      calls.push({ kind: "edit", access });
      if (state.failFill) throw new ToolError("the sync server is asleep");
      const { elements, result } = compute([...(drawings.get(access.boardId) ?? [])]);
      drawings.set(access.boardId, [...elements]);
      return result;
    },
  };
  const config = {
    syncUrl: "wss://sync.test",
    siteOrigin: "https://site.test",
    siteUrl: "https://site.test/",
    timeoutMs: 1234,
  };
  return {
    boards,
    drawings,
    calls,
    state,
    store: createHostedBoards({ config, token: "the-token", api, rooms }),
  };
}
