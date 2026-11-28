import * as Y from "yjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSceneDoc, readScene } from "@/lib/collab/sceneDoc";
import type { Peer } from "@/lib/collab/presence";
import type { RoomSession } from "@/lib/collab/session";
import type { ConnectionStatus } from "@/lib/collab/status";
import { createElement } from "@/lib/elements/create";
import { isValidRoomId } from "@/lib/collab/room";
import { useAccessStore, initialAccessState } from "./accessStore";
import { initialCollabState, useCollabStore } from "./collabStore";
import { initialHistoryState, useHistoryStore } from "./historyStore";
import { initialSceneState, sceneBinding, useSceneStore } from "./sceneStore";
import { initialViewportState, useViewportStore } from "./viewportStore";

/** A pretend session that the test can poke: it never touches the network. */
function makeFakeSession(roomId: string, doc: Y.Doc) {
  const status = { value: "connecting" as ConnectionStatus };
  let peers: Peer[] = [];
  const statusListeners = new Set<(s: ConnectionStatus) => void>();
  const peerListeners = new Set<(p: Peer[]) => void>();
  const syncListeners = new Set<() => void>();
  const session = {
    roomId,
    doc,
    synced: false,
    getStatus: () => status.value,
    onStatus: (l: (s: ConnectionStatus) => void) => (
      statusListeners.add(l),
      () => statusListeners.delete(l)
    ),
    getPeers: () => peers,
    onPeers: (l: (p: Peer[]) => void) => (peerListeners.add(l), () => peerListeners.delete(l)),
    onSynced: (l: () => void) => (syncListeners.add(l), () => syncListeners.delete(l)),
    setCursor: vi.fn(),
    setIdentity: vi.fn(),
    setAuthToken: vi.fn(),
    whenReady: () => Promise.resolve(),
    leave: vi.fn(),
  } satisfies RoomSession;
  return {
    session,
    setStatus(next: ConnectionStatus) {
      status.value = next;
      statusListeners.forEach((l) => l(next));
    },
    setPeers(next: Peer[]) {
      peers = next;
      peerListeners.forEach((l) => l(next));
    },
    sync() {
      syncListeners.forEach((l) => l());
    },
  };
}

const created: Array<ReturnType<typeof makeFakeSession>> = [];
const joinRoom = vi.fn((options: { roomId: string; doc?: Y.Doc }) => {
  const fake = makeFakeSession(options.roomId, options.doc ?? new Y.Doc());
  created.push(fake);
  return fake.session;
});
vi.mock("@/lib/collab/session", () => ({
  joinRoom: (options: { roomId: string; doc?: Y.Doc }) => joinRoom(options),
}));

const rect = (id: string, x = 0, y = 0) =>
  createElement("rectangle", { id, x, y, width: 50, height: 40 });
const collab = () => useCollabStore.getState();
const live = () => created.at(-1)!;

beforeEach(() => {
  collab().leaveRoom();
  created.length = 0;
  joinRoom.mockClear();
  sceneBinding.attach(new Y.Doc());
  useSceneStore.setState(initialSceneState);
  useViewportStore.setState(initialViewportState);
  useHistoryStore.setState(initialHistoryState);
  useCollabStore.setState(initialCollabState);
  useAccessStore.setState(initialAccessState);
});

