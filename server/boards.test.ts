import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { createSyncServer } from "./createServer.js";

type Role = "owner" | "editor" | "viewer";

const BOARD = "3f2b8c1e-5a4d-4c3b-9e2f-1a2b3c4d5e6f";
const ROOM = `board-${BOARD}`;

/** A pretend board service (what Supabase is in real life): people, their roles, the saved drawing. */
function fakeBoards() {
  const tokens = new Map<string, string>(); // login token -> person
  const roles = new Map<string, Role>(); // "board:person" -> role
  const saved = new Map<string, Uint8Array>();
  const saves: Array<{ board: string; update: Uint8Array }> = [];
  const state = { failLoad: false, loads: 0 };
  const key = (board: string, user: string) => `${board}:${user}`;
  return {
    tokens,
    roles,
    saved,
    saves,
    state,
    person(name: string, role: Role | null, board = BOARD) {
      tokens.set(`token-${name}`, name);
      if (role) roles.set(key(board, name), role);
      return `token-${name}`;
    },
    authorize: async (board: string, token: string) => {
      const userId = tokens.get(token);
      if (!userId) return null;
      return { userId, role: roles.get(key(board, userId)) ?? null }; // a known login, maybe not on this board
    },
    roleOf: async (board: string, userId: string) => roles.get(key(board, userId)) ?? null,
    load: async (board: string) => {
      state.loads++;
      if (state.failLoad) throw new Error("the database is down");
      return saved.get(board) ?? null;
    },
    save: async (board: string, update: Uint8Array) => {
      saves.push({ board, update });
      saved.set(board, update);
    },
  };
}

const servers: Array<ReturnType<typeof createSyncServer>> = [];
const providers: WebsocketProvider[] = [];

async function startServer(boards: ReturnType<typeof fakeBoards> | undefined, extra = {}) {
  const server = createSyncServer({
    host: "127.0.0.1",
    port: 0,
    boards,
    saveDebounceMs: 30,
    saveMaxWaitMs: 200,
    recheckMs: 40,
    idleRoomMs: 80,
    ...extra,
  });
  servers.push(server);
  const port = await server.listen();
  return { server, url: `ws://127.0.0.1:${port}`, port };
}

function join(url: string, room: string, token: string | null, doc = new Y.Doc()) {
  const provider = new WebsocketProvider(url, room, doc, {
    WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
    disableBc: true,
    params: token ? { token } : {},
  });
  providers.push(provider);
  return { doc, provider };
}

async function until(check: () => boolean, what = "something to happen", timeoutMs = 4000) {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tries to connect without any sync code, to see how the server answers. */
function connectRaw(url: string) {
  return new Promise<{ opened: boolean; status?: number; closeCode?: number }>((resolve) => {
    const socket = new WebSocket(url);
    socket.on("open", () => {
      socket.on("close", (code) => resolve({ opened: true, closeCode: code }));
      setTimeout(() => {
        socket.close();
        resolve({ opened: true });
      }, 150);
    });
    socket.on("unexpected-response", (_request, response) =>
      resolve({ opened: false, status: response.statusCode }),
    );
    socket.on("error", () => resolve({ opened: false }));
  });
}

afterEach(async () => {
  for (const provider of providers.splice(0)) provider.destroy();
  for (const server of servers.splice(0)) await server.close();
});

describe("who may open a saved board", () => {
  it("turns away somebody with no login", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const result = await connectRaw(`${url}/${ROOM}`);
    expect(result.opened).toBe(false);
    expect(result.status).toBe(401);
  });

  it("turns away a login the board service does not know", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    expect((await connectRaw(`${url}/${ROOM}?token=made-up`)).status).toBe(401);
  });

  it("turns away somebody who is not on the board", async () => {
    const boards = fakeBoards();
    const token = boards.person("stranger", null);
    const { url } = await startServer(boards);
    expect((await connectRaw(`${url}/${ROOM}?token=${token}`)).status).toBe(403);
  });

  it("lets owners, editors and viewers in", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    for (const role of ["owner", "editor", "viewer"] as const) {
      const token = boards.person(`as-${role}`, role);
      expect((await connectRaw(`${url}/${ROOM}?token=${token}`)).opened).toBe(true);
    }
  });

  it("refuses every saved board when the server has no board service (nothing is left open by mistake)", async () => {
    const { url } = await startServer(undefined);
    expect((await connectRaw(`${url}/${ROOM}?token=anything`)).opened).toBe(false);
  });

  it("does not let a quick room squat the name of a board", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    expect((await connectRaw(`${url}/board-not-a-real-id`)).opened).toBe(false);
    expect((await connectRaw(`${url}/board-3F2B8C1E-5A4D-4C3B-9E2F-1A2B3C4D5E6F`)).opened).toBe(
      false,
    );
  });

  it("keeps quick rooms working as before, with no login", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const a = join(url, "quick-room-abcd", null);
    const b = join(url, "quick-room-abcd", null);
    a.doc.getMap("m").set("x", 1);
    await until(() => b.doc.getMap("m").get("x") === 1, "the quick room to sync");
  });
});

