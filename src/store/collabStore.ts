import * as Y from "yjs";
import { create } from "zustand";
import type { Role } from "@/lib/boards/permissions";
import { UNTRACKED_ORIGIN, getSceneDoc, writeScene } from "@/lib/collab/sceneDoc";
import {
  loadIdentity,
  sanitizeName,
  saveIdentity,
  type Identity,
  type KeyValueStorage,
} from "@/lib/collab/identity";
import type { Peer } from "@/lib/collab/presence";
import { createRoomId, roomLink } from "@/lib/collab/room";
import { joinRoom, type RoomSession } from "@/lib/collab/session";
import type { ConnectionStatus } from "@/lib/collab/status";
import { getCommonBounds } from "@/lib/elements/bounds";
import type { SceneElement } from "@/lib/elements/types";
import { fitViewport } from "@/lib/geometry/fit";
import type { Point, Size } from "@/lib/geometry/viewport";
import { useAccessStore } from "./accessStore";
import { sceneBinding, useSceneStore } from "./sceneStore";
import { useUiStore } from "./uiStore";
import { useViewportStore } from "./viewportStore";

/** Where the sync server is. For local development `npm run server` listens here. */
const DEFAULT_SYNC_URL = "ws://localhost:1234";

interface CollabState {
  /** The room you are in, or null when the board is only yours. */
  roomId: string | null;
  /** The state of the connection, or null when there is no room. */
  status: ConnectionStatus | null;
  /** The other people in the room. */
  peers: Peer[];
  /** Who you are to the others (known once a room has been started). */
  identity: Identity | null;
}

interface StartOptions {
  /**
   * Share a drawing (the room starts with it): true for the board as it is on screen now, or the
   * elements to start from. Otherwise the room's own board is shown.
   */
  seed?: boolean | readonly SceneElement[];
  /**
   * A saved board (the room is named board-<id>): the person's login, which the sync server checks,
   * and their role, which decides what the screen allows. Without it the room is a quick room that
   * anybody with the link may draw on.
   */
  board?: { token: string; role: Role };
  /** The size of the board on screen, to fit the view to a room that somebody else started. */
  screen?: () => Size | null;
}

interface CollabActions {
  /** Makes a room the board: its document replaces the one on screen and everything is shared through it. */
  startRoom: (roomId: string, options?: StartOptions) => void;
  /** Starts a room from the board as it is (or, in a room already, just gives its link). Returns the link to send. */
  shareBoard: (options?: Pick<StartOptions, "screen"> & { origin?: string }) => string;
  /** Disconnects from the room. The caller decides what to show instead (the app reloads the solo board). */
  leaveRoom: () => void;
  /** Tells the others where your mouse is (scene coordinates), or that it left the board. */
  setCursor: (point: Point | null) => void;
  rename: (name: string) => void;
  /** A renewed login (Supabase renews it about every hour). */
  setAuthToken: (token: string) => void;
  /** The role on a saved board changed (somebody made you an editor, say). Does nothing in other rooms. */
  setBoardRole: (role: Role) => void;
}

export const initialCollabState: CollabState = {
  roomId: null,
  status: null,
  peers: [],
  identity: null,
};

/** The session of the room that is on the board now (not state: nothing on screen depends on it directly). */
let session: RoomSession | null = null;
let stopListening: Array<() => void> = [];

function identityStorage(): KeyValueStorage {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* blocked: use a copy that lasts until the page closes */
  }
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
  };
}

export const useCollabStore = create<CollabState & CollabActions>((set, get) => {
  function stop(): void {
    stopListening.forEach((off) => off());
    stopListening = [];
    session?.leave();
    session = null;
  }

  return {
    ...initialCollabState,

    startRoom: (roomId, options = {}) => {
      stop();
      const identity = get().identity ?? loadIdentity(identityStorage());

      const doc = new Y.Doc();
      if (options.seed) {
        const drawing = (
          options.seed === true ? useSceneStore.getState().elements : options.seed
        ).filter((element) => !element.isDeleted);
        writeScene(getSceneDoc(doc), [], drawing, UNTRACKED_ORIGIN);
      }
      sceneBinding.attach(doc);
      if (!options.seed) useUiStore.getState().clearSelection();

      useAccessStore.getState().setRole(options.board?.role ?? null);

      const joined = joinRoom({
        roomId,
        serverUrl: process.env.NEXT_PUBLIC_SYNC_URL ?? DEFAULT_SYNC_URL,
        identity,
        doc,
        authToken: options.board?.token,
      });
      session = joined;
      stopListening = [
        joined.onStatus((status) => set({ status })),
        joined.onPeers((peers) => set({ peers })),
      ];
      set({ roomId, status: joined.getStatus(), peers: joined.getPeers(), identity });

      // Somebody who joins a board that others started should see it: once, as soon as there is
      // something to show, bring all of it into view.
      if (!options.seed && options.screen) {
        const { screen } = options;
        let fitted = false;
        const fit = () => {
          if (fitted || session !== joined) return;
          const bounds = getCommonBounds(
            useSceneStore.getState().elements.filter((element) => !element.isDeleted),
          );
          const size = screen();
          if (!bounds || !size) return;
          fitted = true;
          useViewportStore.getState().setViewport(fitViewport(bounds, size));
        };
        stopListening.push(joined.onSynced(fit));
        void joined.whenReady().then(fit);
      }
    },

    shareBoard: (options = {}) => {
      const origin = options.origin ?? window.location.origin;
      const current = get().roomId;
      if (current) return roomLink(origin, current);
      const roomId = createRoomId();
      get().startRoom(roomId, { seed: true, screen: options.screen });
      return roomLink(origin, roomId);
    },

    leaveRoom: () => {
      if (session === null && get().roomId === null) return; // not in a room: nothing to give up
      stop();
      useAccessStore.getState().setRole(null);
      // the room's drawing goes from the screen (a fresh private document takes its place), so a personal
      // board can be put back
      sceneBinding.attach(new Y.Doc());
      useUiStore.getState().clearSelection();
      set({ roomId: null, status: null, peers: [] });
    },

    setCursor: (point) => session?.setCursor(point),

    setAuthToken: (token) => session?.setAuthToken(token),

    setBoardRole: (role) => {
      if (useAccessStore.getState().role !== null) useAccessStore.getState().setRole(role);
    },

    rename: (name) => {
      const clean = sanitizeName(name);
      const { identity } = get();
      if (clean === null || !identity) return;
      const next = { ...identity, name: clean };
      saveIdentity(identityStorage(), next);
      set({ identity: next });
      session?.setIdentity(next);
    },
  };
});
