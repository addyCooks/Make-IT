import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { createSyncServer } from "./createServer.js";

type Server = ReturnType<typeof createSyncServer>;

const servers: Server[] = [];
const providers: WebsocketProvider[] = [];

async function startServer(options: Parameters<typeof createSyncServer>[0] = {}) {
  const server = createSyncServer({ host: "127.0.0.1", port: 0, ...options });
  servers.push(server);
  const port = await server.listen();
  return { server, port, url: `ws://127.0.0.1:${port}` };
}

/** A person's copy of a room: a document connected to the server (no browser tabs involved). */
function join(url: string, room: string, doc = new Y.Doc()) {
  const provider = new WebsocketProvider(url, room, doc, {
    WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
    disableBc: true,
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

afterEach(async () => {
  for (const provider of providers.splice(0)) provider.destroy();
  for (const server of servers.splice(0)) await server.close();
});

describe("the sync server", () => {
  it("answers a health check, so a host can tell it is running", async () => {
    const { port } = await startServer();
    const response = await fetch(`http://127.0.0.1:${port}/health`);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
  });

  it("passes changes between people in the same room, both ways", async () => {
    const { url } = await startServer();
    const a = join(url, "room-abcdef12");
    const b = join(url, "room-abcdef12");
    a.doc.getMap("m").set("from-a", 1);
    await until(() => b.doc.getMap("m").get("from-a") === 1, "b to see a's change");
    b.doc.getMap("m").set("from-b", 2);
    await until(() => a.doc.getMap("m").get("from-b") === 2, "a to see b's change");
  });

  it("gives somebody who joins later everything that was already drawn", async () => {
    const { url } = await startServer();
    const a = join(url, "room-late-join");
    a.doc.getMap("m").set("early", "yes");
    await until(() => a.provider.synced, "a to sync");
    const b = join(url, "room-late-join");
    await until(() => b.doc.getMap("m").get("early") === "yes", "b to get the old state");
  });

  it("keeps rooms apart", async () => {
    const { url } = await startServer();
    const a = join(url, "room-one-aaaa");
    const b = join(url, "room-two-bbbb");
    a.doc.getMap("m").set("secret", "one");
    await until(() => a.provider.synced && b.provider.synced, "both to sync");
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(b.doc.getMap("m").get("secret")).toBeUndefined();
  });

  it("shares who is there (names, cursors) and forgets a person when they leave", async () => {
    const { url } = await startServer();
    const a = join(url, "room-presence1");
    const b = join(url, "room-presence1");
    a.provider.awareness.setLocalStateField("user", { name: "Ada" });
    await until(
      () => [...b.provider.awareness.getStates().values()].some((s) => s.user?.name === "Ada"),
      "b to see ada",
    );
    a.provider.destroy();
    await until(
      () => ![...b.provider.awareness.getStates().values()].some((s) => s.user?.name === "Ada"),
      "ada to disappear",
    );
  });

  it("merges changes made at the same time", async () => {
    const { url } = await startServer();
    const a = join(url, "room-parallel1");
    const b = join(url, "room-parallel1");
    await until(() => a.provider.synced && b.provider.synced, "both to sync");
    a.doc.getMap("m").set("x", "from-a");
    b.doc.getMap("m").set("y", "from-b");
    await until(
      () => a.doc.getMap("m").get("y") === "from-b" && b.doc.getMap("m").get("x") === "from-a",
      "both changes to arrive",
    );
  });

  describe("who may connect", () => {
    async function connectRaw(url: string) {
      const socket = new WebSocket(url);
      return new Promise<{ opened: boolean; code?: number }>((resolve) => {
        socket.on("open", () => resolve({ opened: true }));
        socket.on("unexpected-response", (_request, response) =>
          resolve({ opened: false, code: response.statusCode }),
        );
        socket.on("error", () => resolve({ opened: false }));
      });
    }

    it("refuses a room name that is too short or has odd characters", async () => {
      const { url } = await startServer();
      for (const name of ["a", "../../etc", "room with spaces", "x".repeat(200)]) {
        const result = await connectRaw(`${url}/${encodeURIComponent(name)}`);
        expect(result.opened).toBe(false);
      }
      expect((await connectRaw(`${url}/room-fine-name1`)).opened).toBe(true);
    });

    it("refuses a page from a site that is not on the list, when there is a list", async () => {
      const { url } = await startServer({ allowedOrigins: ["https://rea.example"] });
      const bad = new WebSocket(`${url}/room-origin-test`, {
        headers: { Origin: "https://evil.example" },
      });
      const good = new WebSocket(`${url}/room-origin-test`, {
        headers: { Origin: "https://rea.example" },
      });
      const outcome = (socket: WebSocket) =>
        new Promise<boolean>((resolve) => {
          socket.on("open", () => resolve(true));
          socket.on("unexpected-response", () => resolve(false));
          socket.on("error", () => resolve(false));
        });
      expect(await outcome(bad)).toBe(false);
      expect(await outcome(good)).toBe(true);
      good.close();
    });

    it("accepts any site when there is no list (local development)", async () => {
      const { url } = await startServer();
      const socket = new WebSocket(`${url}/room-no-list-ok`, {
        headers: { Origin: "http://localhost:3000" },
      });
      expect(
        await new Promise<boolean>((resolve) => {
          socket.on("open", () => resolve(true));
          socket.on("error", () => resolve(false));
        }),
      ).toBe(true);
      socket.close();
    });
  });

  describe("rooms that nobody is in", () => {
    it("are forgotten after a while, and come back from the people who still have the board", async () => {
      const { server, url } = await startServer({ idleRoomMs: 60 });
      const a = join(url, "room-idle-test1");
      a.doc.getMap("m").set("kept", "on a's computer");
      await until(() => a.provider.synced && server.roomCount() === 1, "the room to exist");
      const copy = new Y.Doc();
      Y.applyUpdate(copy, Y.encodeStateAsUpdate(a.doc));

      a.provider.destroy();
      await until(() => server.roomCount() === 0, "the empty room to be dropped");

      // somebody who kept the board comes back, then somebody new asks for it
      const back = join(url, "room-idle-test1", copy);
      await until(() => back.provider.synced, "the returning person to sync");
      const fresh = join(url, "room-idle-test1");
      await until(
        () => fresh.doc.getMap("m").get("kept") === "on a's computer",
        "the board to return",
      );
    });

    it("stay while somebody is in them", async () => {
      const { server, url } = await startServer({ idleRoomMs: 40 });
      join(url, "room-stays-open");
      await until(() => server.roomCount() === 1, "the room to exist");
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(server.roomCount()).toBe(1);
    });
  });

  it("turns away the person who would be one too many for a room", async () => {
    const { url } = await startServer({ maxConnectionsPerRoom: 2 });
    const open = (name: string) => {
      const socket = new WebSocket(`${url}/${name}`);
      return new Promise<{ socket: WebSocket; closedWith: Promise<number> }>((resolve) => {
        const closedWith = new Promise<number>((done) => socket.on("close", (code) => done(code)));
        socket.on("open", () => resolve({ socket, closedWith }));
      });
    };
    const first = await open("room-crowded-1");
    const second = await open("room-crowded-1");
    const third = await open("room-crowded-1");
    expect(await third.closedWith).toBe(1013);
    first.socket.close();
    second.socket.close();
  });

  it("drops a connection that sends something that is not the protocol, and keeps running", async () => {
    const { url } = await startServer();
    const rude = new WebSocket(`${url}/room-rude-client1`);
    await new Promise((resolve) => rude.on("open", resolve));
    const closed = new Promise<number>((resolve) => rude.on("close", (code) => resolve(code)));
    rude.send(new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 1]));
    expect(await closed).toBe(1003);

    const a = join(url, "room-rude-client1");
    const b = join(url, "room-rude-client1");
    a.doc.getMap("m").set("still", "works");
    await until(() => b.doc.getMap("m").get("still") === "works", "the room to keep working");
  });

  it("closes every connection when it is shut down", async () => {
    const { server, url } = await startServer();
    const a = join(url, "room-shutdown-1");
    await until(() => a.provider.wsconnected, "a to connect");
    await server.close();
    await until(() => !a.provider.wsconnected, "a to be disconnected");
  });
});
