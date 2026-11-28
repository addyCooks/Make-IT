import { describe, expect, it } from "vitest";
import { createRandom, generateStressShapes, stressArea } from "@/lib/dev/stress";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { sameElement } from "./diff";
import { mergeScenes, type Choice } from "./merge";

const rect = (id: string, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 50, height: 40, ...props });
const ids = (list: readonly SceneElement[]) => list.map((e) => e.id);
const byId = (list: readonly SceneElement[], id: string) => list.find((e) => e.id === id);
const move = (element: SceneElement, x: number): SceneElement => ({ ...element, x });
const gone = (element: SceneElement): SceneElement => ({ ...element, isDeleted: true });

/** Three versions of a board: how it was when the branch was made, and how each side has changed it. */
const base = [rect("a"), rect("b", { x: 100 }), rect("c", { x: 200 }), rect("d", { x: 300 })];

describe("mergeScenes: nothing to decide", () => {
  it("gives the board unchanged when neither side changed anything", () => {
    const result = mergeScenes({ base, mine: base, theirs: base });
    expect(result.conflicts).toEqual([]);
    expect(result.merged).toEqual(base);
  });

  it("takes what the branch changed when the parent did not change it", () => {
    const theirs = [base[0], move(base[1], 555), base[2], base[3]];
    const result = mergeScenes({ base, mine: base, theirs });
    expect(result.conflicts).toEqual([]);
    expect(byId(result.merged, "b")?.x).toBe(555);
    expect(ids(result.merged)).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps what the parent changed when the branch did not change it", () => {
    const mine = [move(base[0], 7), ...base.slice(1)];
    const result = mergeScenes({ base, mine, theirs: base });
    expect(result.conflicts).toEqual([]);
    expect(byId(result.merged, "a")?.x).toBe(7);
  });

  it("applies changes to different elements from both sides", () => {
    const mine = [move(base[0], 1), base[1], base[2], base[3]];
    const theirs = [base[0], base[1], move(base[2], 2), base[3]];
    const result = mergeScenes({ base, mine, theirs });
    expect(result.conflicts).toEqual([]);
    expect(byId(result.merged, "a")?.x).toBe(1);
    expect(byId(result.merged, "c")?.x).toBe(2);
  });

  it("is not a conflict when both sides made the very same change", () => {
    const mine = [move(base[0], 9), ...base.slice(1)];
    const theirs = [move(base[0], 9), ...base.slice(1)];
    const result = mergeScenes({ base, mine, theirs });
    expect(result.conflicts).toEqual([]);
    expect(byId(result.merged, "a")?.x).toBe(9);
  });

  it("does not count a different version number as a change", () => {
    const theirs = base.map((e) => ({ ...e, version: e.version + 10 }));
    const result = mergeScenes({ base, mine: base, theirs });
    expect(result.conflicts).toEqual([]);
    expect(result.stats).toEqual({ added: 0, removed: 0, changed: 0 });
  });
});

describe("mergeScenes: additions and removals", () => {
  it("adds what the branch drew, after the parent's elements and in the branch's order", () => {
    const theirs = [...base, rect("n1", { x: 1 }), rect("n2", { x: 2 })];
    const result = mergeScenes({ base, mine: base, theirs });
    expect(result.conflicts).toEqual([]);
    expect(ids(result.merged)).toEqual(["a", "b", "c", "d", "n1", "n2"]);
    expect(result.stats).toEqual({ added: 2, removed: 0, changed: 0 });
  });

  it("keeps what the parent drew meanwhile", () => {
    const mine = [...base, rect("mine-new")];
    const theirs = [...base, rect("their-new")];
    const result = mergeScenes({ base, mine, theirs });
    expect(ids(result.merged)).toEqual(["a", "b", "c", "d", "mine-new", "their-new"]);
  });

  it("removes what the branch deleted, when the parent left it alone", () => {
    const theirs = [base[0], base[2], base[3]]; // b is gone
    const result = mergeScenes({ base, mine: base, theirs });
    expect(result.conflicts).toEqual([]);
    expect(ids(result.merged)).toEqual(["a", "c", "d"]);
    expect(result.stats.removed).toBe(1);
  });

  it("treats a deleted flag like the element being gone", () => {
    const theirs = [base[0], gone(base[1]), base[2], base[3]];
    expect(ids(mergeScenes({ base, mine: base, theirs }).merged)).toEqual(["a", "c", "d"]);
  });

  it("keeps something the parent deleted, deleted, when the branch did not touch it", () => {
    const mine = [base[0], base[2], base[3]];
    const result = mergeScenes({ base, mine, theirs: base });
    expect(result.conflicts).toEqual([]);
    expect(ids(result.merged)).toEqual(["a", "c", "d"]);
  });

  it("is not a conflict when both sides deleted the same element", () => {
    const rest = [base[0], base[2], base[3]];
    const result = mergeScenes({ base, mine: rest, theirs: rest });
    expect(result.conflicts).toEqual([]);
    expect(ids(result.merged)).toEqual(["a", "c", "d"]);
  });

  it("is not a conflict when both sides drew the very same new element", () => {
    const shared = rect("same-new", { x: 12 });
    const result = mergeScenes({ base, mine: [...base, shared], theirs: [...base, { ...shared }] });
    expect(result.conflicts).toEqual([]);
    expect(ids(result.merged).filter((id) => id === "same-new")).toHaveLength(1);
  });
});

