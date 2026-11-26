import * as Y from "yjs";
import { describe, expect, it } from "vitest";
import { generateStressShapes, stressArea } from "@/lib/dev/stress";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { LOCAL_ORIGIN, getSceneDoc, readScene, writeScene } from "./sceneDoc";

const rect = (id: string, x = 0, y = 0, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x, y, width: 50, height: 40, ...props });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);
/** An element without its version, which is not shared (each browser counts its own). */
const content = (element: SceneElement) => {
  const { version, ...rest } = element;
  void version;
  return rest;
};

function newScene() {
  return getSceneDoc(new Y.Doc());
}

/** Lets two documents see everything the other one has. */
function exchange(a: Y.Doc, b: Y.Doc) {
  const fromA = Y.encodeStateAsUpdate(a, Y.encodeStateVector(b));
  const fromB = Y.encodeStateAsUpdate(b, Y.encodeStateVector(a));
  Y.applyUpdate(b, fromA, "remote");
  Y.applyUpdate(a, fromB, "remote");
}

describe("writeScene and readScene", () => {
  it("round-trips every kind of element", () => {
    const shapes = generateStressShapes(300, {
      seed: 3,
      area: stressArea(300, { x: 0, y: 0 }),
    });
    const scene = newScene();
    writeScene(scene, [], shapes);
    expect(readScene(scene).map(content)).toEqual(shapes.map(content));
  });

  it("starts an element at version 1 and does not share versions", () => {
    const scene = newScene();
    writeScene(scene, [], [rect("a", 0, 0, { version: 7 })]);
    expect(readScene(scene)[0].version).toBe(1);
    expect(scene.elements.get("a")?.has("version")).toBe(false);
  });

  it("is empty for an empty document", () => {
    expect(readScene(newScene())).toEqual([]);
  });

  it("writes in one transaction that carries the local origin", () => {
    const scene = newScene();
    const origins: unknown[] = [];
    scene.doc.on("afterTransaction", (tr: Y.Transaction) => origins.push(tr.origin));
    writeScene(scene, [], [rect("a"), rect("b"), rect("c")]);
    expect(origins).toEqual([LOCAL_ORIGIN]);
  });

  it("writes only the fields that changed", () => {
    const scene = newScene();
    const a = rect("a", 10, 20);
    writeScene(scene, [], [a]);
    const changedKeys: string[] = [];
    scene.elements.observeDeep((events) =>
      events.forEach((event) => {
        if (event instanceof Y.YMapEvent && event.path.length === 1) {
          event.keysChanged.forEach((key) => changedKeys.push(key));
        }
      }),
    );
    writeScene(scene, [a], [{ ...a, x: 99, version: 2 }]);
    expect(changedKeys).toEqual(["x"]);
    expect(readScene(scene)[0].x).toBe(99);
  });

  it("writes nothing for elements that are the very same objects", () => {
    const scene = newScene();
    const list = [rect("a"), rect("b")];
    writeScene(scene, [], list);
    let transactions = 0;
    scene.doc.on("afterTransaction", () => transactions++);
    writeScene(scene, list, list);
    writeScene(scene, list, [...list]);
    expect(transactions).toBe(0);
  });

  it("removes elements that are no longer in the list", () => {
    const scene = newScene();
    const a = rect("a");
    const b = rect("b");
    writeScene(scene, [], [a, b]);
    writeScene(scene, [a, b], [a]);
    expect(ids(readScene(scene))).toEqual(["a"]);
    expect(scene.elements.has("b")).toBe(false);
    expect(scene.order.toArray()).toEqual(["a"]);
  });

  it("keeps deleted elements, as hidden ones", () => {
    const scene = newScene();
    const a = rect("a");
    writeScene(scene, [], [a]);
    writeScene(scene, [a], [{ ...a, isDeleted: true, version: 2 }]);
    expect(readScene(scene)[0].isDeleted).toBe(true);
  });

  it("removes a field that an element no longer has", () => {
    const scene = newScene();
    const a = rect("a");
    const withExtra = { ...a, extra: 5 } as unknown as SceneElement;
    writeScene(scene, [], [withExtra]);
    expect(scene.elements.get("a")?.has("extra")).toBe(true);
    writeScene(scene, [withExtra], [a]);
    expect(scene.elements.get("a")?.has("extra")).toBe(false);
  });

  describe("the stacking order", () => {
    it("follows the list, also after elements are added in the middle of it", () => {
      const scene = newScene();
      const [a, b, c] = [rect("a"), rect("b"), rect("c")];
      writeScene(scene, [], [a, c]);
      writeScene(scene, [a, c], [a, b, c]);
      expect(ids(readScene(scene))).toEqual(["a", "b", "c"]);
    });

    it("follows a change of layers", () => {
      const scene = newScene();
      const [a, b, c] = [rect("a"), rect("b"), rect("c")];
      writeScene(scene, [], [a, b, c]);
      writeScene(scene, [a, b, c], [c, a, b]);
      expect(ids(readScene(scene))).toEqual(["c", "a", "b"]);
      writeScene(scene, [c, a, b], [b, c, a]);
      expect(ids(readScene(scene))).toEqual(["b", "c", "a"]);
      expect(scene.order.toArray()).toHaveLength(3);
    });

    it("still lists an element that is missing from the order, at the end", () => {
      const scene = newScene();
      writeScene(scene, [], [rect("a"), rect("b")]);
      scene.order.delete(0, 1); // "a" is in the map but not in the order any more
      expect(ids(readScene(scene))).toEqual(["b", "a"]);
    });

    it("ignores an id in the order that has no element, and an id that is listed twice", () => {
      const scene = newScene();
      writeScene(scene, [], [rect("a"), rect("b")]);
      scene.order.push(["ghost", "a"]);
      expect(ids(readScene(scene))).toEqual(["a", "b"]);
    });
  });

  describe("reading what other people wrote", () => {
    it("skips an element that is broken instead of failing", () => {
      const scene = newScene();
      writeScene(scene, [], [rect("good")]);
      const bad = new Y.Map<unknown>();
      scene.doc.transact(() => {
        scene.elements.set("bad", bad);
        bad.set("id", "bad");
        bad.set("type", "rectangle");
        bad.set("x", "not a number");
        scene.order.push(["bad"]);
      });
      expect(ids(readScene(scene))).toEqual(["good"]);
    });

    it("skips something that is not an element at all", () => {
      const scene = newScene();
      writeScene(scene, [], [rect("good")]);
      scene.doc.transact(() => {
        (scene.elements as unknown as Y.Map<unknown>).set("odd", 42);
        scene.order.push(["odd"]);
      });
      expect(ids(readScene(scene))).toEqual(["good"]);
    });
  });

  describe("keeping the elements that did not change", () => {
    it("gives back the very same object for an element that is the same, and bumps the version of one that changed", () => {
      const scene = newScene();
      const a = rect("a");
      const b = rect("b");
      writeScene(scene, [], [a, b]);
      const first = readScene(scene);
      writeScene(scene, [a, b], [a, { ...b, x: 500, version: 2 }]);
      const second = readScene(scene, first);
      expect(second[0]).toBe(first[0]);
      expect(second[1]).not.toBe(first[1]);
      expect(second[1].x).toBe(500);
      expect(second[1].version).toBe(first[1].version + 1);
    });

    it("also keeps the same list when nothing changed", () => {
      const scene = newScene();
      writeScene(scene, [], [rect("a"), rect("b")]);
      const first = readScene(scene);
      expect(readScene(scene, first)).toBe(first);
    });
  });
});

