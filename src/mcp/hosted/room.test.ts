import { afterEach, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { getSceneDoc, readScene, writeScene } from "@/lib/collab/sceneDoc";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { createSyncServer } from "../../../server/createServer.js";
import { ToolError } from "../errors";
import { editBoardElements, readBoardElements, type RoomAccess } from "./room";

// These tests start the real sync server (the one that runs on Render) with a pretend board service, and talk to it
// the way the hosted MCP endpoint will: a headless Yjs client with the person's login.

type Role = "owner" | "editor" | "viewer";
const BOARD = "3f2b8c1e-5a4d-4c3b-9e2f-1a2b3c4d5e6f";
const SITE = "https://site.test";

function pretendBoards() {
  const tokens = new Map<string, string>();
  const roles = new Map<string, Role>();
  const saved = new Map<string, Uint8Array>();
  const saves: Uint8Array[] = [];
  const state = { loadDelayMs: 0 };
  return {
    saved,
    saves,
    state,
    person(name: string, role: Role | null) {
      tokens.set(`token-${name}`, name);
      if (role) roles.set(`${BOARD}:${name}`, role);
      return `token-${name}`;
    },
    authorize: async (board: string, token: string) => {
      const userId = tokens.get(token);
      return userId ? { userId, role: roles.get(`${board}:${userId}`) ?? null } : null;
    },
    roleOf: async (board: string, userId: string) => roles.get(`${board}:${userId}`) ?? null,
    load: async (board: string) => {
      if (state.loadDelayMs > 0) await new Promise((done) => setTimeout(done, state.loadDelayMs));
      return saved.get(board) ?? null;
    },
    save: async (board: string, update: Uint8Array) => {
      saves.push(update);
      saved.set(board, update);
    },
  };
}

const servers: Array<ReturnType<typeof createSyncServer>> = [];
const providers: WebsocketProvider[] = [];
afterEach(async () => {
  providers.splice(0).forEach((provider) => provider.destroy());
  await Promise.all(servers.splice(0).map((server) => server.close?.()));
});

async function start(boards = pretendBoards()) {
  const server = createSyncServer({
    host: "127.0.0.1",
    port: 0,
    boards,
    allowedOrigins: [SITE],
    saveDebounceMs: 30,
    saveMaxWaitMs: 200,
    recheckMs: 40,
    idleRoomMs: 80,
  });
  servers.push(server);
  const port = await server.listen();
  const url = `ws://127.0.0.1:${port}`;
  const access = (token: string, over: Partial<RoomAccess> = {}): RoomAccess => ({
    syncUrl: url,
    siteOrigin: SITE,
    boardId: BOARD,
    token,
    timeoutMs: 5000,
    ...over,
  });
  return { boards, url, access };
}

const box = (id: string, x = 0) =>
  createElement("rectangle", { id, x, y: 0, width: 100, height: 60 });
const ids = (elements: readonly SceneElement[]) => elements.map((element) => element.id);

/** What is saved for the board right now, read back the way the sync server will read it. */
function savedElements(boards: ReturnType<typeof pretendBoards>): SceneElement[] {
  const doc = new Y.Doc();
  const update = boards.saved.get(BOARD);
  if (update) Y.applyUpdate(doc, update);
  return readScene(getSceneDoc(doc));
}

const refused = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};