describe("mergeScenes: conflicts", () => {
  const mine = [move(base[0], 10), ...base.slice(1)];
  const theirs = [move(base[0], 20), ...base.slice(1)];

  it("finds an element that both sides changed in different ways", () => {
    const result = mergeScenes({ base, mine, theirs });
    expect(result.conflicts).toHaveLength(1);
    const [conflict] = result.conflicts;
    expect(conflict).toMatchObject({ id: "a", kind: "changed-both" });
    expect(conflict.base?.x).toBe(0);
    expect(conflict.mine?.x).toBe(10);
    expect(conflict.theirs?.x).toBe(20);
    expect(result.unresolved.map((c) => c.id)).toEqual(["a"]);
  });

  it("keeps the parent's version until a choice is made (so nothing is lost by accident)", () => {
    expect(byId(mergeScenes({ base, mine, theirs }).merged, "a")?.x).toBe(10);
  });

  it("keeps mine or theirs as chosen", () => {
    const keepMine = mergeScenes({ base, mine, theirs }, { a: "mine" });
    expect(byId(keepMine.merged, "a")?.x).toBe(10);
    expect(keepMine.unresolved).toEqual([]);
    const keepTheirs = mergeScenes({ base, mine, theirs }, { a: "theirs" });
    expect(byId(keepTheirs.merged, "a")?.x).toBe(20);
    expect(keepTheirs.unresolved).toEqual([]);
    // the element stays where it was in the parent's layers
    expect(ids(keepTheirs.merged)).toEqual(["a", "b", "c", "d"]);
  });

  it("asks about each conflicting element on its own", () => {
    const m = [move(base[0], 10), move(base[1], 11), base[2], base[3]];
    const t = [move(base[0], 20), move(base[1], 21), base[2], base[3]];
    const result = mergeScenes({ base, mine: m, theirs: t }, { a: "theirs", b: "mine" });
    expect(result.conflicts.map((c) => c.id)).toEqual(["a", "b"]);
    expect(byId(result.merged, "a")?.x).toBe(20);
    expect(byId(result.merged, "b")?.x).toBe(11);
  });

  it("ignores choices for things that are not conflicts", () => {
    const result = mergeScenes({ base, mine, theirs }, { c: "theirs", nothing: "mine" } as Record<
      string,
      Choice
    >);
    expect(result.conflicts.map((c) => c.id)).toEqual(["a"]);
    expect(byId(result.merged, "c")).toBe(base[2]);
  });

  describe("an element deleted on one side and changed on the other", () => {
    const deletedByMe = [base[0], base[2], base[3]];
    const changedByThem = [base[0], move(base[1], 99), base[2], base[3]];

    it("is a conflict, either way round", () => {
      const first = mergeScenes({ base, mine: deletedByMe, theirs: changedByThem });
      expect(first.conflicts[0]).toMatchObject({ id: "b", kind: "deleted-vs-changed", mine: null });
      expect(first.conflicts[0].theirs?.x).toBe(99);
      const second = mergeScenes({ base, mine: changedByThem, theirs: deletedByMe });
      expect(second.conflicts[0]).toMatchObject({
        id: "b",
        kind: "deleted-vs-changed",
        theirs: null,
      });
    });

    it("keeps the deletion or the change, as chosen", () => {
      const keepDeletion = mergeScenes(
        { base, mine: deletedByMe, theirs: changedByThem },
        { b: "mine" },
      );
      expect(byId(keepDeletion.merged, "b")).toBeUndefined();
      const keepChange = mergeScenes(
        { base, mine: deletedByMe, theirs: changedByThem },
        { b: "theirs" },
      );
      expect(byId(keepChange.merged, "b")?.x).toBe(99);
      expect(ids(keepChange.merged)).toEqual(["a", "c", "d", "b"]); // theirs only: after the parent's elements
      const keepChangeMine = mergeScenes(
        { base, mine: changedByThem, theirs: deletedByMe },
        { b: "mine" },
      );
      expect(byId(keepChangeMine.merged, "b")?.x).toBe(99);
      const keepTheirDeletion = mergeScenes(
        { base, mine: changedByThem, theirs: deletedByMe },
        { b: "theirs" },
      );
      expect(byId(keepTheirDeletion.merged, "b")).toBeUndefined();
    });
  });

  it("finds a new element that both sides drew with the same id but different content", () => {
    const m = [...base, rect("new", { x: 1 })];
    const t = [...base, rect("new", { x: 2 })];
    const result = mergeScenes({ base, mine: m, theirs: t });
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]).toMatchObject({ id: "new", kind: "added-both", base: null });
    expect(
      byId(mergeScenes({ base, mine: m, theirs: t }, { new: "theirs" }).merged, "new")?.x,
    ).toBe(2);
  });
});

