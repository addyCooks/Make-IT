import { describe, expect, it } from "vitest";
import { createRandom, generateStressShapes, stressArea } from "@/lib/dev/stress";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import {
  changedFields,
  describeChange,
  describeFields,
  diffIsEmpty,
  diffScenes,
  sameElement,
} from "./diff";

const rect = (id: string, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 50, height: 40, ...props });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);

describe("sameElement and changedFields", () => {
  it("says two copies of an element are the same when every field is", () => {
    const a = rect("a");
    expect(sameElement(a, { ...a })).toBe(true);
    expect(changedFields(a, { ...a })).toEqual([]);
  });

  it("ignores the version: it only counts changes in one browser and means nothing between branches", () => {
    const a = rect("a");
    expect(sameElement(a, { ...a, version: a.version + 5 })).toBe(true);
    expect(changedFields(a, { ...a, version: 99 })).toEqual([]);
  });

  it("lists the fields that differ", () => {
    const a = rect("a");
    const b = { ...a, x: 10, strokeColor: "#e03131" };
    expect(sameElement(a, b)).toBe(false);
    expect(changedFields(a, b).sort()).toEqual(["strokeColor", "x"]);
  });

  it("compares lists and objects inside an element by what they hold", () => {
    const line = (points: Array<{ x: number; y: number }>) =>
      createElement("line", { id: "l", x: 0, y: 0, width: 10, height: 10, points });
    const a = line([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ]);
    const same = {
      ...a,
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
    };
    const moved = {
      ...a,
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 11 },
      ],
    };
    expect(sameElement(a, same)).toBe(true);
    expect(changedFields(a, moved)).toEqual(["points"]);
    const grouped = { ...a, groupIds: ["g1"] };
    expect(changedFields(a, grouped)).toEqual(["groupIds"]);
  });

  it("sees a field that only one of them has", () => {
    const a = rect("a");
    const b = { ...a, extra: 1 } as unknown as SceneElement;
    expect(changedFields(a, b)).toEqual(["extra"]);
  });
});

