import * as Y from "yjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateStressShapes, stressArea } from "@/lib/dev/stress";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import {
  HISTORY_LIMIT,
  MERGE_WINDOW_MS,
  createDocHistory,
  type DocHistory,
  type DocHistoryIO,
} from "./docHistory";
import { UNTRACKED_ORIGIN, getSceneDoc, readScene, writeScene, type SceneDoc } from "./sceneDoc";

const rect = (id: string, x = 0, y = 0, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x, y, width: 50, height: 40, ...props });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);

/** One person: their copy of the board, what they have selected, and their own undo history. */
function person() {
  const scene = getSceneDoc(new Y.Doc());
  const selection = { ids: [] as string[] };
  const io: DocHistoryIO = {
    getSelection: () => selection.ids,
    setSelection: (next) => {
      selection.ids = [...next];
    },
    isVisible: (id) => {
      const element = readScene(scene).find((e) => e.id === id);
      return element !== undefined && !element.isDeleted;
    },
  };
  const history = createDocHistory(scene, io);
  return {
    scene,
    selection,
    history,
    elements: () => readScene(scene),
    /** This person changes the board (as one step, like a drag or a delete would). */
    edit(change: (current: SceneElement[]) => SceneElement[], key?: string) {
      history.batch(() => writeScene(scene, readScene(scene), change(readScene(scene))), key);
    },
  };
}

/** Sends everything each person has done to the other one. */
function sync(a: SceneDoc, b: SceneDoc) {
  Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc, Y.encodeStateVector(b.doc)), "remote");
  Y.applyUpdate(a.doc, Y.encodeStateAsUpdate(b.doc, Y.encodeStateVector(a.doc)), "remote");
}

afterEach(() => {
  vi.useRealTimers();
});

describe("one person's history", () => {
  it("starts with nothing to undo or redo", () => {
    const me = person();
    expect(me.history.canUndo).toBe(false);
    expect(me.history.canRedo).toBe(false);
    expect(me.history.undo()).toBe(false);
    expect(me.history.redo()).toBe(false);
  });

  it("undoes and redoes a step, and an added shape comes back exactly as it was", () => {
    const me = person();
    const shapes = generateStressShapes(40, { seed: 1, area: stressArea(40, { x: 0, y: 0 }) });
    me.edit(() => shapes);
    const added = me.elements();
    expect(me.history.undo()).toBe(true);
    expect(me.elements()).toEqual([]);
    expect(me.history.canRedo).toBe(true);
    expect(me.history.redo()).toBe(true);
    expect(me.elements().map(({ version, ...rest }) => (void version, rest))).toEqual(
      added.map(({ version, ...rest }) => (void version, rest)),
    );
  });

  it("makes everything between begin and commit one step", () => {
    const me = person();
    me.edit(() => [rect("a")]);
    me.history.begin();
    for (const x of [10, 20, 30]) {
      writeScene(
        me.scene,
        readScene(me.scene),
        readScene(me.scene).map((e) => ({ ...e, x })),
      );
    }
    me.history.commit();
    me.history.undo();
    expect(me.elements()[0].x).toBe(0);
    expect(me.history.canUndo).toBe(true); // the step that added the shape is still there
    me.history.redo();
    expect(me.elements()[0].x).toBe(30);
  });

  it("records nothing for a step that changed nothing", () => {
    const me = person();
    me.history.begin();
    me.history.commit();
    me.history.batch(() => undefined);
    expect(me.history.canUndo).toBe(false);
  });

  it("finishes a step that is still open when a new one begins, and before undoing", () => {
    const me = person();
    me.edit(() => [rect("a")]);
    me.history.begin();
    writeScene(me.scene, readScene(me.scene), [{ ...readScene(me.scene)[0], x: 5 }]);
    me.history.begin(); // the first one never got its commit
    writeScene(me.scene, readScene(me.scene), [{ ...readScene(me.scene)[0], x: 9 }]);
    me.history.commit();
    me.history.undo();
    expect(me.elements()[0].x).toBe(5);
    me.history.undo();
    expect(me.elements()[0].x).toBe(0);
  });

  it("throws the redo steps away when something new is done", () => {
    const me = person();
    me.edit(() => [rect("a")]);
    me.history.undo();
    expect(me.history.canRedo).toBe(true);
    me.edit(() => [rect("b")]);
    expect(me.history.canRedo).toBe(false);
  });

  it("still records the step when the change throws half way", () => {
    const me = person();
    expect(() =>
      me.history.batch(() => {
        writeScene(me.scene, [], [rect("a")]);
        throw new Error("oops");
      }),
    ).toThrow("oops");
    expect(me.history.canUndo).toBe(true);
  });

  it("does not record changes made with the untracked origin, and says whether a step is open", () => {
    const me = person();
    expect(me.history.stepOpen).toBe(false);
    writeScene(me.scene, [], [rect("loaded")], UNTRACKED_ORIGIN);
    expect(me.history.canUndo).toBe(false);
    me.history.begin();
    expect(me.history.stepOpen).toBe(true);
    me.history.commit();
    expect(me.history.stepOpen).toBe(false);
  });

  it("clear forgets everything", () => {
    const me = person();
    me.edit(() => [rect("a")]);
    me.history.undo();
    me.history.clear();
    expect(me.history.canUndo).toBe(false);
    expect(me.history.canRedo).toBe(false);
  });

  it("keeps only the latest steps", () => {
    const me = person();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) me.edit((list) => [...list, rect(`e${i}`)]);
    let undone = 0;
    while (me.history.undo()) undone++;
    expect(undone).toBe(HISTORY_LIMIT);
    expect(me.elements()).toHaveLength(20);
  });

  describe("merging quick steps with the same key (holding an arrow key)", () => {
    it("makes them one step", () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000);
      const me = person();
      me.edit(() => [rect("a")]);
      for (let i = 1; i <= 5; i++) {
        me.edit((list) => list.map((e) => ({ ...e, x: i })), "nudge");
        vi.advanceTimersByTime(50);
      }
      me.history.undo();
      expect(me.elements()[0].x).toBe(0);
    });

    it("starts a new step after a pause", () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000);
      const me = person();
      me.edit(() => [rect("a")]);
      me.edit((list) => list.map((e) => ({ ...e, x: 1 })), "nudge");
      vi.advanceTimersByTime(MERGE_WINDOW_MS + 100);
      me.edit((list) => list.map((e) => ({ ...e, x: 2 })), "nudge");
      me.history.undo();
      expect(me.elements()[0].x).toBe(1);
    });

    it("does not merge steps with different keys, or with no key", () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000);
      const me = person();
      me.edit(() => [rect("a")]);
      me.edit((list) => list.map((e) => ({ ...e, x: 1 })), "nudge");
      me.edit((list) => list.map((e) => ({ ...e, x: 2 })), "opacity");
      me.edit((list) => list.map((e) => ({ ...e, x: 3 })));
      me.history.undo();
      expect(me.elements()[0].x).toBe(2);
      me.history.undo();
      expect(me.elements()[0].x).toBe(1);
    });
  });

  describe("the selection", () => {
    it("comes back with undo and redo", () => {
      const me = person();
      me.edit(() => [rect("a"), rect("b")]);
      me.selection.ids = ["a", "b"];
      me.history.batch(() => {
        writeScene(me.scene, readScene(me.scene), []);
        me.selection.ids = [];
      });
      me.history.undo();
      expect(me.selection.ids).toEqual(["a", "b"]);
      me.history.redo();
      expect(me.selection.ids).toEqual([]);
    });

    it("only includes shapes that can be seen after the step", () => {
      const me = person();
      me.edit(() => [rect("a")]);
      me.selection.ids = ["a"];
      me.edit((list) => [...list, rect("b")]);
      me.selection.ids = ["b"]; // select the new one, then undo drawing it
      me.history.undo();
      expect(me.selection.ids).toEqual(["a"]);
    });
  });
});

