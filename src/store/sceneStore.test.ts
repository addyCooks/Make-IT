import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { normalizePoints, toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement } from "@/lib/elements/types";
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

    it("also makes attached arrows follow the element that changed", () => {
      const shape = rect("shape", { x: 300, y: 0, width: 100, height: 100 });
      const arrow = createElement("arrow", {
        id: "arrow",
        ...normalizePoints([
          { x: 0, y: 50 },
          { x: 296, y: 50 },
        ]),
        endBinding: { elementId: "shape" },
      });
      state().addElements([shape, arrow]);
      state().updateElement("shape", { x: 500 });
      const moved = state().elements.find((e) => e.id === "arrow") as LinearElement;
      expect(toAbsolutePoints(moved)[1].x).toBeGreaterThan(450);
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

  describe("addElements", () => {
    it("adds several elements on top, in the order given", () => {
      state().addElement(rect("a"));
      state().addElements([rect("b"), rect("c")]);
      expect(state().elements.map((e) => e.id)).toEqual(["a", "b", "c"]);
    });
  });

  describe("updateElements", () => {
    it("applies every patch in one go", () => {
      state().addElements([rect("a"), rect("b")]);
      state().updateElements([
        { id: "a", changes: { x: 10 } },
        { id: "b", changes: { y: 20 } },
      ]);
      expect(state().elements[0]).toMatchObject({ x: 10, version: 2 });
      expect(state().elements[1]).toMatchObject({ y: 20, version: 2 });
    });

    it("does not touch the scene when nothing really changes", () => {
      state().addElement(rect("a"));
      const before = state().elements;
      state().updateElements([{ id: "a", changes: { x: 0 } }]);
      state().updateElements([]);
      expect(state().elements).toBe(before);
    });

    it("makes arrows that are attached to a changed shape follow it", () => {
      const left = rect("left", { x: 0, y: 0, width: 100, height: 100 });
      const right = rect("right", { x: 300, y: 0, width: 100, height: 100 });
      const arrow = createElement("arrow", {
        id: "arrow",
        ...normalizePoints([
          { x: 104, y: 50 },
          { x: 296, y: 50 },
        ]),
        startBinding: { elementId: "left" },
        endBinding: { elementId: "right" },
      });
      state().addElements([left, right, arrow]);

      state().updateElements([{ id: "right", changes: { y: 200 } }]); // right's centre is now (350, 250)

      const moved = state().elements.find((e) => e.id === "arrow") as LinearElement;
      const end = toAbsolutePoints(moved)[1];
      expect(end.x).toBeLessThan(300); // it stops short of the left edge of the moved shape...
      expect(end.x).toBeGreaterThan(290);
      expect(end.y).toBeGreaterThan(200); // ...which is now lower down
      expect(moved.version).toBeGreaterThan(1);
    });
  });

  describe("deleteElements", () => {
    it("hides all the elements but keeps them in the scene", () => {
      state().addElements([rect("a"), rect("b"), rect("c")]);
      state().deleteElements(["a", "c"]);
      expect(state().elements.map((e) => e.isDeleted)).toEqual([true, false, true]);
      expect(state().elements).toHaveLength(3);
    });

    it("lets go of arrows that were attached to a deleted shape", () => {
      const shape = rect("shape", { x: 0, y: 0, width: 100, height: 100 });
      const arrow = createElement("arrow", {
        id: "arrow",
        ...normalizePoints([
          { x: 104, y: 50 },
          { x: 300, y: 50 },
        ]),
        startBinding: { elementId: "shape" },
      });
      state().addElements([shape, arrow]);
      state().deleteElements(["shape"]);
      const result = state().elements.find((e) => e.id === "arrow") as LinearElement;
      expect(result.isDeleted).toBe(false);
      expect(result.startBinding).toBeNull();
    });
  });

  describe("replaceElements", () => {
    it("swaps the whole list for another one", () => {
      state().addElement(rect("a"));
      const next = [rect("x"), rect("y")];
      state().replaceElements(next);
      expect(state().elements).toBe(next);
    });
  });

  describe("reorderElements", () => {
    it("moves the picked elements in the stack", () => {
      state().addElements([rect("a"), rect("b"), rect("c")]);
      state().reorderElements(["a"], "front");
      expect(state().elements.map((e) => e.id)).toEqual(["b", "c", "a"]);
      state().reorderElements(["c"], "back");
      expect(state().elements.map((e) => e.id)).toEqual(["c", "b", "a"]);
    });

    it("keeps the same list when the order does not change", () => {
      state().addElements([rect("a"), rect("b")]);
      const before = state().elements;
      state().reorderElements(["b"], "front");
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
