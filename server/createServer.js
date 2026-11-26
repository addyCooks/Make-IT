import http from "node:http";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { WebSocketServer } from "ws";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";

// The two kinds of message y-websocket clients send (the same numbers as in the y-websocket protocol).
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

/** A room is named in the address, like ws://host/<room>. Long random names are what keep rooms private. */
const ROOM_NAME = /^[A-Za-z0-9_-]{8,64}$/;

const PING_EVERY_MS = 30_000;

/**
 * @typedef {object} SyncServerOptions
 * @property {string} [host]  Which address to listen on. Default "0.0.0.0".
 * @property {number} [port]  Default 1234; 0 picks a free port.
 * @property {string[]} [allowedOrigins]  Websites allowed to connect (their "Origin"). Empty or missing: any.
 * @property {number} [idleRoomMs]  How long an empty room is kept before it is forgotten. Default 10 minutes.
 * @property {number} [maxPayload]  Biggest message accepted, in bytes. Default 16 MB.
 * @property {number} [maxConnectionsPerRoom]  Default 100.
 */

/**
 * One room: the shared document, who is where (awareness), and the connections.
 * Nothing is saved on the server. People keep their own copy of the board (in their browser) and hand
 * it back when they connect, so a room that was forgotten comes back with the first person who returns.
 */
function createRoom(name, onEmpty, idleRoomMs) {
  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null); // the server itself is nobody
  /** @type {Map<import("ws").WebSocket, Set<number>>} connection -> the awareness ids it controls */
  const connections = new Map();
  /** @type {ReturnType<typeof setTimeout> | null} */
  let idleTimer = null;

  const send = (socket, message) => {
    if (socket.readyState !== socket.OPEN) return;
    socket.send(message, (error) => {
      if (error) socket.terminate();
    });
  };

  doc.on("update", (update, origin) => {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    const message = encoding.toUint8Array(encoder);
    for (const socket of connections.keys()) if (socket !== origin) send(socket, message);
  });

  awareness.on("update", ({ added, updated, removed }, origin) => {
    const owned = origin && connections.get(origin);
    if (owned) {
      added.forEach((id) => owned.add(id));
      removed.forEach((id) => owned.delete(id));
    }
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(awareness, [...added, ...updated, ...removed]),
    );
    const message = encoding.toUint8Array(encoder);
    for (const socket of connections.keys()) send(socket, message);
  });

  const startIdleTimer = () => {
    idleTimer = setTimeout(() => {
      if (connections.size === 0) onEmpty(name);
    }, idleRoomMs);
    idleTimer.unref?.();
  };

  return {
    get size() {
      return connections.size;
    },
    /** Takes a new connection into the room. */
    join(socket) {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
      connections.set(socket, new Set());

      socket.on("message", (data) => {
        try {
          const decoder = decoding.createDecoder(new Uint8Array(data));
          const type = decoding.readVarUint(decoder);
          if (type === MESSAGE_SYNC) {
            const encoder = encoding.createEncoder();
            encoding.writeVarUint(encoder, MESSAGE_SYNC);
            syncProtocol.readSyncMessage(decoder, encoder, doc, socket);
            if (encoding.length(encoder) > 1) send(socket, encoding.toUint8Array(encoder));
          } else if (type === MESSAGE_AWARENESS) {
            awarenessProtocol.applyAwarenessUpdate(
              awareness,
              decoding.readVarUint8Array(decoder),
              socket,
            );
          }
        } catch {
          socket.close(1003, "message not understood"); // somebody sent something that is not this protocol
        }
      });

      socket.on("close", () => {
        const owned = connections.get(socket);
        connections.delete(socket);
        if (owned && owned.size > 0) {
          awarenessProtocol.removeAwarenessStates(awareness, [...owned], null);
        }
        if (connections.size === 0) startIdleTimer();
      });

      // say hello the way y-websocket does: ask for what the person has, and tell who is here
      const hello = encoding.createEncoder();
      encoding.writeVarUint(hello, MESSAGE_SYNC);
      syncProtocol.writeSyncStep1(hello, doc);
      send(socket, encoding.toUint8Array(hello));
      const states = [...awareness.getStates().keys()];
      if (states.length > 0) {
        const who = encoding.createEncoder();
        encoding.writeVarUint(who, MESSAGE_AWARENESS);
        encoding.writeVarUint8Array(
          who,
          awarenessProtocol.encodeAwarenessUpdate(awareness, states),
        );
        send(socket, encoding.toUint8Array(who));
      }
    },
    destroy() {
      if (idleTimer) clearTimeout(idleTimer);
      awareness.destroy();
      doc.destroy();
    },
  };
}

/**
 * The sync server: a small HTTP server whose WebSocket upgrades are boards being edited together.
 * @param {SyncServerOptions} [options]
 */
export function createSyncServer(options = {}) {
  const {
    host = "0.0.0.0",
    port = 1234,
    allowedOrigins = [],
    idleRoomMs = 10 * 60 * 1000,
    maxPayload = 16 * 1024 * 1024,
    maxConnectionsPerRoom = 100,
  } = options;

  /** @type {Map<string, ReturnType<typeof createRoom>>} */
  const rooms = new Map();

  const server = http.createServer((request, response) => {
    const path = (request.url ?? "/").split("?")[0];
    if (path === "/health" || path === "/") {
      response.writeHead(200, { "Content-Type": "text/plain" });
      response.end("ok");
    } else {
      response.writeHead(404, { "Content-Type": "text/plain" });
      response.end("not found");
    }
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload });

  const roomFor = (name) => {
    let room = rooms.get(name);
    if (!room) {
      room = createRoom(
        name,
        (emptyName) => {
          rooms.get(emptyName)?.destroy();
          rooms.delete(emptyName);
        },
        idleRoomMs,
      );
      rooms.set(name, room);
    }
    return room;
  };

  const refuse = (socket, status, text) => {
    socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.destroy();
  };

  server.on("upgrade", (request, socket, head) => {
    if (allowedOrigins.length > 0 && !allowedOrigins.includes(request.headers.origin ?? "")) {
      refuse(socket, 403, "Forbidden");
      return;
    }
    let name = "";
    try {
      name = decodeURIComponent((request.url ?? "").split("?")[0].slice(1));
    } catch {
      /* a broken address: the name stays empty and is refused below */
    }
    if (!ROOM_NAME.test(name)) {
      refuse(socket, 400, "Bad Request");
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      const room = roomFor(name);
      if (room.size >= maxConnectionsPerRoom) {
        ws.close(1013, "this room is full");
        return;
      }
      ws.isAlive = true;
      ws.on("pong", () => {
        ws.isAlive = true;
      });
      room.join(ws);
    });
  });

  // find connections that went away without saying goodbye
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, PING_EVERY_MS);
  heartbeat.unref();

  return {
    server,
    /** Starts listening. Resolves with the port. */
    listen() {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          server.off("error", reject);
          const address = server.address();
          resolve(typeof address === "object" && address ? address.port : port);
        });
      });
    },
    /** How many rooms the server is keeping right now. */
    roomCount() {
      return rooms.size;
    },
    /** Disconnects everybody and stops. */
    close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      for (const room of rooms.values()) room.destroy();
      rooms.clear();
      return new Promise((resolve) => {
        wss.close(() => {
          server.close(() => resolve(undefined));
          server.closeAllConnections?.();
        });
      });
    },
  };
}
