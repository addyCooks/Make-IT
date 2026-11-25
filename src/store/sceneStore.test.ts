import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { initialSceneState, selectDrawOrder, useSceneStore } from "./sceneStore";

const state = () => useSceneStore.getState();
const rect = (id: string, props = {}) =>
  createElement("rectangle", { x: 0, y: 0, width: 50, height: 50, id, ...props });

describe("sceneStore", () => {
  beforeEach(() => {
    useSceneStore.setState(initialSceneState);
  });

  it("starts with an empty scene and nothing being drawn", () => {
    expect(state().elements).toEqual([]);
    expect(state().draft).toBeNull();
  });

  describe("addElement", () => {
    it("adds on top: later elements are drawn in front", () => {
      state().addElement(rect("a"));
      state().addElement(rect("b"));
      expect(state().elements.map((e) => e.id)).toEqual(["a", "b"]);
    });

    it("keeps earlier elements untouched", () => {
      const a = rect("a");
      state().addElement(a);
      state().addElement(rect("b"));
      expect(state().elements[0]).toBe(a);
    });
  });

  describe("updateElement", () => {
    it("changes the element with that id and bumps its version", () => {
      state().addElement(rect("a"));
      state().addElement(rect("b"));
      state().updateElement("a", { width: 99 });
      expect(state().elements[0]).toMatchObject({ id: "a", width: 99, version: 2 });
      expect(state().elements[1]).toMatchObject({ id: "b", width: 50, version: 1 });
    });

    it("keeps the other elements as the very same objects", () => {
      const b = rect("b");
      state().addElement(rect("a"));
      state().addElement(b);
      state().updateElement("a", { x: 5 });
      expect(state().elements[1]).toBe(b);
    });

    it("does nothing for an unknown id", () => {
      state().addElement(rect("a"));
      const before = state().elements;
      state().updateElement("nope", { x: 5 });
      expect(state().elements).toBe(before);
    });

    it("does not touch the scene when nothing really changes", () => {
      state().addElement(rect("a"));
      const before = state().elements;
      state().updateElement("a", { width: 50 });
      expect(state().elements).toBe(before);
    });
  });

  describe("deleteElement", () => {
    it("hides the element but keeps it in the scene, with a higher version", () => {
      state().addElement(rect("a"));
      state().deleteElement("a");
      expect(state().elements).toHaveLength(1);
      expect(state().elements[0]).toMatchObject({ id: "a", isDeleted: true, version: 2 });
    });

    it("does nothing for an unknown id or an already deleted element", () => {
      state().addElement(rect("a"));
      state().deleteElement("a");
      const before = state().elements;
      state().deleteElement("a");
      state().deleteElement("nope");
      expect(state().elements).toBe(before);
    });
  });

  describe("the draft (the element being drawn)", () => {
    it("is kept apart from the scene until it is finished", () => {
      state().setDraft(rect("d"));
      expect(state().draft?.id).toBe("d");
      expect(state().elements).toEqual([]);
    });

    it("commitDraft moves a good draft into the scene and returns it", () => {
      state().setDraft(rect("d"));
      const committed = state().commitDraft();
      expect(committed?.id).toBe("d");
      expect(state().elements.map((e) => e.id)).toEqual(["d"]);
      expect(state().draft).toBeNull();
    });

    it("commitDraft throws away a draft that is too small (just a click)", () => {
      state().setDraft(rect("d", { width: 0, height: 0 }));
      expect(state().commitDraft()).toBeNull();
      expect(state().elements).toEqual([]);
      expect(state().draft).toBeNull();
    });

    it("commitDraft with no draft does nothing", () => {
      expect(state().commitDraft()).toBeNull();
      expect(state().elements).toEqual([]);
    });

    it("cancelDraft forgets the draft", () => {
      state().setDraft(rect("d"));
      state().cancelDraft();
      expect(state().draft).toBeNull();
      expect(state().elements).toEqual([]);
    });
  });

  describe("selectDrawOrder", () => {
    it("lists the scene's elements back to front, then the draft on top", () => {
      state().addElement(rect("a"));
      state().addElement(rect("b"));
      state().setDraft(rect("d"));
      expect(selectDrawOrder(state()).map((e) => e.id)).toEqual(["a", "b", "d"]);
    });

    it("is just the scene when there is no draft", () => {
      state().addElement(rect("a"));
      expect(selectDrawOrder(state()).map((e) => e.id)).toEqual(["a"]);
    });
  });
});
