import { describe, expect, it } from "vitest";
import { connectionStatus } from "./status";
import { initialsOf, readPeers, toPresence } from "./presence";

const states = (entries: Array<[number, unknown]>) =>
  new Map(entries) as Map<number, Record<string, unknown>>;
const user = (name: string, color = "#e03131") => ({ name, color });

describe("readPeers", () => {
  it("lists the other people, not yourself, with their cursor", () => {
    const peers = readPeers(
      states([
        [1, { user: user("Me"), cursor: { x: 1, y: 2 } }],
        [7, { user: user("Ada", "#1971c2"), cursor: { x: 10, y: 20 } }],
      ]),
      1,
    );
    expect(peers).toEqual([
      { clientId: 7, name: "Ada", color: "#1971c2", cursor: { x: 10, y: 20 } },
    ]);
  });

  it("puts them in a steady order", () => {
    const peers = readPeers(
      states([
        [9, { user: user("Zed") }],
        [3, { user: user("Amy") }],
        [5, { user: user("Bob") }],
      ]),
      1,
    );
    expect(peers.map((p) => p.clientId)).toEqual([3, 5, 9]);
  });

  it("has no cursor for somebody whose mouse is not on the board", () => {
    const [peer] = readPeers(states([[2, { user: user("Ada"), cursor: null }]]), 1);
    expect(peer.cursor).toBeNull();
    const [other] = readPeers(states([[3, { user: user("Bob") }]]), 1);
    expect(other.cursor).toBeNull();
  });

  it("ignores a cursor that is not made of numbers", () => {
    for (const cursor of [
      { x: "1", y: 2 },
      { x: Infinity, y: 0 },
      { x: NaN, y: 0 },
      [1, 2],
      "x",
      {},
    ]) {
      const [peer] = readPeers(states([[2, { user: user("Ada"), cursor }]]), 1);
      expect(peer.cursor).toBeNull();
    }
  });

  it("skips entries that are not a person (no name, empty state, wrong type)", () => {
    const peers = readPeers(
      states([
        [2, {}],
        [3, { user: null }],
        [4, { user: { color: "#e03131" } }],
        [5, { user: { name: "   ", color: "#e03131" } }],
        [6, { user: user("Real") }],
      ]),
      1,
    );
    expect(peers.map((p) => p.name)).toEqual(["Real"]);
  });

  it("makes names safe and uses a grey for a colour it does not trust", () => {
    const [peer] = readPeers(
      states([[2, { user: { name: "  Ada\u0000  L  ", color: "url(javascript:x)" } }]]),
      1,
    );
    expect(peer.name).toBe("Ada L");
    expect(peer.color).toBe("#868e96");
  });
});

describe("toPresence", () => {
  it("is what this browser tells the others", () => {
    expect(toPresence({ name: "Ada", color: "#e03131" }, { x: 5, y: 6 })).toEqual({
      user: { name: "Ada", color: "#e03131" },
      cursor: { x: 5, y: 6 },
    });
    expect(toPresence({ name: "Ada", color: "#e03131" }, null).cursor).toBeNull();
  });
});

describe("initialsOf", () => {
  it("takes the first letter of up to two words", () => {
    expect(initialsOf("Ada Lovelace")).toBe("AL");
    expect(initialsOf("grace")).toBe("G");
    expect(initialsOf("Curious Otter Extra")).toBe("CO");
  });
  it("is a question mark for nothing", () => {
    expect(initialsOf("")).toBe("?");
  });
});

describe("connectionStatus", () => {
  it("is offline whenever the browser says there is no network", () => {
    expect(connectionStatus({ online: false, socket: "connected", everConnected: true })).toBe(
      "offline",
    );
    expect(connectionStatus({ online: false, socket: "disconnected", everConnected: false })).toBe(
      "offline",
    );
  });

  it("is connected when the socket is open", () => {
    expect(connectionStatus({ online: true, socket: "connected", everConnected: true })).toBe(
      "connected",
    );
  });

  it("says connecting until the first time it connects, then reconnecting after a drop", () => {
    expect(connectionStatus({ online: true, socket: "connecting", everConnected: false })).toBe(
      "connecting",
    );
    expect(connectionStatus({ online: true, socket: "disconnected", everConnected: false })).toBe(
      "connecting",
    );
    expect(connectionStatus({ online: true, socket: "disconnected", everConnected: true })).toBe(
      "reconnecting",
    );
    expect(connectionStatus({ online: true, socket: "connecting", everConnected: true })).toBe(
      "reconnecting",
    );
  });
});
