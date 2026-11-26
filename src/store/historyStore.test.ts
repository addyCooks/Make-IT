import * as Y from "yjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MERGE_WINDOW_MS } from "@/lib/collab/docHistory";
import { createElement } from "@/lib/elements/create";
import { initialHistoryState, selectCanRedo, selectCanUndo, useHistoryStore } from "./historyStore";
import { initialSceneState, sceneBinding, useSceneStore } from "./sceneStore";
import { initialUiState, useUiStore } from "./uiStore";

const history = () => useHistoryStore.getState();
const scene = () => useSceneStore.getState();
const ui = () => useUiStore.getState();
const rect = (id: string, x = 0) =>
  createElement("rectangle", { id, x, y: 0, width: 50, height: 50 });
const live = () => scene().elements.filter((e) => !e.isDeleted);
const xOf = (id: string) => scene().elements.find((e) => e.id === id)?.x;

describe("historyStore", () => {
  beforeEach(() => {
    sceneBinding.attach(new Y.Doc()); // a new document, so a new, empty history
    useSceneStore.setState(initialSceneState);
    useUiStore.setState(initialUiState);
    useHistoryStore.setState(initialHistoryState);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts with nothing to undo or redo", () => {
    expect(selectCanUndo(history())).toBe(false);
    expect(selectCanRedo(history())).toBe(false);
    expect(history().undo()).toBe(false);
    expect(history().redo()).toBe(false);
  });

  describe("batch: one change, one step", () => {
    it("undoes and redoes a whole change at once", () => {
      history().batch(() => scene().addElements([rect("a"), rect("b")]));
      expect(live().map((e) => e.id)).toEqual(["a", "b"]);

      expect(history().undo()).toBe(true);
      expect(live()).toHaveLength(0); // both are taken away by one undo

      expect(history().redo()).toBe(true);
      expect(live().map((e) => e.id)).toEqual(["a", "b"]);
    });

    it("returns what the change returns", () => {
      expect(history().batch(() => 42)).toBe(42);
    });

    it("still records the step when the change throws half way", () => {
      expect(() =>
        history().batch(() => {
          scene().addElement(rect("a"));
          throw new Error("oops");
        }),
      ).toThrow("oops");
      expect(selectCanUndo(history())).toBe(true);
    });

    it("does not record a change that changes nothing", () => {
      scene().addElement(rect("a"));
      history().batch(() => scene().updateElements([{ id: "a", changes: { x: 0 } }]));
      history().batch(() => undefined);
      expect(selectCanUndo(history())).toBe(false);
    });
  });

  describe("begin and commit: a gesture such as a drag is one step", () => {
    it("joins all the changes between them", () => {
      scene().addElement(rect("a"));
      history().begin();
      for (const x of [10, 20, 30]) scene().updateElements([{ id: "a", changes: { x } }]);
      history().commit();

      expect(history().undo()).toBe(true);
      expect(xOf("a")).toBe(0); // straight back to where the drag began
      expect(selectCanUndo(history())).toBe(false);
      expect(history().redo()).toBe(true);
      expect(xOf("a")).toBe(30);
    });

    it("records nothing for a gesture that changed nothing (a plain click)", () => {
      scene().addElement(rect("a"));
      history().begin();
      history().commit();
      expect(selectCanUndo(history())).toBe(false);
    });

    it("does not record a change of the selection alone", () => {
      scene().addElement(rect("a"));
      history().begin();
      ui().setSelection(["a"]);
      history().commit();
      expect(selectCanUndo(history())).toBe(false);
    });

    it("finishes an unfinished gesture when a new one begins, so nothing is lost", () => {
      scene().addElement(rect("a"));
      history().begin();
      scene().updateElements([{ id: "a", changes: { x: 5 } }]);
      history().begin(); // the first gesture never got its commit
      scene().updateElements([{ id: "a", changes: { x: 9 } }]);
      history().commit();

      history().undo();
      expect(xOf("a")).toBe(5);
      history().undo();
      expect(xOf("a")).toBe(0);
    });

    it("commit with no gesture does nothing", () => {
      expect(() => history().commit()).not.toThrow();
      expect(selectCanUndo(history())).toBe(false);
    });
  });

  describe("undo and redo", () => {
    it("steps back through several changes, and forward again", () => {
      scene().addElement(rect("a"));
      for (const x of [10, 20, 30]) {
        history().batch(() => scene().updateElements([{ id: "a", changes: { x } }]));
      }
      history().undo();
      expect(xOf("a")).toBe(20);
      history().undo();
      expect(xOf("a")).toBe(10);
      history().redo();
      expect(xOf("a")).toBe(20);
    });

    it("finishes a gesture that is still going on before it undoes", () => {
      scene().addElement(rect("a"));
      history().begin();
      scene().updateElements([{ id: "a", changes: { x: 40 } }]);
      history().undo(); // the half-finished gesture is the step that is undone
      expect(xOf("a")).toBe(0);
    });

    it("a new change after an undo throws the redo steps away", () => {
      scene().addElement(rect("a"));
      history().batch(() => scene().updateElements([{ id: "a", changes: { x: 10 } }]));
      history().undo();
      expect(selectCanRedo(history())).toBe(true);
      history().batch(() => scene().updateElements([{ id: "a", changes: { x: 77 } }]));
      expect(selectCanRedo(history())).toBe(false);
    });

    it("never lowers the version of an element", () => {
      scene().addElement(rect("a"));
      history().batch(() => scene().updateElements([{ id: "a", changes: { x: 10 } }]));
      const afterChange = scene().elements[0].version;
      history().undo();
      expect(scene().elements[0].version).toBeGreaterThan(afterChange);
      const afterUndo = scene().elements[0].version;
      history().redo();
      expect(scene().elements[0].version).toBeGreaterThan(afterUndo);
    });

    it("brings back what was deleted, and the selection with it", () => {
      scene().addElements([rect("a"), rect("b")]);
      ui().setSelection(["a", "b"]);
      history().batch(() => {
        scene().deleteElements(["a", "b"]);
        ui().clearSelection();
      });
      expect(live()).toHaveLength(0);

      history().undo();
      expect(live().map((e) => e.id)).toEqual(["a", "b"]);
      expect(ui().selectedIds).toEqual(["a", "b"]);
      history().redo();
      expect(live()).toHaveLength(0);
      expect(ui().selectedIds).toEqual([]);
    });

    it("only selects elements that exist and are visible after the step", () => {
      scene().addElement(rect("a"));
      ui().setSelection(["a"]);
      history().batch(() => scene().addElement(rect("b")));
      ui().setSelection(["b"]); // select the new one, then undo its creation
      history().undo();
      expect(ui().selectedIds).toEqual(["a"]); // the selection from before, and "b" is gone
    });

    it("undoes a change of the layer order", () => {
      scene().addElements([rect("a"), rect("b")]);
      history().batch(() => scene().reorderElements(["a"], "front"));
      expect(scene().elements.map((e) => e.id)).toEqual(["b", "a"]);
      history().undo();
      expect(scene().elements.map((e) => e.id)).toEqual(["a", "b"]);
    });
  });

  describe("merging quick changes with the same key", () => {
    it("makes holding down an arrow key one step", () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000);
      scene().addElement(rect("a"));
      for (let i = 1; i <= 5; i++) {
        history().batch(() => scene().updateElements([{ id: "a", changes: { x: i } }]), "nudge");
        vi.advanceTimersByTime(50);
      }
      history().undo();
      expect(xOf("a")).toBe(0);
      expect(selectCanUndo(history())).toBe(false);
    });

    it("starts a new step after a pause", () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000);
      scene().addElement(rect("a"));
      history().batch(() => scene().updateElements([{ id: "a", changes: { x: 1 } }]), "nudge");
      vi.advanceTimersByTime(MERGE_WINDOW_MS + 100);
      history().batch(() => scene().updateElements([{ id: "a", changes: { x: 2 } }]), "nudge");
      history().undo();
      expect(xOf("a")).toBe(1);
    });
  });

  describe("changes outside a step", () => {
    it("cannot be undone (loading a saved board is not an undo step)", () => {
      scene().addElement(rect("loaded"));
      expect(selectCanUndo(history())).toBe(false);
      expect(history().undo()).toBe(false);
      expect(live().map((e) => e.id)).toEqual(["loaded"]);
    });

    it("are not taken back by undoing the step after them", () => {
      scene().addElement(rect("loaded"));
      history().batch(() => scene().addElement(rect("drawn")));
      history().undo();
      expect(live().map((e) => e.id)).toEqual(["loaded"]);
    });
  });

  it("starts again with an empty history when the board is replaced by another document", () => {
    history().batch(() => scene().addElement(rect("a")));
    expect(selectCanUndo(history())).toBe(true);
    sceneBinding.attach(new Y.Doc());
    expect(selectCanUndo(history())).toBe(false);
    expect(selectCanRedo(history())).toBe(false);
  });

  it("tells the screen when undo or redo become possible", () => {
    const seen: boolean[] = [];
    const stop = useHistoryStore.subscribe((state) => seen.push(state.canUndo));
    history().batch(() => scene().addElement(rect("a")));
    history().undo();
    stop();
    expect(seen).toContain(true);
    expect(seen.at(-1)).toBe(false);
  });

  it("clear forgets everything", () => {
    history().batch(() => scene().addElement(rect("a")));
    history().undo();
    history().clear();
    expect(selectCanUndo(history())).toBe(false);
    expect(selectCanRedo(history())).toBe(false);
  });
});