describe("mergeScenes: the board that comes out", () => {
  it("has each element once, never a deleted one, and keeps the parent's layer order", () => {
    const mine = [base[3], base[1], gone(base[0]), base[2]]; // reordered, one deleted
    const theirs = [...base, rect("new")];
    const result = mergeScenes({ base, mine, theirs });
    expect(ids(result.merged)).toEqual(["d", "b", "c", "new"]);
    expect(result.merged.every((e) => !e.isDeleted)).toBe(true);
    expect(new Set(ids(result.merged)).size).toBe(result.merged.length);
  });

  it("gives back the very same element objects when it can, so nothing is redrawn for nothing", () => {
    const theirs = [base[0], move(base[1], 5), base[2], base[3]];
    const result = mergeScenes({ base, mine: base, theirs });
    expect(result.merged[0]).toBe(base[0]);
    expect(result.merged[2]).toBe(base[2]);
    expect(result.merged[1]).toBe(theirs[1]);
  });

  it("merges empty boards", () => {
    expect(mergeScenes({ base: [], mine: [], theirs: [] }).merged).toEqual([]);
    expect(ids(mergeScenes({ base: [], mine: [], theirs: [rect("a")] }).merged)).toEqual(["a"]);
    expect(mergeScenes({ base, mine: [], theirs: base }).merged).toEqual([]); // the parent deleted everything, the branch changed nothing
  });
});

