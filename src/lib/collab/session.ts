import { IndexeddbPersistence } from "y-indexeddb";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import type { Point } from "@/lib/geometry/viewport";
import type { Identity } from "./identity";
import { readPeers, toPresence, type Peer } from "./presence";
import { connectionStatus, type ConnectionStatus } from "./status";

/** What the session needs to know about the network (the browser's online and offline announcements). */
export interface NetworkSource {
  isOnline: () => boolean;
  /** Calls the listener whenever the network goes away or comes back. Returns a way to stop. */
  subscribe: (listener: (online: boolean) => void) => () => void;
}

/** A copy of the board kept in this browser, so work can go on without a connection. */
export interface LocalCopy {
  destroy: () => unknown;
  /** Resolves once what was saved has been loaded into the document. */
  whenSynced: Promise<unknown>;
}

export interface JoinOptions {
  roomId: string;
  /** The address of the sync server, for example ws://localhost:1234 */
  serverUrl: string;
  identity: Identity;
  /** The document to share. A board that was already there is shared as it is. */
  doc?: Y.Doc;
  /**
   * Where the copy kept in this browser lives. By default the room is saved in IndexedDB (when the
   * browser has it); `null` keeps no copy.
   */
  persistence?: ((roomId: string, doc: Y.Doc) => LocalCopy) | null;
  network?: NetworkSource;
  /** Also pass changes between tabs of the same browser directly (default true). */
  useBroadcastChannel?: boolean;
  /**
   * The login token of a signed-in person, for a saved board: the sync server checks it (and that the
   * person is on the board) before it lets them in.
   */
  authToken?: string;
  /** Only for tests, which run without a browser. */
  WebSocketPolyfill?: typeof WebSocket;
}

export interface RoomSession {
  readonly roomId: string;
  readonly doc: Y.Doc;
  /** Has the server's copy been received (at least once)? */
  readonly synced: boolean;
  getStatus: () => ConnectionStatus;
  onStatus: (listener: (status: ConnectionStatus) => void) => () => void;
  /** The other people in the room. */
  getPeers: () => Peer[];
  onPeers: (listener: (peers: Peer[]) => void) => () => void;
  /** Calls the listener when the server's copy has been received. */
  onSynced: (listener: () => void) => () => void;
  /** Tell the others where your mouse is (scene coordinates), or null when it left the board. */
  setCursor: (cursor: Point | null) => void;
  setIdentity: (identity: Identity) => void;
  /** A fresh login token (Supabase renews it about every hour), used from the next connection on. */
  setAuthToken: (token: string) => void;
  /** Resolves once the copy kept in this browser has been loaded. */
  whenReady: () => Promise<void>;
  /** Disconnects and lets go of everything. The document and the board stay as they are. */
  leave: () => void;
}

function browserNetwork(): NetworkSource {
  return {
    isOnline: () => navigator.onLine,
    subscribe(listener) {
      const online = () => listener(true);
      const offline = () => listener(false);
      window.addEventListener("online", online);
      window.addEventListener("offline", offline);
      return () => {
        window.removeEventListener("online", online);
        window.removeEventListener("offline", offline);
      };
    },
  };
}

const browserPersistence = (roomId: string, doc: Y.Doc): LocalCopy =>
  new IndexeddbPersistence(`rea-room-${roomId}`, doc);

/**
 * Takes part in a room: shares the document through the sync server, keeps a copy in this browser
 * (so work continues offline and is sent when the network is back), and tracks who else is there.
 * When the network goes away it stops trying to connect until it returns.
 */
export function joinRoom(options: JoinOptions): RoomSession {
  const { roomId, serverUrl } = options;
  const doc = options.doc ?? new Y.Doc();
  const network = options.network ?? browserNetwork();
  let identity = options.identity;

  const makeCopy =
    options.persistence === undefined
      ? typeof indexedDB === "undefined"
        ? null
        : browserPersistence
      : options.persistence;
  const copy = makeCopy ? makeCopy(roomId, doc) : null;

  const provider = new WebsocketProvider(serverUrl, roomId, doc, {
    connect: network.isOnline(),
    disableBc: options.useBroadcastChannel === false,
    WebSocketPolyfill: options.WebSocketPolyfill,
    params: options.authToken ? { token: options.authToken } : {},
  });
  provider.awareness.setLocalState(toPresence(identity, null));

  let left = false;
  let socket: "connected" | "connecting" | "disconnected" = network.isOnline()
    ? "connecting"
    : "disconnected";
  let everConnected = false;
  const statusListeners = new Set<(status: ConnectionStatus) => void>();
  const peerListeners = new Set<(peers: Peer[]) => void>();
  const syncListeners = new Set<() => void>();

  const getStatus = (): ConnectionStatus =>
    left ? "offline" : connectionStatus({ online: network.isOnline(), socket, everConnected });
  let lastStatus = getStatus();
  const refreshStatus = () => {
    const status = getStatus();
    if (status === lastStatus) return;
    lastStatus = status;
    statusListeners.forEach((listener) => listener(status));
  };

  const getPeers = () =>
    readPeers(provider.awareness.getStates() as Map<number, Record<string, unknown>>, doc.clientID);

  provider.on("status", ({ status }: { status: "connected" | "connecting" | "disconnected" }) => {
    socket = status;
    if (status === "connected") everConnected = true;
    refreshStatus();
  });
  provider.on("sync", (isSynced: boolean) => {
    if (isSynced) syncListeners.forEach((listener) => listener());
  });
  const onAwarenessChange = () => {
    const peers = getPeers();
    peerListeners.forEach((listener) => listener(peers));
  };
  provider.awareness.on("change", onAwarenessChange);

  const stopWatchingNetwork = network.subscribe((online) => {
    if (left) return;
    if (online) provider.connect();
    else provider.disconnect(); // no point trying while there is no network
    refreshStatus();
  });

  return {
    roomId,
    doc,
    get synced() {
      return provider.synced;
    },
    getStatus,
    onStatus(listener) {
      statusListeners.add(listener);
      return () => void statusListeners.delete(listener);
    },
    getPeers,
    onPeers(listener) {
      peerListeners.add(listener);
      return () => void peerListeners.delete(listener);
    },
    onSynced(listener) {
      syncListeners.add(listener);
      return () => void syncListeners.delete(listener);
    },
    setCursor(cursor) {
      provider.awareness.setLocalStateField("cursor", cursor);
    },
    setIdentity(next) {
      identity = next;
      provider.awareness.setLocalStateField("user", { name: next.name, color: next.color });
    },
    setAuthToken(token) {
      provider.params.token = token; // read again each time it connects
      // a connection that was refused for the old token is tried again at once
      if (!left && network.isOnline() && !provider.wsconnected) {
        provider.disconnect();
        provider.connect();
      }
    },
    whenReady: () => (copy ? copy.whenSynced.then(() => undefined) : Promise.resolve()),
    leave() {
      if (left) return;
      left = true;
      stopWatchingNetwork();
      provider.awareness.off("change", onAwarenessChange);
      provider.destroy();
      void copy?.destroy();
      statusListeners.clear();
      peerListeners.clear();
      syncListeners.clear();
    },
  };
}
