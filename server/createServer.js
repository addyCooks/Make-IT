import http from "node:http";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { WebSocketServer } from "ws";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { roleCanEdit } from "./permissions.js";

// The two kinds of message y-websocket clients send (the same numbers as in the y-websocket protocol).
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

/** A quick room is named in the address, like ws://host/<room>. Long random names keep rooms private. */
const ROOM_NAME = /^[A-Za-z0-9_-]{8,64}$/;
/** A saved board is "board-" and the board's id. Only these may use the "board-" start. */
const BOARD_ROOM = /^board-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

const PING_EVERY_MS = 30_000;
/** Close code for somebody who may not be on a board (any more). */
const NO_ACCESS = 4403;
/** The origin of the saved drawing when it is put into a room, so that loading is not mistaken for an edit. */
const FROM_STORAGE = Symbol("from storage");

/**
 * What the server needs to know about saved boards. Supabase provides it in production
 * (server/supabaseBoards.js); tests use a pretend one.
 *
 * @typedef {object} BoardService
 * @property {(boardId: string, token: string) => Promise<{ userId: string, role: string | null } | null>} authorize
 *   Who is this login? Null when the login is not valid, otherwise the person and their role on the board
 *   (null role: they are not on it).
 * @property {(boardId: string, userId: string) => Promise<string | null>} roleOf  Their role now, or null.
 * @property {(boardId: string) => Promise<Uint8Array | null>} load  The saved drawing, or null when there is none yet.
 * @property {(boardId: string, update: Uint8Array) => Promise<void>} save  Saves the whole drawing.
 */

/**
 * @typedef {object} SyncServerOptions
 * @property {string} [host]  Which address to listen on. Default "0.0.0.0".
 * @property {number} [port]  Default 1234; 0 picks a free port.
 * @property {string[]} [allowedOrigins]  Websites allowed to connect (their "Origin"). Empty or missing: any.
 * @property {number} [idleRoomMs]  How long an empty room is kept before it is forgotten. Default 10 minutes.
 * @property {number} [maxPayload]  Biggest message accepted, in bytes. Default 16 MB.
 * @property {number} [maxConnectionsPerRoom]  Default 100.
 * @property {BoardService} [boards]  Saved boards. Without it every saved board is refused.
 * @property {number} [saveDebounceMs]  A saved board is saved this long after the last change. Default 2 seconds.
 * @property {number} [saveMaxWaitMs]  ...and at the latest this long after the first unsaved change. Default 10 seconds.
 * @property {number} [recheckMs]  How often people on a saved board are checked again. Default 1 minute.
 */

/**
 * One room: the shared document, who is where (awareness), and the connections.
 * A quick room is kept nowhere but in the browsers of the people who use it (they hand their own copy
 * back when they connect). A saved board is loaded from the board service when the first person
 * comes, saved a moment after every change, and its people are checked again every now and then.
 */