describe("editing a saved board", () => {
  it("passes changes between the people on it, and a viewer sees them too", async () => {
    const boards = fakeBoards();
    const owner = join((await startServer(boards)).url, ROOM, boards.person("ada", "owner"));
    const url = `ws://127.0.0.1:${new URL(owner.provider.url.replace("ws:", "http:")).port}`;
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    const viewer = join(url, ROOM, boards.person("alan", "viewer"));
    owner.doc.getMap("m").set("from-owner", 1);
    editor.doc.getMap("m").set("from-editor", 2);
    await until(
      () =>
        viewer.doc.getMap("m").get("from-owner") === 1 &&
        viewer.doc.getMap("m").get("from-editor") === 2 &&
        owner.doc.getMap("m").get("from-editor") === 2,
      "everybody to see both changes",
    );
  });

  it("ignores everything a viewer tries to change, and does not pass it on", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    const viewer = join(url, ROOM, boards.person("alan", "viewer"));
    await until(() => editor.provider.synced && viewer.provider.synced, "both to sync");

    viewer.doc.getMap("m").set("sneaky", "edit");
    viewer.doc.getArray("order").push(["x"]);
    await pause(250);
    expect(editor.doc.getMap("m").get("sneaky")).toBeUndefined();

    // somebody who joins later does not get it either: the server's copy never had it
    const late = join(url, ROOM, boards.person("eve", "editor"));
    await until(() => late.provider.synced, "the late joiner to sync");
    expect(late.doc.getMap("m").get("sneaky")).toBeUndefined();
    expect(late.doc.getArray("order").length).toBe(0);
  });

  it("does not take a viewer's change into the saved board either", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const viewer = join(url, ROOM, boards.person("alan", "viewer"));
    await until(() => viewer.provider.synced, "the viewer to sync");
    viewer.doc.getMap("m").set("sneaky", "edit");
    await pause(300);
    expect(boards.saves).toHaveLength(0);
  });

  it("still shows a viewer's name and cursor to the others", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    const viewer = join(url, ROOM, boards.person("alan", "viewer"));
    viewer.provider.awareness.setLocalStateField("user", { name: "Alan" });
    await until(
      () =>
        [...editor.provider.awareness.getStates().values()].some((s) => s.user?.name === "Alan"),
      "the viewer to show up",
    );
  });
});