describe("startRoom", () => {
  it("makes the room's document the board and joins the room with it", () => {
    const before = sceneBinding.doc;
    collab().startRoom("room-store-001");
    expect(sceneBinding.doc).not.toBe(before);
    expect(joinRoom).toHaveBeenCalledTimes(1);
    expect(joinRoom.mock.calls[0][0].roomId).toBe("room-store-001");
    expect(joinRoom.mock.calls[0][0].doc).toBe(sceneBinding.doc);
    expect(collab().roomId).toBe("room-store-001");
  });

  it("knows who you are", () => {
    collab().startRoom("room-store-002");
    expect(collab().identity?.name).toMatch(/\S/);
    expect(collab().identity?.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("with the board as seed: the drawing so far is shared and stays on screen", () => {
    useSceneStore.getState().addElements([rect("a"), rect("b", 100, 0)]);
    const shown = useSceneStore.getState().elements;
    collab().startRoom("room-store-003", { seed: true });
    expect(useSceneStore.getState().elements.map((e) => e.id)).toEqual(["a", "b"]);
    expect(useSceneStore.getState().elements[0]).toBe(shown[0]);
    expect(readScene(getSceneDoc(sceneBinding.doc)).map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("without a seed: the room's board replaces what was on screen", () => {
    useSceneStore.getState().addElement(rect("local"));
    collab().startRoom("room-store-004");
    expect(useSceneStore.getState().elements).toEqual([]);
  });

  it("starts with nothing to undo (the history belongs to the room)", () => {
    useSceneStore.getState().addElement(rect("a"));
    collab().startRoom("room-store-005", { seed: true });
    expect(useHistoryStore.getState().canUndo).toBe(false);
  });

  it("leaves the room it was in before joining another", () => {
    collab().startRoom("room-store-006");
    const first = live();
    collab().startRoom("room-store-007");
    expect(first.session.leave).toHaveBeenCalledTimes(1);
    expect(collab().roomId).toBe("room-store-007");
  });

  it("follows the connection and the people", () => {
    collab().startRoom("room-store-008");
    expect(collab().status).toBe("connecting");
    live().setStatus("connected");
    expect(collab().status).toBe("connected");
    const ada: Peer = { clientId: 5, name: "Ada", color: "#1971c2", cursor: { x: 1, y: 2 } };
    live().setPeers([ada]);
    expect(collab().peers).toEqual([ada]);
  });

  describe("showing the board to somebody who has just joined", () => {
    it("fits the view to what the room holds, once it has arrived", () => {
      collab().startRoom("room-store-009", { screen: () => ({ width: 1000, height: 600 }) });
      const from = useViewportStore.getState().viewport;
      const room = getSceneDoc(sceneBinding.doc);
      room.doc.transact(() => {
        const far = createElement("rectangle", {
          id: "far",
          x: 5000,
          y: 3000,
          width: 100,
          height: 50,
        });
        // the server's copy arrives as an update from somebody else
        const other = new Y.Doc();
        Y.applyUpdate(other, Y.encodeStateAsUpdate(sceneBinding.doc));
        const scene = getSceneDoc(other);
        scene.doc.transact(() =>
          scene.elements.set(
            "far",
            new Y.Map(Object.entries(far).filter(([k]) => k !== "version")),
          ),
        );
        scene.order.push(["far"]);
        Y.applyUpdate(
          sceneBinding.doc,
          Y.encodeStateAsUpdate(other, Y.encodeStateVector(sceneBinding.doc)),
          "remote",
        );
      });
      live().sync();
      const viewport = useViewportStore.getState().viewport;
      expect(viewport).not.toEqual(from);
      expect((5050 - viewport.x) * viewport.zoom).toBeCloseTo(500);
    });

    it("leaves the view alone when you started the room from your own board", () => {
      useSceneStore.getState().addElement(rect("mine", 5000, 3000));
      useViewportStore.getState().setViewport({ x: 7, y: 8, zoom: 1 });
      collab().startRoom("room-store-010", {
        seed: true,
        screen: () => ({ width: 1000, height: 600 }),
      });
      live().sync();
      expect(useViewportStore.getState().viewport).toEqual({ x: 7, y: 8, zoom: 1 });
    });

    it("leaves the view alone when the room is empty", () => {
      useViewportStore.getState().setViewport({ x: 7, y: 8, zoom: 1 });
      collab().startRoom("room-store-011", { screen: () => ({ width: 1000, height: 600 }) });
      live().sync();
      expect(useViewportStore.getState().viewport).toEqual({ x: 7, y: 8, zoom: 1 });
    });
  });
});

describe("shareBoard", () => {
  it("starts a new room from the board and gives the link to send", () => {
    useSceneStore.getState().addElement(rect("a"));
    const link = collab().shareBoard({ origin: "https://rea.test" });
    const roomId = collab().roomId!;
    expect(isValidRoomId(roomId)).toBe(true);
    expect(link).toBe(`https://rea.test/board?room=${roomId}`);
    expect(readScene(getSceneDoc(sceneBinding.doc)).map((e) => e.id)).toEqual(["a"]);
  });

  it("gives the link of the room you are in when you are already in one", () => {
    collab().startRoom("room-store-012");
    const link = collab().shareBoard({ origin: "https://rea.test" });
    expect(link).toBe("https://rea.test/board?room=room-store-012");
    expect(joinRoom).toHaveBeenCalledTimes(1);
  });
});

describe("leaveRoom", () => {
  it("clears the room's drawing from the screen, so a personal board can be put back in its place", () => {
    collab().startRoom("room-store-leave1");
    const room = getSceneDoc(sceneBinding.doc);
    Y.applyUpdate(
      sceneBinding.doc,
      (() => {
        const other = new Y.Doc();
        Y.applyUpdate(other, Y.encodeStateAsUpdate(sceneBinding.doc));
        const scene = getSceneDoc(other);
        scene.doc.transact(() => {
          scene.elements.set(
            "shape",
            new Y.Map(Object.entries({ ...rect("shape") }).filter(([k]) => k !== "version")),
          );
          scene.order.push(["shape"]);
        });
        return Y.encodeStateAsUpdate(other, Y.encodeStateVector(sceneBinding.doc));
      })(),
      "remote",
    );
    expect(room.order.length).toBe(1);
    expect(useSceneStore.getState().elements).toHaveLength(1);
    collab().leaveRoom();
    expect(useSceneStore.getState().elements).toEqual([]);
    expect(sceneBinding.doc).not.toBe(room.doc);
  });

  it("lets go of the session and forgets the room", () => {
    collab().startRoom("room-store-013");
    const { session } = live();
    collab().leaveRoom();
    expect(session.leave).toHaveBeenCalledTimes(1);
    expect(collab().roomId).toBeNull();
    expect(collab().status).toBeNull();
    expect(collab().peers).toEqual([]);
  });

  it("is fine when there is no room", () => {
    expect(() => collab().leaveRoom()).not.toThrow();
  });
});

describe("cursor and name", () => {
  it("passes the cursor on to the room, and does nothing when there is no room", () => {
    collab().setCursor({ x: 1, y: 2 });
    collab().startRoom("room-store-014");
    collab().setCursor({ x: 3, y: 4 });
    expect(live().session.setCursor).toHaveBeenCalledWith({ x: 3, y: 4 });
  });

  it("renames you for the others, and keeps the name for next time", () => {
    collab().startRoom("room-store-015");
    collab().rename("  Grace   Hopper ");
    expect(collab().identity?.name).toBe("Grace Hopper");
    expect(live().session.setIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Grace Hopper" }),
    );
  });

  it("ignores a name with nothing in it", () => {
    collab().startRoom("room-store-016");
    const before = collab().identity;
    collab().rename("   ");
    expect(collab().identity).toEqual(before);
    expect(live().session.setIdentity).not.toHaveBeenCalled();
  });
});

describe("a saved board", () => {
  const BOARD_ROOM = "board-3f2b8c1e-5a4d-4c3b-9e2f-1a2b3c4d5e6f";

  it("joins with the login and takes the role the person has on the board", () => {
    collab().startRoom(BOARD_ROOM, { board: { role: "viewer", token: "login-token" } });
    expect(joinRoom.mock.calls[0][0]).toMatchObject({
      roomId: BOARD_ROOM,
      authToken: "login-token",
    });
    expect(useAccessStore.getState().role).toBe("viewer");
  });

  it("starts from what the server has, not from the board that was on screen", () => {
    useSceneStore.getState().addElement(rect("local"));
    collab().startRoom(BOARD_ROOM, { board: { role: "editor", token: "t" } });
    expect(useSceneStore.getState().elements).toEqual([]);
  });

  it("can start a new saved board from the board on screen (save to my boards)", () => {
    useSceneStore.getState().addElement(rect("mine"));
    collab().startRoom(BOARD_ROOM, { seed: true, board: { role: "owner", token: "t" } });
    expect(readScene(getSceneDoc(sceneBinding.doc)).map((e) => e.id)).toEqual(["mine"]);
    expect(useAccessStore.getState().role).toBe("owner");
  });

  it("can start from a drawing it is given (the board that was on screen before the page changed)", () => {
    const kept = [rect("kept-1"), rect("kept-2", 100, 0)];
    collab().startRoom(BOARD_ROOM, { seed: kept, board: { role: "owner", token: "t" } });
    expect(readScene(getSceneDoc(sceneBinding.doc)).map((e) => e.id)).toEqual(["kept-1", "kept-2"]);
    expect(useSceneStore.getState().elements.map((e) => e.id)).toEqual(["kept-1", "kept-2"]);
  });

  it("gives up the role when leaving, and a quick room has no role", () => {
    collab().startRoom(BOARD_ROOM, { board: { role: "viewer", token: "t" } });
    collab().leaveRoom();
    expect(useAccessStore.getState().role).toBeNull();
    collab().startRoom(BOARD_ROOM, { board: { role: "viewer", token: "t" } });
    collab().startRoom("room-store-quick1");
    expect(useAccessStore.getState().role).toBeNull();
  });

  it("passes a fresh login on to the connection", () => {
    collab().setAuthToken("nothing-yet"); // no room: nothing happens
    collab().startRoom(BOARD_ROOM, { board: { role: "editor", token: "old" } });
    collab().setAuthToken("renewed");
    expect(live().session.setAuthToken).toHaveBeenCalledWith("renewed");
  });

  it("follows a change of role while on the board", () => {
    collab().startRoom(BOARD_ROOM, { board: { role: "editor", token: "t" } });
    collab().setBoardRole("viewer");
    expect(useAccessStore.getState().role).toBe("viewer");
  });

  it("does not give a role to a board that has none", () => {
    collab().startRoom("room-store-quick2");
    collab().setBoardRole("viewer");
    expect(useAccessStore.getState().role).toBeNull();
  });
});