function createRoom(name, boardId, settings) {
  const { boards, idleRoomMs, saveDebounceMs, saveMaxWaitMs, recheckMs, onEmpty } = settings;
  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null); // the server itself is nobody
  /**
   * connection -> the awareness ids it controls, and who it is on a saved board
   * @type {Map<import("ws").WebSocket, { owned: Set<number>, userId: string | null, role: string | null }>}
   */
  const connections = new Map();
  /** @type {ReturnType<typeof setTimeout> | null} */
  let idleTimer = null;

  // ---- saving (saved boards only)
  let loaded = boardId === null;
  let dirty = false;
  let firstUnsavedAt = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let saveTimer = null;
  let saveChain = Promise.resolve();

  const scheduleSave = (delayMs) => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void flush(), delayMs);
    saveTimer.unref?.();
  };
  const markUnsaved = () => {
    dirty = true;
    if (firstUnsavedAt === 0) firstUnsavedAt = Date.now();
    scheduleSave(
      Math.min(saveDebounceMs, Math.max(0, firstUnsavedAt + saveMaxWaitMs - Date.now())),
    );
  };
  /** Saves what has not been saved yet, one save at a time. Resolves when it is done. */
  const flush = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    saveChain = saveChain.then(async () => {
      if (!boards || boardId === null || !loaded || !dirty) return;
      dirty = false;
      firstUnsavedAt = 0;
      try {
        await boards.save(boardId, Y.encodeStateAsUpdate(doc));
      } catch (error) {
        console.error(`could not save board ${boardId}:`, error);
        dirty = true; // try again a bit later
        firstUnsavedAt = Date.now();
        scheduleSave(Math.max(saveDebounceMs, 5000));
      }
    });
    return saveChain;
  };

  /** Resolves true once the room is ready to be used, false when the saved board could not be read. */
  const ready = (async () => {
    if (boardId === null || !boards) return true;
    try {
      const saved = await boards.load(boardId);
      if (saved) Y.applyUpdate(doc, saved, FROM_STORAGE);
      loaded = true;
      return true;
    } catch (error) {
      console.error(`could not load board ${boardId}:`, error);
      return false;
    }
  })();

  // ---- passing things on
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
    if (boardId !== null && loaded && origin !== FROM_STORAGE) markUnsaved();
  });

  awareness.on("update", ({ added, updated, removed }, origin) => {
    const connection = origin && connections.get(origin);
    if (connection) {
      added.forEach((id) => connection.owned.add(id));
      removed.forEach((id) => connection.owned.delete(id));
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

  // ---- keeping the list of who may be here up to date (saved boards)
  /** @type {ReturnType<typeof setInterval> | null} */
  let recheckTimer = null;
  if (boardId !== null && boards) {
    recheckTimer = setInterval(async () => {
      for (const [socket, connection] of [...connections]) {
        if (connection.userId === null) continue;
        try {
          const role = await boards.roleOf(boardId, connection.userId);
          if (role === null) socket.close(NO_ACCESS, "you are not on this board any more");
          else connection.role = role;
        } catch {
          /* the board service could not be reached: leave people as they are until it can */
        }
      }
    }, recheckMs);
    recheckTimer.unref?.();
  }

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
    flush,
    /**
     * Takes a new connection into the room.
     * @param {{ userId: string, role: string | null } | null} person  who they are on a saved board
     */
    join(socket, person) {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
      const connection = {
        owned: new Set(),
        userId: person?.userId ?? null,
        role: person?.role ?? "editor",
      };
      connections.set(socket, connection);

      const handle = (data) => {
        try {
          const decoder = decoding.createDecoder(new Uint8Array(data));
          const type = decoding.readVarUint(decoder);
          if (type === MESSAGE_SYNC) {
            // a viewer may ask for the board but never change it: their updates are dropped
            const kind = decoding.peekVarUint(decoder);
            if (!roleCanEdit(connection.role) && kind !== syncProtocol.messageYjsSyncStep1) return;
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
      };

      // messages that arrive while a saved board is still being loaded wait their turn, in order
      let open = false;
      let queue = ready.then((ok) => {
        if (!ok) {
          socket.close(1011, "this board could not be opened right now");
          return;
        }
        open = true;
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
      });
      socket.on("message", (data) => {
        queue = queue.then(() => {
          if (open) handle(data);
        });
      });

      socket.on("close", () => {
        const gone = connections.get(socket);
        connections.delete(socket);
        if (gone && gone.owned.size > 0) {
          awarenessProtocol.removeAwarenessStates(awareness, [...gone.owned], null);
        }
        if (connections.size === 0) startIdleTimer();
      });
    },
    /** Saves what is left and lets go of everything. */
    async destroy() {
      if (idleTimer) clearTimeout(idleTimer);
      if (recheckTimer) clearInterval(recheckTimer);
      await flush();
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
    boards,
    saveDebounceMs = 2000,
    saveMaxWaitMs = 10_000,
    recheckMs = 60_000,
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

  const roomFor = (name, boardId) => {
    let room = rooms.get(name);
    if (!room) {
      room = createRoom(name, boardId, {
        boards,
        idleRoomMs,
        saveDebounceMs,
        saveMaxWaitMs,
        recheckMs,
        onEmpty: async (emptyName) => {
          const empty = rooms.get(emptyName);
          if (!empty) return;
          // keep the room until what is left is saved, so that nobody loads an older copy meanwhile
          await empty.flush();
          if (rooms.get(emptyName) === empty && empty.size === 0) {
            rooms.delete(emptyName);
            await empty.destroy();
          }
        },
      });
      rooms.set(name, room);
    }
    return room;
  };

  const refuse = (socket, status, text) => {
    socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.destroy();
  };

  server.on("upgrade", async (request, socket, head) => {
    if (allowedOrigins.length > 0 && !allowedOrigins.includes(request.headers.origin ?? "")) {
      refuse(socket, 403, "Forbidden");
      return;
    }
    let name = "";
    let token = "";
    try {
      const address = new URL(request.url ?? "/", "http://sync.invalid");
      name = decodeURIComponent(address.pathname.slice(1));
      token = address.searchParams.get("token") ?? "";
    } catch {
      /* a broken address: the name stays empty and is refused below */
    }

    const board = BOARD_ROOM.exec(name);
    if (name.startsWith("board-") ? !board : !ROOM_NAME.test(name)) {
      refuse(socket, 400, "Bad Request");
      return;
    }

    /** @type {{ userId: string, role: string | null } | null} */
    let person = null;
    if (board) {
      if (!boards) {
        refuse(socket, 503, "Service Unavailable"); // saved boards are not set up: nothing is left open by mistake
        return;
      }
      if (token === "") {
        refuse(socket, 401, "Unauthorized");
        return;
      }
      try {
        person = await boards.authorize(board[1], token);
      } catch (error) {
        console.error("could not check a login:", error);
        refuse(socket, 503, "Service Unavailable");
        return;
      }
      if (!person) {
        refuse(socket, 401, "Unauthorized");
        return;
      }
      if (person.role === null) {
        refuse(socket, 403, "Forbidden");
        return;
      }
    }
    if (socket.destroyed) return; // they gave up while we were checking

    wss.handleUpgrade(request, socket, head, (ws) => {
      const room = roomFor(name, board ? board[1] : null);
      if (room.size >= maxConnectionsPerRoom) {
        ws.close(1013, "this room is full");
        return;
      }
      ws.isAlive = true;
      ws.on("pong", () => {
        ws.isAlive = true;
      });
      room.join(ws, person);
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
    /** Saves every saved board, disconnects everybody and stops. */
    async close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      const all = [...rooms.values()];
      rooms.clear();
      await Promise.allSettled(all.map((room) => room.destroy()));
      await new Promise((resolve) => {
        wss.close(() => {
          server.close(() => resolve(undefined));
          server.closeAllConnections?.();
        });
      });
    },
  };
}
