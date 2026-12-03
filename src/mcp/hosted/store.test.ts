import { describe, expect, it } from "vitest";
import { BoardsError, type BoardSummary } from "@/lib/boards/api";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { ToolError } from "../errors";
import type { RoomAccess } from "./room";
import { createHostedBoards, type BoardsApiLike, type RoomsLike } from "./store";

const SHOP = "3f2b8c1e-5a4d-4c3b-9e2f-1a2b3c4d5e6f";
const BLOG = "7a1d2c3b-4e5f-4a6b-8c9d-0e1f2a3b4c5d";
const NOTES = "9b8a7c6d-5e4f-4b3a-8d2c-1f0e9d8c7b6a";

const summary = (id: string, name: string, role: BoardSummary["role"] = "owner"): BoardSummary => ({
  id,
  ownerId: "user-1",
  name,
  thumbnail: null,
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-02T10:00:00Z",
  role,
});
const box = (id: string) => createElement("rectangle", { id, x: 0, y: 0, width: 100, height: 60 });

/** A pretend boards service and a pretend sync server, in memory. */
function pretend(boards: BoardSummary[]) {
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

const catalogue = () => [
  summary(SHOP, "Shop"),
  summary(BLOG, "Blog", "editor"),
  summary(NOTES, "Notes", "viewer"),
];
const refusal = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("list and find", () => {
  it("lists the boards the person is on, with their role", async () => {
    const { store } = pretend(catalogue());
    expect((await store.list()).map((b) => [b.name, b.role])).toEqual([
      ["Shop", "owner"],
      ["Blog", "editor"],
      ["Notes", "viewer"],
    ]);
  });

  it("finds a board by its id, or by its name (capital letters and extra spaces do not matter)", async () => {
    const { store } = pretend(catalogue());
    expect((await store.find(SHOP)).name).toBe("Shop");
    expect((await store.find("  blog ")).id).toBe(BLOG);
    expect((await store.find("NOTES")).id).toBe(NOTES);
  });

  it("says when there is no such board, suggests the closest name, and lists the boards", async () => {
    const { store } = pretend(catalogue());
    const message = await refusal(store.find("Shopp"));
    expect(message).toMatch(/No board called 'Shopp'/);
    expect(message).toMatch(/Did you mean 'Shop'\?/);
    expect(message).toMatch(/Your boards: Shop, Blog, Notes/);
  });

  it("says when several boards have the name, and gives their ids", async () => {
    const { store } = pretend([summary(SHOP, "Plan"), summary(BLOG, "plan")]);
    const message = await refusal(store.find("Plan"));
    expect(message).toMatch(/Several boards are called/);
    expect(message).toContain(SHOP);
    expect(message).toContain(BLOG);
  });

  it("says when the person has no boards at all", async () => {
    const { store } = pretend([]);
    expect(await refusal(store.find("Shop"))).toMatch(/You have no boards yet/);
  });

  it("turns a failure of the boards service into a plain message", async () => {
    const { store } = pretend([]);
    const failing = createHostedBoards({
      config: { syncUrl: "wss://s", siteOrigin: "https://s", siteUrl: "https://s" },
      token: "t",
      api: {
        listBoards: async () => {
          throw new BoardsError("not_signed_in", "Not signed in");
        },
        createBoard: async () => summary(SHOP, "x"),
      },
      rooms: { read: async () => [], edit: async () => undefined as never },
    });
    expect(await refusal(failing.list())).toMatch(/sign in/i);
    expect(store).toBeTruthy();
  });
});

describe("read", () => {
  it("gives the board and what is drawn on it, opening it with the person's own login", async () => {
    const { store, calls } = pretend(catalogue());
    const { board, elements } = await store.read("Shop");
    expect(board.id).toBe(SHOP);
    expect(elements.map((e) => e.id)).toEqual(["a"]);
    expect(calls[0].access).toEqual({
      syncUrl: "wss://sync.test",
      siteOrigin: "https://site.test",
      boardId: SHOP,
      token: "the-token",
      timeoutMs: 1234,
    });
  });
});

describe("edit", () => {
  it("lets an owner and an editor change a board, and hands back what the change worked out", async () => {
    const { store, drawings } = pretend(catalogue());
    const done = await store.edit("Shop", (previous) => ({
      elements: [...previous, box("b")],
      result: previous.length,
    }));
    expect(done.result).toBe(1);
    expect(done.board.name).toBe("Shop");
    expect(drawings.get(SHOP)?.map((e) => e.id)).toEqual(["a", "b"]);
    await store.edit("Blog", () => ({ elements: [box("z")], result: null }));
    expect(drawings.get(BLOG)?.map((e) => e.id)).toEqual(["z"]);
  });

  it("does not open the board for a viewer, and says what to do", async () => {
    const { store, calls } = pretend(catalogue());
    const message = await refusal(store.edit("Notes", () => ({ elements: [], result: null })));
    expect(message).toMatch(/view-only/);
    expect(message).toMatch(/owner/);
    expect(calls).toEqual([]);
  });

  it("passes on a refusal from the change itself", async () => {
    const { store } = pretend(catalogue());
    const message = await refusal(
      store.edit("Shop", () => {
        throw new ToolError("no such node");
      }),
    );
    expect(message).toBe("no such node");
  });
});

describe("create", () => {
  it("makes a saved board, draws on it, and gives it back", async () => {
    const { store, drawings, boards } = pretend(catalogue());
    const board = await store.create("  New   plan ", [box("n")]);
    expect(board.name).toBe("New plan");
    expect(board.role).toBe("owner");
    expect(boards.map((b) => b.name)).toContain("New plan");
    expect(drawings.get(board.id)?.map((e) => e.id)).toEqual(["n"]);
  });

  it("refuses a name that is empty or too long, and one the person already has", async () => {
    const { store, boards } = pretend(catalogue());
    expect(await refusal(store.create("   ", []))).toMatch(/name/i);
    expect(await refusal(store.create("x".repeat(101), []))).toMatch(/name/i);
    expect(await refusal(store.create("shop", []))).toMatch(/already have a board called 'Shop'/);
    expect(boards).toHaveLength(3);
  });

  it("says so when the board was made but could not be drawn on", async () => {
    const { store, state } = pretend(catalogue());
    state.failFill = true;
    const message = await refusal(store.create("Plan", [box("n")]));
    expect(message).toMatch(/'Plan' was created/);
    expect(message).toMatch(/asleep/);
  });
});

describe("link", () => {
  it("is the address of the board on the website", async () => {
    const { store } = pretend(catalogue());
    expect(store.link(summary(SHOP, "Shop"))).toBe(`https://site.test/boards/${SHOP}`);
  });
});