describe("diffScenes", () => {
  it("is empty for the same scene, and for scenes that differ only in versions or in the order", () => {
    const list = [rect("a"), rect("b", { x: 100 }), rect("c", { x: 200 })];
    expect(diffIsEmpty(diffScenes(list, list))).toBe(true);
    expect(
      diffIsEmpty(
        diffScenes(
          list,
          list.map((e) => ({ ...e, version: 9 })),
        ),
      ),
    ).toBe(true);
    expect(diffIsEmpty(diffScenes(list, [list[2], list[0], list[1]]))).toBe(true);
  });

  it("finds elements that are only in the second scene (added)", () => {
    const a = [rect("a")];
    const b = [a[0], rect("new", { x: 50 })];
    const diff = diffScenes(a, b);
    expect(ids(diff.added)).toEqual(["new"]);
    expect(diff.removed).toEqual([]);
    expect(diff.changed).toEqual([]);
  });

  it("finds elements that are only in the first scene (removed)", () => {
    const diff = diffScenes([rect("a"), rect("gone")], [rect("a")]);
    expect(ids(diff.removed)).toEqual(["gone"]);
    expect(diff.added).toEqual([]);
  });

  it("finds elements with the same id and different content (changed), with what changed", () => {
    const a = rect("a");
    const b = rect("b");
    const diff = diffScenes([a, b], [{ ...a, x: 77, y: 5 }, b]);
    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0]).toMatchObject({ id: "a", fields: ["x", "y"] });
    expect(diff.changed[0].before).toBe(a);
    expect(diff.changed[0].after.x).toBe(77);
  });

  it("counts what is unchanged", () => {
    const list = [rect("a"), rect("b"), rect("c")];
    const diff = diffScenes(list, [list[0], { ...list[1], x: 9 }, list[2], rect("d")]);
    expect(diff.unchanged).toBe(2);
  });

  it("treats a deleted element as not there", () => {
    const a = rect("a");
    const gone = { ...a, isDeleted: true };
    expect(ids(diffScenes([a], [gone]).removed)).toEqual(["a"]);
    expect(ids(diffScenes([gone], [a]).added)).toEqual(["a"]);
    expect(diffIsEmpty(diffScenes([gone], []))).toBe(true);
  });

  it("reports things in the order of the scene they come from", () => {
    const a = [rect("1"), rect("2"), rect("3")];
    const b = [rect("5"), rect("4"), { ...a[2], x: 1 }, { ...a[0], x: 1 }];
    const diff = diffScenes(a, b);
    expect(ids(diff.added)).toEqual(["5", "4"]);
    expect(ids(diff.removed)).toEqual(["2"]);
    expect(diff.changed.map((c) => c.id)).toEqual(["3", "1"]);
  });

  it("copes with empty scenes", () => {
    expect(diffIsEmpty(diffScenes([], []))).toBe(true);
    expect(ids(diffScenes([], [rect("a")]).added)).toEqual(["a"]);
    expect(ids(diffScenes([rect("a")], []).removed)).toEqual(["a"]);
  });

  describe("on a big board", () => {
    const area = stressArea(1000, { x: 0, y: 0 });
    const base = generateStressShapes(1000, { seed: 4, area });
    const random = createRandom(9);

    it("finds exactly the elements that were changed, added and removed", () => {
      const removedIds = new Set<string>();
      const changedIds = new Set<string>();
      const edited = base.flatMap((element) => {
        const roll = random();
        if (roll < 0.05) {
          removedIds.add(element.id);
          return [];
        }
        if (roll < 0.15) {
          changedIds.add(element.id);
          return [{ ...element, x: element.x + 1 }];
        }
        return [element];
      });
      const extra = [rect("extra-1"), rect("extra-2", { x: 5 })];
      const diff = diffScenes(base, [...edited, ...extra]);
      expect(new Set(ids(diff.removed))).toEqual(removedIds);
      expect(new Set(diff.changed.map((c) => c.id))).toEqual(changedIds);
      expect(ids(diff.added)).toEqual(["extra-1", "extra-2"]);
      expect(diff.unchanged).toBe(base.length - removedIds.size - changedIds.size);
    });

    it("gives the mirror image when the two scenes are swapped", () => {
      const other = base.slice(0, 900).map((e, i) => (i % 7 === 0 ? { ...e, y: e.y + 3 } : e));
      const forward = diffScenes(base, [...other, rect("only-b")]);
      const backward = diffScenes([...other, rect("only-b")], base);
      expect(new Set(ids(forward.added))).toEqual(new Set(ids(backward.removed)));
      expect(new Set(ids(forward.removed))).toEqual(new Set(ids(backward.added)));
      expect(new Set(forward.changed.map((c) => c.id))).toEqual(
        new Set(backward.changed.map((c) => c.id)),
      );
    });
  });
});

describe("describing changes in words", () => {
  it("turns fields into what a person would say", () => {
    expect(describeFields(["x", "y"])).toEqual(["moved"]);
    expect(describeFields(["width", "height"])).toEqual(["resized"]);
    expect(describeFields(["angle"])).toEqual(["rotated"]);
    expect(describeFields(["strokeColor", "backgroundColor"])).toEqual(["restyled"]);
    expect(describeFields(["text", "fontSize"])).toEqual(["text"]);
    expect(describeFields(["points"])).toEqual(["reshaped"]);
    expect(describeFields(["x", "angle", "strokeColor"])).toEqual(["moved", "rotated", "restyled"]);
    expect(describeFields(["somethingNew"])).toEqual(["edited"]);
  });

  it("says what happened to an element", () => {
    const a = rect("a");
    expect(describeChange({ kind: "added", element: a })).toBe("Rectangle added");
    expect(describeChange({ kind: "removed", element: a })).toBe("Rectangle removed");
    expect(describeChange({ kind: "changed", element: a, fields: ["x", "strokeColor"] })).toBe(
      "Rectangle moved, restyled",
    );
    const text = createElement("text", {
      id: "t",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      text: "Users",
    });
    expect(describeChange({ kind: "added", element: text })).toBe('Text "Users" added');
  });
});
