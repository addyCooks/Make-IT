import * as Y from "yjs";
import { describe, expect, it, vi } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { createSceneBinding } from "./binding";
import { LOCAL_ORIGIN, UNTRACKED_ORIGIN, getSceneDoc, readScene, writeScene } from "./sceneDoc";

const rect = (id: string, x = 0, y = 0, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x, y, width: 50, height: 40, ...props });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);

/** A stand-in for the scene store: it just holds the list and counts how often it is told to change. */
function host() {
  const state = { elements: [] as readonly SceneElement[], changes: 0 };
  return {
    state,
    getElements: () => state.elements,
    setElements: (elements: readonly SceneElement[]) => {
      state.elements = elements;
      state.changes++;
    },
  };
}

/** Another person's copy of the board, and a way to send what they did to a binding. */
function peer(from: Y.Doc) {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(from));
  const scene = getSceneDoc(doc);
  let elements = readScene(scene);
  return {
    scene,
    edit(next: readonly SceneElement[]) {
      const before = Y.encodeStateVector(doc);
      writeScene(scene, elements, next);
      elements = [...next];
      return Y.encodeStateAsUpdate(doc, before);
    },
  };
}

function setup(initial: readonly SceneElement[] = []) {
  const h = host();
  const binding = createSceneBinding(h);
  if (initial.length > 0) {
    binding.write(initial);
    h.setElements(initial);
    h.state.changes = 0;
  }
  return { h, binding };
}

describe("createSceneBinding: what this browser does", () => {
  it("writes local changes into the document and does not hand them back", () => {
    const { h, binding } = setup();
    const a = rect("a");
    binding.write([a]);
    expect(ids(readScene(binding.scene))).toEqual(["a"]);
    expect(h.state.changes).toBe(0);
  });
});

describe("createSceneBinding: the origin of this browser's writes", () => {
  it("writes with the local origin by default", () => {
    const { binding } = setup();
    const origins: unknown[] = [];
    binding.doc.on("afterTransaction", (tr: Y.Transaction) => origins.push(tr.origin));
    binding.write([rect("a")]);
    expect(origins).toEqual([LOCAL_ORIGIN]);
  });

  it("asks the origin provider each time, so changes outside an undo step can be kept out of the history", () => {
    const { binding } = setup();
    let origin: unknown = UNTRACKED_ORIGIN;
    binding.setOriginProvider(() => origin);
    const origins: unknown[] = [];
    binding.doc.on("afterTransaction", (tr: Y.Transaction) => origins.push(tr.origin));
    const a = rect("a");
    binding.write([a]);
    origin = LOCAL_ORIGIN;
    binding.write([a, rect("b")]);
    expect(origins).toEqual([UNTRACKED_ORIGIN, LOCAL_ORIGIN]);
  });

  it("does not read back its own writes, whichever of the two origins they have", () => {
    const { h, binding } = setup();
    binding.setOriginProvider(() => UNTRACKED_ORIGIN);
    binding.write([rect("a")]);
    expect(h.state.changes).toBe(0);
  });
});

describe("createSceneBinding: when the store was changed behind its back", () => {
  it("writes the whole difference to the document, so the document ends up equal to the list", () => {
    const { h, binding } = setup([rect("old-1"), rect("old-2")]);
    // somebody swaps the list in the store without telling the binding (a test, a reset)
    const fresh = [rect("new-1")];
    h.setElements(fresh);
    binding.write(fresh);
    expect(ids(readScene(binding.scene))).toEqual(["new-1"]);
    expect(binding.scene.elements.size).toBe(1);
  });
});