describe("two people editing the same board", () => {
  function twoBoards() {
    const a = newScene();
    const b = newScene();
    const start = [rect("shape", 0, 0), rect("other", 200, 0)];
    writeScene(a, [], start);
    exchange(a.doc, b.doc);
    return { a, b, start };
  }

  it("sees a shape that the other one drew", () => {
    const { a, b, start } = twoBoards();
    const drawn = rect("new", 300, 300);
    writeScene(a, start, [...start, drawn]);
    exchange(a.doc, b.doc);
    expect(ids(readScene(b))).toEqual(["shape", "other", "new"]);
  });

  it("keeps both changes when two people change different things on the same shape", () => {
    const { a, b, start } = twoBoards();
    const [shape, other] = start;
    writeScene(a, start, [{ ...shape, x: 40, version: 2 }, other]); // A moves it
    writeScene(b, start, [{ ...shape, strokeColor: "#e03131", version: 2 }, other]); // B recolours it
    exchange(a.doc, b.doc);
    for (const scene of [a, b]) {
      const merged = readScene(scene)[0];
      expect(merged.x).toBe(40);
      expect(merged.strokeColor).toBe("#e03131");
    }
  });

  it("ends up with the same position for both when two people move the same shape at once", () => {
    const { a, b, start } = twoBoards();
    const [shape, other] = start;
    writeScene(a, start, [{ ...shape, x: 100, y: 100, version: 2 }, other]);
    writeScene(b, start, [{ ...shape, x: -50, y: 70, version: 2 }, other]);
    exchange(a.doc, b.doc);
    const seenByA = readScene(a)[0];
    const seenByB = readScene(b)[0];
    expect(content(seenByA)).toEqual(content(seenByB));
    expect([100, -50]).toContain(seenByA.x);
    expect(readScene(a)).toHaveLength(2);
  });

  it("keeps both new shapes when two people draw at the same time, in the same order for both", () => {
    const { a, b, start } = twoBoards();
    writeScene(a, start, [...start, rect("from-a", 10, 10)]);
    writeScene(b, start, [...start, rect("from-b", 20, 20)]);
    exchange(a.doc, b.doc);
    expect(ids(readScene(a))).toEqual(ids(readScene(b)));
    expect(ids(readScene(a)).sort()).toEqual(["from-a", "from-b", "other", "shape"]);
  });

  it("does not lose or double any shape when both change the layers at once", () => {
    const { a, b, start } = twoBoards();
    const [shape, other] = start;
    writeScene(a, start, [other, shape]);
    writeScene(b, start, [other, shape]);
    exchange(a.doc, b.doc);
    expect(ids(readScene(a))).toEqual(ids(readScene(b)));
    expect(ids(readScene(a)).sort()).toEqual(["other", "shape"]);
  });

  it("lets one person delete a shape that the other is moving", () => {
    const { a, b, start } = twoBoards();
    const [shape, other] = start;
    writeScene(a, start, [other]); // A removes the shape
    writeScene(b, start, [{ ...shape, x: 77, version: 2 }, other]); // B moves it
    exchange(a.doc, b.doc);
    expect(ids(readScene(a))).toEqual(ids(readScene(b)));
    expect(ids(readScene(a))).not.toContain("shape");
  });
});
