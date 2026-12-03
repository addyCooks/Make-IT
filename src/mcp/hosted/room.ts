import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { getSceneDoc, readScene, writeScene, type SceneDoc } from "@/lib/collab/sceneDoc";
import type { SceneElement } from "@/lib/elements/types";
import { ToolError } from "../errors";

// A headless client of the sync server: it opens the room of a saved board with a person's login, reads or changes the
// drawing, and leaves. It is what the hosted MCP endpoint uses instead of a browser. The sync server does the rest: it
// checks the login and the role (a viewer's changes are dropped), passes the changes on to everybody who has the board
// open, and saves the drawing.

export interface RoomAccess {
  /** The address of the sync server, such as wss://sync.example.com. */
  syncUrl: string;
  /** The website's address. The sync server only talks to browsers of its own website, so this is sent as the origin. */
  siteOrigin: string;
  boardId: string;
  /** The person's login (the access token of their connector sign-in). */
  token: string;
  /** How long to wait for the board to open. Default 20 seconds. */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 20_000;
/** The sending of a change is given this long to leave before the connection is closed. */
const FLUSH_MS = 5_000;
/** Marks the changes the connector makes, so they can be told from changes made in a browser. */
const CONNECTOR_ORIGIN = "mcp-connector";

const REFUSED =
  "Could not open the board on the sync server: the connection was refused or the server can not be reached. Check that you can open this board on the website (signed in, with access to it), then try again.";
const SLOW =
  "The sync server did not answer in time (a sleeping server can take a minute to wake up). Try again in a moment.";

/** A WebSocket that sends the website's address as its origin, which the sync server checks. */
function socketWithOrigin(origin: string): typeof WebSocket {
  const Base = globalThis.WebSocket;
  return class extends Base {
    constructor(address: string | URL, protocols?: string | string[]) {
      // Node's own WebSocket takes request headers in its second argument
      super(address, { protocols, headers: { Origin: origin } } as unknown as string[]);
    }
  } as typeof WebSocket;
}

/** Resolves when the board has been loaded from the server; fails when the server refuses, is not there, or is slow. */
function opened(provider: WebsocketProvider, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (error?: ToolError) => {
      clearTimeout(timer);
      provider.off("sync", onSync);
      provider.off("connection-close", onClose);
      provider.off("connection-error", onClose);
      if (error) reject(error);
      else resolve();
    };
    const onSync = (synced: boolean) => {
      if (synced) finish();
    };
    const onClose = () => finish(new ToolError(REFUSED));
    const timer = setTimeout(() => finish(new ToolError(SLOW)), timeoutMs);
    provider.on("sync", onSync);
    provider.on("connection-close", onClose);
    provider.on("connection-error", onClose);
    if (provider.synced) finish();
  });
}

/** Waits until what was written has left this computer, so that closing the connection does not lose it. */
async function sent(provider: WebsocketProvider): Promise<void> {
  const until = Date.now() + FLUSH_MS;
  while (provider.ws && provider.ws.readyState === 1 && provider.ws.bufferedAmount > 0) {
    if (Date.now() > until) break;
    await new Promise((done) => setTimeout(done, 10));
  }
}

async function withScene<T>(
  access: RoomAccess,
  run: (scene: SceneDoc) => T,
  flush: boolean,
): Promise<T> {
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(access.syncUrl, `board-${access.boardId}`, doc, {
    WebSocketPolyfill: socketWithOrigin(access.siteOrigin),
    disableBc: true,
    params: { token: access.token },
  });
  try {
    await opened(provider, access.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    const value = run(getSceneDoc(doc));
    if (flush) await sent(provider);
    return value;
  } finally {
    provider.destroy();
    doc.destroy();
  }
}

/** What is drawn on a saved board. */
export function readBoardElements(access: RoomAccess): Promise<SceneElement[]> {
  return withScene(access, (scene) => readScene(scene), false);
}

/**
 * Changes a saved board. `compute` is given what is on it and says what it should be (and anything else to hand back);
 * only the difference is written, so changes other people make at the same time are kept. Giving the very same list
 * back writes nothing. Everything is read and written over one connection.
 */
export function editBoardElements<R>(
  access: RoomAccess,
  compute: (previous: SceneElement[]) => { elements: readonly SceneElement[]; result: R },
): Promise<R> {
  return withScene(
    access,
    (scene) => {
      const previous = readScene(scene);
      const { elements, result } = compute(previous);
      writeScene(scene, previous, elements, CONNECTOR_ORIGIN);
      return result;
    },
    true,
  );
}