describe("createSceneBinding: what other people do", () => {
  it("shows a shape that somebody else drew", () => {
    const { h, binding } = setup([rect("a")]);
    const other = peer(binding.doc);
    Y.applyUpdate(binding.doc, other.edit([rect("a"), rect("b", 100, 100)]), "remote");
    expect(ids(h.state.elements)).toEqual(["a", "b"]);
    expect(h.state.elements[1].x).toBe(100);
  });

  it("changes only the element that was changed, and keeps the others as they were", () => {
    const { h, binding } = setup([rect("a"), rect("b", 200, 0)]);
    const before = h.state.elements;
    const other = peer(binding.doc);
    const [a, b] = readScene(other.scene);
    Y.applyUpdate(binding.doc, other.edit([a, { ...b, x: 999 }]), "remote");
    expect(h.state.elements[0]).toBe(before[0]);
    expect(h.state.elements[1]).not.toBe(before[1]);
    expect(h.state.elements[1].x).toBe(999);
    expect(h.state.elements[1].version).toBe(before[1].version + 1);
  });

  it("tells the store once for a change that touches several elements", () => {
    const { h, binding } = setup([rect("a"), rect("b"), rect("c")]);
    const other = peer(binding.doc);
    const moved = readScene(other.scene).map((e) => ({ ...e, y: 50 }));
    Y.applyUpdate(binding.doc, other.edit(moved), "remote");
    expect(h.state.changes).toBe(1);
    expect(h.state.elements.every((e) => e.y === 50)).toBe(true);
  });

  it("follows removals and changes of the stacking order", () => {
    const { h, binding } = setup([rect("a"), rect("b"), rect("c")]);
    const other = peer(binding.doc);
    const [a, b, c] = readScene(other.scene);
    Y.applyUpdate(binding.doc, other.edit([c, a]), "remote");
    expect(ids(h.state.elements)).toEqual(["c", "a"]);
    Y.applyUpdate(binding.doc, other.edit([a, c, b]), "remote");
    expect(ids(h.state.elements)).toEqual(["a", "c", "b"]);
  });

  it("does not touch the store for a change that leaves everything as it was", () => {
    const { h, binding } = setup([rect("a")]);
    const other = peer(binding.doc);
    const [a] = readScene(other.scene);
    // the other person sets the same x again: a new write, but the same content
    other.scene.doc.transact(() => other.scene.elements.get("a")?.set("x", a.x));
    Y.applyUpdate(binding.doc, Y.encodeStateAsUpdate(other.scene.doc), "remote");
    expect(h.state.changes).toBe(0);
  });

  it("ignores an element that is broken and keeps working", () => {
    const { h, binding } = setup([rect("a")]);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const other = peer(binding.doc);
    other.scene.doc.transact(() => {
      const bad = new Y.Map<unknown>();
      other.scene.elements.set("bad", bad);
      bad.set("id", "bad");
      bad.set("type", "nonsense");
      other.scene.order.push(["bad"]);
    });
    Y.applyUpdate(binding.doc, Y.encodeStateAsUpdate(other.scene.doc), "remote");
    expect(ids(h.state.elements)).toEqual(["a"]);
    warn.mockRestore();
  });

  it("also applies changes that come from the undo manager (they are not this browser's own writes)", () => {
    const { h, binding } = setup([rect("a")]);
    const other = peer(binding.doc);
    const update = other.edit([rect("a", 300, 0)]);
    Y.applyUpdate(binding.doc, update, "some-undo-manager");
    expect(h.state.elements[0].x).toBe(300);
  });
});

describe("createSceneBinding: switching to another document", () => {
  it("shows what the other document holds and keeps elements that are the same", () => {
    const { h, binding } = setup([rect("a"), rect("b")]);
    const before = h.state.elements;
    const room = new Y.Doc();
    writeScene(getSceneDoc(room), [], [...before, rect("c")]); // a and b exactly as they are here
    binding.attach(room);
    expect(ids(h.state.elements)).toEqual(["a", "b", "c"]);
    expect(h.state.elements[0]).toBe(before[0]);
    expect(binding.doc).toBe(room);
  });

  it("stops listening to the old document", () => {
    const { h, binding } = setup([rect("a")]);
    const old = binding.doc;
    binding.attach(new Y.Doc());
    expect(h.state.elements).toEqual([]);
    const changes = h.state.changes;
    const other = peer(old);
    Y.applyUpdate(old, other.edit([rect("a"), rect("z")]), "remote");
    expect(h.state.changes).toBe(changes);
    expect(h.state.elements).toEqual([]);
  });

  it("listens to the new document", () => {
    const { h, binding } = setup();
    const room = new Y.Doc();
    binding.attach(room);
    const other = peer(room);
    Y.applyUpdate(room, other.edit([rect("x")]), "remote");
    expect(ids(h.state.elements)).toEqual(["x"]);
  });

  it("lets others know that the document changed", () => {
    const { binding } = setup();
    const seen: Y.Doc[] = [];
    const stop = binding.onAttach((scene) => seen.push(scene.doc));
    const room = new Y.Doc();
    binding.attach(room);
    stop();
    binding.attach(new Y.Doc());
    expect(seen).toEqual([room]);
  });

  it("also shows a document that fills up later (the saved copy loading, the server answering)", () => {
    const { h, binding } = setup();
    const room = new Y.Doc();
    binding.attach(room);
    const source = new Y.Doc();
    writeScene(getSceneDoc(source), [], [rect("late-1"), rect("late-2")]);
    Y.applyUpdate(room, Y.encodeStateAsUpdate(source), "indexeddb");
    expect(ids(h.state.elements)).toEqual(["late-1", "late-2"]);
  });
});