describe("mergeScenes: rules that must always hold (random boards)", () => {
  const area = stressArea(400, { x: 0, y: 0 });
  const start = generateStressShapes(400, { seed: 31, area });

  /** Changes a random share of the elements: edit, delete, and add a few. Remembers what it did. */
  function edit(list: readonly SceneElement[], seed: number, prefix: string) {
    const random = createRandom(seed);
    const edited = new Set<string>();
    const deleted = new Set<string>();
    const result: SceneElement[] = [];
    for (const element of list) {
      const roll = random();
      if (roll < 0.1) {
        deleted.add(element.id);
      } else if (roll < 0.3) {
        edited.add(element.id);
        result.push({ ...element, x: element.x + 1 + Math.floor(random() * 50) });
      } else {
        result.push(element);
      }
    }
    for (let i = 0; i < 5; i++) result.push(rect(`${prefix}-${i}`, { x: i }));
    return { list: result, edited, deleted };
  }

  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];

  it("never conflicts with itself, and merging in nothing new changes nothing", () => {
    for (const seed of seeds) {
      const mine = edit(start, seed, "m").list;
      const same = mergeScenes({ base: start, mine, theirs: start });
      expect(same.conflicts).toEqual([]);
      expect(ids(same.merged)).toEqual(ids(mine.filter((e) => !e.isDeleted)));
      const self = mergeScenes({ base: start, mine, theirs: mine });
      expect(self.conflicts).toEqual([]);
    }
  });

  it("has a conflict for an element exactly when both sides changed it in different ways", () => {
    for (const seed of seeds) {
      const m = edit(start, seed * 2, "m");
      const t = edit(start, seed * 2 + 1, "t");
      const result = mergeScenes({ base: start, mine: m.list, theirs: t.list });
      const mineById = new Map(m.list.map((e) => [e.id, e]));
      const theirsById = new Map(t.list.map((e) => [e.id, e]));
      const expected = start
        .filter((element) => {
          const a = mineById.get(element.id);
          const b = theirsById.get(element.id);
          const mineChanged = !a || !sameElement(a, element);
          const theirsChanged = !b || !sameElement(b, element);
          if (!mineChanged || !theirsChanged) return false;
          if (!a && !b) return false;
          if (a && b && sameElement(a, b)) return false;
          return true;
        })
        .map((e) => e.id);
      expect(new Set(result.conflicts.map((c) => c.id))).toEqual(new Set(expected));
      expect(result.conflicts.length).toBeGreaterThan(0);
    }
  });

  it("with every conflict kept as mine, everything the parent itself changed or drew survives", () => {
    for (const seed of seeds) {
      const m = edit(start, seed * 3, "m");
      const t = edit(start, seed * 3 + 1, "t");
      const result = mergeScenes({ base: start, mine: m.list, theirs: t.list });
      const baseById = new Map(start.map((e) => [e.id, e]));
      let checked = 0;
      for (const element of m.list) {
        const original = baseById.get(element.id);
        if (original && sameElement(original, element)) continue; // the parent left it alone
        const kept = byId(result.merged, element.id);
        expect(kept && sameElement(kept, element)).toBe(true);
        checked++;
      }
      expect(checked).toBeGreaterThan(20);
    }
  });

  it("swapping the sides and the choices gives the same elements (the layer order may differ)", () => {
    for (const seed of seeds) {
      const m = edit(start, seed * 5, "m").list;
      const t = edit(start, seed * 5 + 1, "t").list;
      const forward = mergeScenes({ base: start, mine: m, theirs: t }, {});
      const choices: Record<string, Choice> = {};
      for (const conflict of forward.conflicts) choices[conflict.id] = "mine";
      const asMine = mergeScenes({ base: start, mine: m, theirs: t }, choices);
      const flipped: Record<string, Choice> = {};
      for (const conflict of forward.conflicts) flipped[conflict.id] = "theirs";
      const asTheirs = mergeScenes({ base: start, mine: t, theirs: m }, flipped);
      const sorted = (list: readonly SceneElement[]) =>
        [...list].sort((a, b) => a.id.localeCompare(b.id));
      expect(ids(sorted(asMine.merged))).toEqual(ids(sorted(asTheirs.merged)));
      for (const element of asMine.merged) {
        expect(sameElement(element, byId(asTheirs.merged, element.id)!)).toBe(true);
      }
    }
  });

  it("is settled: merging the result with the branch again finds nothing to do", () => {
    for (const seed of seeds) {
      const m = edit(start, seed * 7, "m").list;
      const t = edit(start, seed * 7 + 1, "t").list;
      const first = mergeScenes({ base: start, mine: m, theirs: t }, {});
      const choices: Record<string, Choice> = {};
      for (const conflict of first.conflicts) choices[conflict.id] = "theirs";
      const merged = mergeScenes({ base: start, mine: m, theirs: t }, choices).merged;
      const again = mergeScenes({ base: t, mine: merged, theirs: t });
      expect(again.conflicts).toEqual([]);
      expect(again.stats).toEqual({ added: 0, removed: 0, changed: 0 });
    }
  });

  it("copes with a board of thousands of elements", () => {
    const big = generateStressShapes(5000, { seed: 77, area: stressArea(5000, { x: 0, y: 0 }) });
    const m = big.map((e, i) => (i % 10 === 0 ? move(e, e.x + 1) : e));
    const t = big.map((e, i) => (i % 10 === 5 ? move(e, e.x + 2) : e));
    const result = mergeScenes({ base: big, mine: m, theirs: t });
    expect(result.conflicts).toEqual([]);
    expect(result.merged).toHaveLength(5000);
  });
});
