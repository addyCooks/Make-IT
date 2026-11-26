import * as Y from "yjs";
import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { clearBoard, openBoard } from "./boardActions";
import { initialHistoryState, selectCanUndo, useHistoryStore } from "./historyStore";
import { initialSceneState, sceneBinding, useSceneStore } from "./sceneStore";
import { initialUiState, useUiStore } from "./uiStore";
import { initialViewportState, useViewportStore } from "./viewportStore";

const scene = () => useSceneStore.getState();
const ui = () => useUiStore.getState();
const history = () => useHistoryStore.getState();
const rect = (id: string, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 100, height: 50, ...props });
const liveIds = () =>
  scene()
    .elements.filter((e) => !e.isDeleted)
    .map((e) => e.id);

describe("boardActions", () => {
  beforeEach(() => {
    sceneBinding.attach(new Y.Doc()); // a new document, so a new, empty history
    useSceneStore.setState(initialSceneState);
    useUiStore.setState(initialUiState);
    useHistoryStore.setState(initialHistoryState);
    useViewportStore.setState(initialViewportState);
  });

  describe("clearBoard", () => {
    it("removes everything and the selection, as one step that can be undone", () => {
      scene().addElements([rect("a"), rect("b"), rect("c")]);
      ui().setSelection(["a", "b"]);

      clearBoard();
      expect(liveIds()).toEqual([]);
      expect(ui().selectedIds).toEqual([]);

      history().undo();
      expect(liveIds()).toEqual(["a", "b", "c"]);
      expect(ui().selectedIds).toEqual(["a", "b"]);
      expect(selectCanUndo(history())).toBe(false); // one step was enough
    });

    it("records nothing when the board is already empty", () => {
      clearBoard();
      expect(selectCanUndo(history())).toBe(false);
    });
  });

  describe("openBoard", () => {
    const screen = { width: 1000, height: 600 };

    it("replaces the board with the elements, as one step that can be undone", () => {
      scene().addElements([rect("old1"), rect("old2")]);
      openBoard([rect("new1"), rect("new2"), rect("new3")], screen);
      expect(liveIds()).toEqual(["new1", "new2", "new3"]);

      history().undo();
      expect(liveIds()).toEqual(["old1", "old2"]);
      history().redo();
      expect(liveIds()).toEqual(["new1", "new2", "new3"]);
    });

    it("works when the file has elements with the same ids as the board (a board saved and opened again)", () => {
      scene().addElement(rect("a", { x: 5 }));
      openBoard([rect("a", { x: 99 })], screen);
      const copies = scene().elements.filter((e) => e.id === "a");
      expect(copies).toHaveLength(1); // not two elements with one id
      expect(copies[0]).toMatchObject({ x: 99, isDeleted: false });
    });

    it("never lowers the version of an element that is replaced", () => {
      scene().addElement(rect("a"));
      scene().updateElements([{ id: "a", changes: { x: 10 } }]);
      scene().updateElements([{ id: "a", changes: { x: 20 } }]);
      const before = scene().elements[0].version;
      openBoard([rect("a", { version: 1 })], screen);
      expect(scene().elements.find((e) => e.id === "a")!.version).toBeGreaterThan(before);
    });

    it("clears the selection", () => {
      scene().addElement(rect("a"));
      ui().setSelection(["a"]);
      openBoard([rect("b")], screen);
      expect(ui().selectedIds).toEqual([]);
    });

    it("shows what was opened: the view fits it", () => {
      openBoard([rect("far", { x: 5000, y: 3000 })], screen);
      const { viewport } = useViewportStore.getState();
      // the middle of the rectangle (5050, 3025) is in the middle of the screen
      expect((5050 - viewport.x) * viewport.zoom).toBeCloseTo(500);
      expect((3025 - viewport.y) * viewport.zoom).toBeCloseTo(300);
    });

    it("leaves the view alone when it has no screen size or the board is empty", () => {
      useViewportStore.getState().setViewport({ x: 7, y: 8, zoom: 2 });
      openBoard([rect("a", { x: 5000 })], null);
      expect(useViewportStore.getState().viewport).toEqual({ x: 7, y: 8, zoom: 2 });
      openBoard([], screen);
      expect(useViewportStore.getState().viewport).toEqual({ x: 7, y: 8, zoom: 2 });
    });

    it("opening an empty board clears the board", () => {
      scene().addElement(rect("a"));
      openBoard([], screen);
      expect(liveIds()).toEqual([]);
      history().undo();
      expect(liveIds()).toEqual(["a"]);
    });
  });
});