describe("saving the board", () => {
  it("starts from the saved drawing", async () => {
    const boards = fakeBoards();
    const seed = new Y.Doc();
    seed.getMap("m").set("seeded", "yes");
    boards.saved.set(BOARD, Y.encodeStateAsUpdate(seed));
    const { url } = await startServer(boards);
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => editor.doc.getMap("m").get("seeded") === "yes", "the saved board to arrive");
    const viewer = join(url, ROOM, boards.person("alan", "viewer"));
    await until(() => viewer.doc.getMap("m").get("seeded") === "yes", "the viewer to get it too");
    expect(boards.state.loads).toBe(1); // loaded once for the room, not once per person
  });

  it("saves what an editor draws, a moment after they stop", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => editor.provider.synced, "to sync");
    editor.doc.getMap("m").set("drawn", "a circle");
    await until(() => boards.saves.length > 0, "the board to be saved");
    const copy = new Y.Doc();
    Y.applyUpdate(copy, boards.saves.at(-1)!.update);
    expect(copy.getMap("m").get("drawn")).toBe("a circle");
    expect(boards.saves.at(-1)!.board).toBe(BOARD);
  });

  it("does not save when nothing was drawn (opening the board is not an edit)", async () => {
    const boards = fakeBoards();
    const seed = new Y.Doc();
    seed.getMap("m").set("seeded", "yes");
    boards.saved.set(BOARD, Y.encodeStateAsUpdate(seed));
    const { url } = await startServer(boards);
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => editor.doc.getMap("m").get("seeded") === "yes", "the board to arrive");
    await pause(300);
    expect(boards.saves).toHaveLength(0);
  });

  it("saves many quick changes as few saves", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => editor.provider.synced, "to sync");
    for (let i = 0; i < 30; i++) editor.doc.getMap("m").set(`k${i}`, i);
    await until(() => boards.saves.length > 0, "a save");
    await pause(200);
    expect(boards.saves.length).toBeLessThan(5);
    const copy = new Y.Doc();
    Y.applyUpdate(copy, boards.saves.at(-1)!.update);
    expect(copy.getMap("m").get("k29")).toBe(29);
  });

  it("opens nothing when the saved board can not be read, so an empty board is never saved over the real one", async () => {
    const boards = fakeBoards();
    boards.state.failLoad = true;
    const { url } = await startServer(boards);
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await pause(300);
    expect(editor.provider.synced).toBe(false);
    editor.doc.getMap("m").set("lost", true);
    await pause(300);
    expect(boards.saves).toHaveLength(0);
  });

  it("saves what is left when the last person goes and the room is forgotten", async () => {
    const boards = fakeBoards();
    const { server, url } = await startServer(boards, {
      saveDebounceMs: 5000,
      saveMaxWaitMs: 10_000,
    });
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => editor.provider.synced, "to sync");
    editor.doc.getMap("m").set("last-words", "saved on the way out");
    await pause(60);
    editor.provider.destroy();
    await until(() => server.roomCount() === 0, "the room to be forgotten");
    const copy = new Y.Doc();
    Y.applyUpdate(copy, boards.saves.at(-1)!.update);
    expect(copy.getMap("m").get("last-words")).toBe("saved on the way out");
  });

  it("saves what is left when the server is shut down", async () => {
    const boards = fakeBoards();
    const { server, url } = await startServer(boards, {
      saveDebounceMs: 5000,
      saveMaxWaitMs: 10_000,
    });
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => editor.provider.synced, "to sync");
    editor.doc.getMap("m").set("before-shutdown", 1);
    await pause(60);
    await server.close();
    const copy = new Y.Doc();
    Y.applyUpdate(copy, boards.saves.at(-1)!.update);
    expect(copy.getMap("m").get("before-shutdown")).toBe(1);
  });
});

describe("when somebody's role changes while they are on the board", () => {
  it("makes an editor who becomes a viewer read-only from then on", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const owner = join(url, ROOM, boards.person("ada", "owner"));
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => owner.provider.synced && editor.provider.synced, "both to sync");
    editor.doc.getMap("m").set("while-editor", 1);
    await until(() => owner.doc.getMap("m").get("while-editor") === 1, "the first change");

    boards.roles.set(`${BOARD}:grace`, "viewer");
    await pause(200); // longer than the re-check
    editor.doc.getMap("m").set("while-viewer", 2);
    await pause(250);
    expect(owner.doc.getMap("m").get("while-viewer")).toBeUndefined();
  });

  it("lets a viewer who becomes an editor draw", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const owner = join(url, ROOM, boards.person("ada", "owner"));
    const viewer = join(url, ROOM, boards.person("alan", "viewer"));
    await until(() => owner.provider.synced && viewer.provider.synced, "both to sync");
    boards.roles.set(`${BOARD}:alan`, "editor");
    await pause(200);
    viewer.doc.getMap("m").set("now-allowed", 1);
    await until(() => owner.doc.getMap("m").get("now-allowed") === 1, "the change to arrive");
  });

  it("disconnects somebody who was removed from the board", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const removed = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => removed.provider.wsconnected, "to connect");
    boards.roles.delete(`${BOARD}:grace`);
    await until(() => !removed.provider.wsconnected, "the removed person to be disconnected");
  });

  it("keeps people connected when the board service can not be reached for a moment", async () => {
    const boards = fakeBoards();
    const { url } = await startServer(boards);
    const editor = join(url, ROOM, boards.person("grace", "editor"));
    await until(() => editor.provider.wsconnected, "to connect");
    boards.roleOf = async () => {
      throw new Error("network down");
    };
    await pause(250);
    expect(editor.provider.wsconnected).toBe(true);
  });
});
