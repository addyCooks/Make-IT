import * as Y from "yjs";
import { beforeEach, describe, expect, it } from "vitest";
import { getSceneDoc, readScene } from "@/lib/collab/sceneDoc";
import { createElement } from "@/lib/elements/create";
import { canEditNow, initialAccessState, useAccessStore } from "./accessStore";
import { initialSceneState, sceneBinding, useSceneStore } from "./sceneStore";

const rect = (id: string, x = 0) =>
  createElement("rectangle", { id, x, y: 0, width: 50, height: 40 });
const scene = () => useSceneStore.getState();
const access = () => useAccessStore.getState();
const stored = () => readScene(getSceneDoc(sceneBinding.doc)).map((e) => e.id);

beforeEach(() => {
  sceneBinding.attach(new Y.Doc());
  useSceneStore.setState(initialSceneState);
  useAccessStore.setState(initialAccessState);
});

describe("access", () => {
  it("lets everybody edit a board that has no roles (your own board, a quick room)", () => {
    expect(access().role).toBeNull();
    expect(canEditNow()).toBe(true);
  });

  it("lets owners and editors edit and viewers not", () => {
    access().setRole("owner");
    expect(canEditNow()).toBe(true);
    access().setRole("editor");
    expect(canEditNow()).toBe(true);
    access().setRole("viewer");
    expect(canEditNow()).toBe(false);
  });
});

describe("a viewer can not change the board on their own screen either", () => {
  beforeEach(() => {
    scene().addElements([rect("a"), rect("b", 100)]);
    access().setRole("viewer");
  });

  it("ignores every way of changing the elements", () => {
    const before = scene().elements;
    scene().addElement(rect("c"));
    scene().addElements([rect("d")]);
    scene().updateElement("a", { x: 500 });
    scene().updateElements([{ id: "b", changes: { y: 9 } }]);
    scene().deleteElement("a");
    scene().deleteElements(["a", "b"]);
    scene().reorderElements(["a"], "front");
    scene().replaceElements([]);
    expect(scene().elements).toBe(before);
    expect(stored()).toEqual(["a", "b"]);
  });

  it("does not take a shape that is being drawn", () => {
    scene().setDraft(rect("draft"));
    expect(scene().draft).toBeNull();
    expect(scene().commitDraft()).toBeNull();
    expect(stored()).toEqual(["a", "b"]);
  });

  it("still follows what other people change", () => {
    const theirs = new Y.Doc();
    Y.applyUpdate(theirs, Y.encodeStateAsUpdate(sceneBinding.doc));
    const mine = getSceneDoc(theirs);
    const elements = readScene(mine);
    // somebody else moves a shape
    mine.doc.transact(() => mine.elements.get("a")?.set("x", 321));
    Y.applyUpdate(
      sceneBinding.doc,
      Y.encodeStateAsUpdate(theirs, Y.encodeStateVector(sceneBinding.doc)),
      "remote",
    );
    expect(elements).toHaveLength(2);
    expect(scene().elements.find((e) => e.id === "a")?.x).toBe(321);
  });

  it("can edit again when the role becomes editor", () => {
    access().setRole("editor");
    scene().addElement(rect("c"));
    expect(stored()).toEqual(["a", "b", "c"]);
  });
});
