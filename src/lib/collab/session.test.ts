import WebSocket from "ws";
import * as Y from "yjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSyncServer } from "../../../server/createServer.js";
import { joinRoom, type JoinOptions, type RoomSession } from "./session";

type Server = ReturnType<typeof createSyncServer>;
const servers: Server[] = [];
const sessions: RoomSession[] = [];

async function startServer(boards?: NonNullable<Parameters<typeof createSyncServer>[0]>["boards"]) {
  const server = createSyncServer({ host: "127.0.0.1", port: 0, boards });
  servers.push(server);
  const port = await server.listen();
  return `ws://127.0.0.1:${port}`;
}

/** A pretend network: a flag the test flips, and the page's "online" / "offline" announcements. */
function fakeNetwork(online = true) {
  const listeners = new Set<(online: boolean) => void>();
  return {
    online,
    isOnline() {
      return this.online;
    },
    subscribe(listener: (online: boolean) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    set(next: boolean) {
      this.online = next;
      listeners.forEach((listener) => listener(next));
    },
  };
}

function join(serverUrl: string, roomId: string, extra: Partial<JoinOptions> = {}) {
  const network = fakeNetwork();
  const session = joinRoom({
    roomId,
    serverUrl,
    identity: { name: "Ada", color: "#1971c2" },
    WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
    network,
    useBroadcastChannel: false,
    ...extra,
  });
  sessions.push(session);
  return { session, network };
}

async function until(check: () => boolean, what = "something to happen", timeoutMs = 4000) {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

afterEach(async () => {
  for (const session of sessions.splice(0)) session.leave();
  for (const server of servers.splice(0)) await server.close();
});

describe("joinRoom", () => {
  it("connects and shares the document with the others in the room", async () => {
    const url = await startServer();
    const a = join(url, "room-session-01");
    const b = join(url, "room-session-01");
    await until(() => a.session.getStatus() === "connected", "a to connect");
    a.session.doc.getMap("m").set("hello", "world");
    await until(() => b.session.doc.getMap("m").get("hello") === "world", "b to see it");
  });

  it("starts as connecting and says when it is connected", async () => {
    const url = await startServer();
    const { session } = join(url, "room-session-02");
    const seen: string[] = [];
    session.onStatus((status) => seen.push(status));
    expect(session.getStatus()).toBe("connecting");
    await until(() => session.getStatus() === "connected", "to connect");
    expect(seen).toContain("connected");
  });

  it("uses the document it is given (a board that was already there is shared)", async () => {
    const url = await startServer();
    const doc = new Y.Doc();
    doc.getMap("m").set("already", "here");
    const a = join(url, "room-session-03", { doc });
    expect(a.session.doc).toBe(doc);
    const b = join(url, "room-session-03");
    await until(() => b.session.doc.getMap("m").get("already") === "here", "b to get the board");
  });

  describe("the people in the room", () => {
    it("shows the other person's name, colour and cursor, and follows the cursor", async () => {
      const url = await startServer();
      const a = join(url, "room-session-04");
      const b = join(url, "room-session-04", { identity: { name: "Grace", color: "#2f9e44" } });
      a.session.setCursor({ x: 10, y: 20 });
      await until(() => b.session.getPeers().length === 1, "b to see a");
      expect(b.session.getPeers()[0]).toMatchObject({
        name: "Ada",
        color: "#1971c2",
        cursor: { x: 10, y: 20 },
      });
      a.session.setCursor({ x: 99, y: 5 });
      await until(() => b.session.getPeers()[0]?.cursor?.x === 99, "the cursor to move");
      a.session.setCursor(null);
      await until(() => b.session.getPeers()[0]?.cursor === null, "the cursor to go away");
    });

    it("does not list yourself", async () => {
      const url = await startServer();
      const a = join(url, "room-session-05");
      await until(() => a.session.getStatus() === "connected", "to connect");
      expect(a.session.getPeers()).toEqual([]);
    });

    it("tells you when somebody comes and goes", async () => {
      const url = await startServer();
      const a = join(url, "room-session-06");
      const counts: number[] = [];
      a.session.onPeers((peers) => counts.push(peers.length));
      const b = join(url, "room-session-06", { identity: { name: "Grace", color: "#2f9e44" } });
      await until(() => a.session.getPeers().length === 1, "grace to appear");
      b.session.leave();
      await until(() => a.session.getPeers().length === 0, "grace to go");
      expect(counts).toContain(1);
      expect(counts.at(-1)).toBe(0);
    });

    it("shows a new name when somebody renames themselves", async () => {
      const url = await startServer();
      const a = join(url, "room-session-07");
      const b = join(url, "room-session-07", { identity: { name: "Grace", color: "#2f9e44" } });
      await until(() => a.session.getPeers().length === 1, "grace to appear");
      b.session.setIdentity({ name: "Admiral Grace", color: "#9c36b5" });
      await until(() => a.session.getPeers()[0]?.name === "Admiral Grace", "the new name");
      expect(a.session.getPeers()[0].color).toBe("#9c36b5");
    });
  });

  describe("without a network", () => {
    it("says offline, stops trying, and sends what was drawn once the network is back", async () => {
      const url = await startServer();
      const a = join(url, "room-session-08");
      const b = join(url, "room-session-08");
      await until(() => a.session.getStatus() === "connected", "a to connect");
      await until(() => b.session.getStatus() === "connected", "b to connect");

      a.network.set(false);
      expect(a.session.getStatus()).toBe("offline");
      a.session.doc.getMap("m").set("drawn-offline", true);
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(b.session.doc.getMap("m").get("drawn-offline")).toBeUndefined();

      a.network.set(true);
      await until(() => a.session.getStatus() === "connected", "a to reconnect");
      await until(() => b.session.doc.getMap("m").get("drawn-offline") === true, "b to get it");
    });

    it("says reconnecting when the server goes away while the network is fine", async () => {
      const url = await startServer();
      const { session } = join(url, "room-session-09");
      await until(() => session.getStatus() === "connected", "to connect");
      await servers[0].close();
      await until(() => session.getStatus() === "reconnecting", "to notice");
    });
  });

  describe("the copy kept in the browser", () => {
    it("is opened for the room and let go of when you leave", async () => {
      const url = await startServer();
      const destroy = vi.fn();
      const open = vi.fn(() => ({ destroy, whenSynced: Promise.resolve() }));
      const { session } = join(url, "room-session-10", { persistence: open });
      expect(open).toHaveBeenCalledWith("room-session-10", session.doc);
      await session.whenReady();
      session.leave();
      expect(destroy).toHaveBeenCalledTimes(1);
    });

    it("is optional", async () => {
      const url = await startServer();
      const { session } = join(url, "room-session-11", { persistence: null });
      await expect(session.whenReady()).resolves.toBeUndefined();
    });
  });

  describe("a saved board", () => {
    const BOARD_ROOM = "board-3f2b8c1e-5a4d-4c3b-9e2f-1a2b3c4d5e6f";
    const boards = {
      authorize: async (_board: string, token: string) =>
        token === "good-token" ? { userId: "ada", role: "editor" } : null,
      roleOf: async () => "editor",
      load: async () => null,
      save: async () => {},
    };

    it("sends the login with the connection, and connects when the server accepts it", async () => {
      const url = await startServer(boards);
      const { session } = join(url, BOARD_ROOM, { authToken: "good-token" });
      await until(() => session.getStatus() === "connected", "to connect");
    });

    it("does not get in with a login the server does not accept", async () => {
      const url = await startServer(boards);
      const { session } = join(url, BOARD_ROOM, { authToken: "wrong" });
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(session.getStatus()).not.toBe("connected");
    });

    it("can be given a fresh login for the next connection (the old one expired)", async () => {
      const url = await startServer(boards);
      const { session } = join(url, BOARD_ROOM, { authToken: "expired" });
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(session.getStatus()).not.toBe("connected");
      session.setAuthToken("good-token");
      await until(() => session.getStatus() === "connected", "to connect with the new login");
    });
  });

  it("stops everything when you leave, and leaving twice is fine", async () => {
    const url = await startServer();
    const { session } = join(url, "room-session-12");
    await until(() => session.getStatus() === "connected", "to connect");
    session.leave();
    session.leave();
    expect(session.getStatus()).not.toBe("connected");
  });
});