describe("readBoardElements", () => {
  it("reads a board that has nothing on it yet", async () => {
    const { boards, access } = await start();
    expect(await readBoardElements(access(boards.person("ann", "owner")))).toEqual([]);
  });

  it("reads the saved drawing of a board", async () => {
    const boards = pretendBoards();
    const seed = new Y.Doc();
    writeScene(getSceneDoc(seed), [], [box("a"), box("b", 200)]);
    boards.saved.set(BOARD, Y.encodeStateAsUpdate(seed));
    const { access } = await start(boards);
    expect(ids(await readBoardElements(access(boards.person("ann", "viewer"))))).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("editBoardElements", () => {
  it("changes the board, hands back what the change worked out, and the board is saved", async () => {
    const { boards, access } = await start();
    const token = boards.person("ann", "owner");
    const answer = await editBoardElements(access(token), (previous) => ({
      elements: [...previous, box("a")],
      result: `had ${previous.length}`,
    }));
    expect(answer).toBe("had 0");
    await vi.waitFor(() => expect(ids(savedElements(boards))).toEqual(["a"]));
    expect(ids(await readBoardElements(access(token)))).toEqual(["a"]);
  });

  it("works on what is already there, and removes elements", async () => {
    const { boards, access } = await start();
    const token = boards.person("ann", "owner");
    await editBoardElements(access(token), () => ({
      elements: [box("a"), box("b", 200)],
      result: null,
    }));
    await editBoardElements(access(token), (previous) => ({
      elements: previous.filter((element) => element.id !== "a"),
      result: null,
    }));
    await vi.waitFor(() => expect(ids(savedElements(boards))).toEqual(["b"]));
  });

  it("touches nothing when the change gives the very same list back", async () => {
    const { boards, access } = await start();
    const token = boards.person("ann", "owner");
    await editBoardElements(access(token), (previous) => ({ elements: previous, result: null }));
    await new Promise((done) => setTimeout(done, 150));
    expect(boards.saves).toHaveLength(0);
  });

  it("is seen at once by somebody who has the board open", async () => {
    const { boards, url, access } = await start();
    const watcherDoc = new Y.Doc();
    const provider = new WebsocketProvider(url, `board-${BOARD}`, watcherDoc, {
      WebSocketPolyfill: class extends WebSocket {
        constructor(address: string | URL, protocols?: string | string[]) {
          super(address, protocols, { headers: { Origin: SITE } });
        }
      } as unknown as typeof globalThis.WebSocket,
      disableBc: true,
      params: { token: boards.person("wanda", "viewer") },
    });
    providers.push(provider);
    await vi.waitFor(() => expect(provider.synced).toBe(true));
    await editBoardElements(access(boards.person("ann", "editor")), () => ({
      elements: [box("live")],
      result: null,
    }));
    await vi.waitFor(() => expect(ids(readScene(getSceneDoc(watcherDoc)))).toEqual(["live"]));
  });

  it("keeps both changes when two people change the board at the same time", async () => {
    const { boards, access } = await start();
    const first = boards.person("ann", "owner");
    const second = boards.person("bob", "editor");
    await Promise.all([
      editBoardElements(access(first), (previous) => ({
        elements: [...previous, box("from-ann")],
        result: null,
      })),
      editBoardElements(access(second), (previous) => ({
        elements: [...previous, box("from-bob", 200)],
        result: null,
      })),
    ]);
    await vi.waitFor(() =>
      expect(ids(savedElements(boards)).sort()).toEqual(["from-ann", "from-bob"]),
    );
  });

  it("does not change a board for a viewer: the server drops the change", async () => {
    const { boards, access } = await start();
    await editBoardElements(access(boards.person("ann", "owner")), () => ({
      elements: [box("keep")],
      result: null,
    }));
    await vi.waitFor(() => expect(ids(savedElements(boards))).toEqual(["keep"]));
    await editBoardElements(access(boards.person("vic", "viewer")), () => ({
      elements: [box("keep"), box("sneaky", 300)],
      result: null,
    }));
    await new Promise((done) => setTimeout(done, 200));
    expect(ids(savedElements(boards))).toEqual(["keep"]);
  });
});

describe("when the board can not be opened", () => {
  it("says so for a login the server does not know, and for somebody who is not on the board", async () => {
    const { boards, access } = await start();
    expect(await refused(readBoardElements(access("not-a-login")))).toMatch(/refused|access|sign/i);
    expect(await refused(readBoardElements(access(boards.person("eve", null))))).toMatch(
      /refused|access|sign/i,
    );
  });

  it("says so when the website's address is not one the server accepts", async () => {
    const { boards, access } = await start();
    const token = boards.person("ann", "owner");
    expect(
      await refused(readBoardElements(access(token, { siteOrigin: "https://evil.test" }))),
    ).toMatch(/refused|access/i);
  });

  it("says so when the sync server can not be reached", async () => {
    const { access } = await start();
    const message = await refused(
      readBoardElements(access("t", { syncUrl: "ws://127.0.0.1:1", timeoutMs: 3000 })),
    );
    expect(message).toMatch(/sync server/i);
  });

  it("gives up with a plain message when the server does not answer in time", async () => {
    const boards = pretendBoards();
    boards.state.loadDelayMs = 1500;
    const { access } = await start(boards);
    const message = await refused(
      readBoardElements(access(boards.person("ann", "owner"), { timeoutMs: 300 })),
    );
    expect(message).toMatch(/did not answer in time|waking up/i);
  });
});
