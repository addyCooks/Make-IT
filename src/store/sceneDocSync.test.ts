import * as Y from "yjs";
import { beforeEach, describe, expect, it } from "vitest";
import { getSceneDoc, readScene, writeScene } from "@/lib/collab/sceneDoc";
import { createRandom } from "@/lib/dev/stress";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { initialSceneState, sceneBinding, useSceneStore } from "./sceneStore";

const rect = (id: string, x = 0, y = 0) =>
  createElement("rectangle", { id, x, y, width: 50, height: 40 });
const state = () => useSceneStore.getState();
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);
/** What the document holds, as elements. */
const stored = () => readScene(sceneBinding.scene);
const content = (list: readonly SceneElement[]) =>
  list.map((element) => {
    const { version, ...rest } = element;
    void version;
    return rest;
  });

beforeEach(() => {
  sceneBinding.attach(new Y.Doc());
  useSceneStore.setState(initialSceneState);
});

describe("the scene store keeps the Yjs document up to date", () => {
  it("writes added elements, in order", () => {
    state().addElement(rect("a"));
    state().addElements([rect("b"), rect("c")]);
    expect(ids(stored())).toEqual(["a", "b", "c"]);
  });

  it("writes changes and deletions", () => {
    state().addElements([rect("a"), rect("b")]);
    state().updateElement("a", { x: 123 });
    state().deleteElement("b");
    expect(stored()[0].x).toBe(123);
    expect(stored()[1].isDeleted).toBe(true);
  });

  it("writes a change of layers and a replaced list", () => {
    state().addElements([rect("a"), rect("b"), rect("c")]);
    state().reorderElements(["a"], "front");
    expect(ids(stored())).toEqual(["b", "c", "a"]);
    state().replaceElements([rect("x"), rect("y")]);
    expect(ids(stored())).toEqual(["x", "y"]);
    expect(sceneBinding.scene.elements.size).toBe(2);
  });

  it("writes the element that was being drawn when it is committed", () => {
    state().setDraft(rect("d", 5, 5));
    expect(stored()).toEqual([]); // a draft is not shared until it is finished
    state().commitDraft();
    expect(ids(stored())).toEqual(["d"]);
  });

  it("writes the arrows that follow a moved shape", () => {
    const box = createElement("rectangle", { id: "box", x: 0, y: 0, width: 100, height: 100 });
    const arrow = createElement("arrow", {
      id: "arrow",
      x: 200,
      y: 50,
      width: -100,
      height: 0,
      points: [
        { x: 0, y: 0 },
        { x: -100, y: 0 },
      ],
      endBinding: { elementId: "box" },
    });
    state().addElements([box, arrow]);
    state().updateElement("box", { x: 50 });
    expect(content(stored())).toEqual(content(state().elements));
  });

  it("stays equal to the store through a long mix of changes", () => {
    const random = createRandom(42);
    const known: string[] = [];
    for (let step = 0; step < 300; step++) {
      const pick = random();
      if (pick < 0.3 || known.length === 0) {
        const id = `e${step}`;
        known.push(id);
        state().addElement(rect(id, random() * 500, random() * 500));
      } else if (pick < 0.6) {
        state().updateElement(known[Math.floor(random() * known.length)], { x: random() * 900 });
      } else if (pick < 0.7) {
        state().deleteElement(known[Math.floor(random() * known.length)]);
      } else if (pick < 0.85) {
        const some = known.filter(() => random() < 0.2);
        state().reorderElements(some, random() < 0.5 ? "front" : "back");
      } else if (pick < 0.9) {
        state().replaceElements(state().elements.filter(() => random() < 0.9));
        known.length = 0;
        known.push(...state().elements.map((e) => e.id));
      } else {
        state().updateElements(
          known.slice(0, 5).map((id) => ({ id, changes: { y: random() * 300 } })),
        );
      }
      expect(content(stored())).toEqual(content(state().elements));
    }
  });

  it("puts the document right when the store was reset behind its back", () => {
    state().addElements([rect("old-1"), rect("old-2")]);
    useSceneStore.setState(initialSceneState);
    state().addElement(rect("fresh"));
    expect(ids(stored())).toEqual(["fresh"]);
  });
});

describe("the scene store follows the document", () => {
  it("shows what other people draw", () => {
    state().addElement(rect("mine"));
    const theirs = new Y.Doc();
    Y.applyUpdate(theirs, Y.encodeStateAsUpdate(sceneBinding.doc));
    const scene = getSceneDoc(theirs);
    writeScene(scene, readScene(scene), [...readScene(scene), rect("theirs", 300, 0)]);
    Y.applyUpdate(sceneBinding.doc, Y.encodeStateAsUpdate(theirs), "remote");
    expect(ids(state().elements)).toEqual(["mine", "theirs"]);
  });

  it("shows another document when it is attached, and writes to that one from then on", () => {
    state().addElement(rect("alone"));
    const room = new Y.Doc();
    writeScene(getSceneDoc(room), [], [rect("in-room")]);
    sceneBinding.attach(room);
    expect(ids(state().elements)).toEqual(["in-room"]);
    state().addElement(rect("more"));
    expect(ids(readScene(getSceneDoc(room)))).toEqual(["in-room", "more"]);
  });

  it("has a draft that stays private", () => {
    state().setDraft(rect("d"));
    expect(stored()).toEqual([]);
    state().cancelDraft();
    expect(state().draft).toBeNull();
  });
});