describe("two people, each undoing only their own steps", () => {
  it("undoes my shape and leaves the shape you drew in between", () => {
    const me = person();
    const you = person();
    me.edit(() => [rect("mine")]);
    sync(me.scene, you.scene);
    you.edit((list) => [...list, rect("yours", 200, 0)]);
    sync(me.scene, you.scene);

    me.history.undo();
    sync(me.scene, you.scene);

    expect(ids(me.elements())).toEqual(["yours"]);
    expect(ids(you.elements())).toEqual(["yours"]);
    expect(you.history.canUndo).toBe(true);
    expect(me.history.canUndo).toBe(false);
  });

  it("does not let me undo your steps, even when I have none of my own", () => {
    const me = person();
    const you = person();
    you.edit(() => [rect("yours")]);
    sync(me.scene, you.scene);
    expect(me.history.undo()).toBe(false);
    expect(ids(me.elements())).toEqual(["yours"]);
  });

  it("undoes my move without undoing your change of colour on the same shape", () => {
    const me = person();
    const you = person();
    me.edit(() => [rect("shape", 0, 0)]);
    sync(me.scene, you.scene);

    me.edit((list) => list.map((e) => ({ ...e, x: 300 })));
    you.edit((list) => list.map((e) => ({ ...e, strokeColor: "#e03131" })));
    sync(me.scene, you.scene);
    expect(me.elements()[0]).toMatchObject({ x: 300, strokeColor: "#e03131" });

    me.history.undo();
    sync(me.scene, you.scene);
    for (const person of [me, you]) {
      expect(person.elements()[0]).toMatchObject({ x: 0, strokeColor: "#e03131" });
    }
  });

  it("keeps the two boards equal through undo and redo", () => {
    const me = person();
    const you = person();
    me.edit(() => [rect("a"), rect("b", 100, 0)]);
    sync(me.scene, you.scene);
    you.edit((list) => list.map((e) => (e.id === "a" ? { ...e, y: 50 } : e)));
    me.edit((list) => list.filter((e) => e.id !== "b"));
    sync(me.scene, you.scene);
    me.history.undo(); // brings "b" back
    you.history.undo(); // moves "a" back
    sync(me.scene, you.scene);
    me.history.redo();
    sync(me.scene, you.scene);
    expect(ids(me.elements())).toEqual(ids(you.elements()));
    const strip = (list: SceneElement[]) =>
      list.map(({ version, ...rest }) => (void version, rest));
    expect(strip(me.elements())).toEqual(strip(you.elements()));
  });
});

describe("a history belongs to one document", () => {
  it("can be given up (destroy) without affecting the document", () => {
    const me = person();
    me.edit(() => [rect("a")]);
    (me.history as DocHistory).destroy();
    writeScene(me.scene, readScene(me.scene), []);
    expect(me.elements()).toEqual([]);
  });
});
