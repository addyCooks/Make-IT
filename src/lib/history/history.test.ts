import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import {
  MERGE_WINDOW_MS,
  canRedo,
  canUndo,
  emptyHistory,
  recordChange,
  redoStep,
  undoStep,
  type Snapshot,
} from "./history";

/** A snapshot with a recognisable list of elements: `snap("a", "b")` has two elements. */
const snap = (...ids: string[]): Snapshot => ({
  elements: ids.map((id) => createElement("rectangle", { id, x: 0, y: 0 })),
  selectedIds: ids.slice(0, 1),
});

describe("history", () => {
  it("starts with nothing to undo or redo", () => {
    expect(canUndo(emptyHistory)).toBe(false);
    expect(canRedo(emptyHistory)).toBe(false);
    expect(undoStep(emptyHistory, snap())).toBeNull();
    expect(redoStep(emptyHistory, snap())).toBeNull();
  });

  it("undo gives back the state from before the change, and redo the state it came from", () => {
    const before = snap("a");
    const after = snap("a", "b");
    const history = recordChange(emptyHistory, before, { now: 0 });
    expect(canUndo(history)).toBe(true);

    const undone = undoStep(history, after)!;
    expect(undone.target.elements).toBe(before.elements);
    expect(undone.target.selectedIds).toEqual(before.selectedIds);
    expect(canUndo(undone.history)).toBe(false);
    expect(canRedo(undone.history)).toBe(true);

    const redone = redoStep(undone.history, before)!;
    expect(redone.target).toBe(after);
    expect(canUndo(redone.history)).toBe(true);
    expect(canRedo(redone.history)).toBe(false);
  });

  it("undoes several steps, newest first, and redoes them in the same order", () => {
    const s0 = snap();
    const s1 = snap("a");
    const s2 = snap("a", "b");
    const s3 = snap("a", "b", "c");
    let history = recordChange(emptyHistory, s0, { now: 0 });
    history = recordChange(history, s1, { now: 1 });
    history = recordChange(history, s2, { now: 2 });

    const first = undoStep(history, s3)!;
    expect(first.target.elements).toBe(s2.elements);
    const second = undoStep(first.history, s2)!;
    expect(second.target.elements).toBe(s1.elements);
    const third = undoStep(second.history, s1)!;
    expect(third.target.elements).toBe(s0.elements);
    expect(undoStep(third.history, s0)).toBeNull();

    const redo1 = redoStep(third.history, s0)!;
    expect(redo1.target).toBe(s1);
    const redo2 = redoStep(redo1.history, s1)!;
    expect(redo2.target).toBe(s2);
  });

  it("a new change after an undo throws the redo steps away", () => {
    let history = recordChange(emptyHistory, snap(), { now: 0 });
    history = recordChange(history, snap("a"), { now: 1 });
    const undone = undoStep(history, snap("a", "b"))!;
    expect(canRedo(undone.history)).toBe(true);

    const changed = recordChange(undone.history, snap("a"), { now: 2 });
    expect(canRedo(changed)).toBe(false);
  });

  it("keeps only the newest steps when there are more than the limit", () => {
    let history = emptyHistory;
    for (let i = 0; i < 5; i++)
      history = recordChange(history, snap(`s${i}`), { now: i, limit: 3 });
    expect(history.past).toHaveLength(3);
    // the oldest two were dropped: the steps left are 2, 3 and 4
    let current = snap("now");
    const seen: string[] = [];
    for (let step = undoStep(history, current); step; step = undoStep(step.history, current)) {
      seen.push(step.target.elements[0].id);
      current = step.target;
    }
    expect(seen).toEqual(["s4", "s3", "s2"]);
  });

  describe("merging quick changes of the same kind", () => {
    it("joins changes with the same key that come soon after each other into one step", () => {
      let history = recordChange(emptyHistory, snap("a"), { now: 1000, mergeKey: "nudge" });
      history = recordChange(history, snap("b"), { now: 1100, mergeKey: "nudge" });
      history = recordChange(history, snap("c"), { now: 1200, mergeKey: "nudge" });
      expect(history.past).toHaveLength(1);
      // the step goes back to the very first state
      expect(undoStep(history, snap("d"))!.target.elements[0].id).toBe("a");
    });

    it("keeps merging while the changes keep coming, even over a long time in all", () => {
      let history = emptyHistory;
      for (let i = 0; i < 10; i++) {
        history = recordChange(history, snap(`s${i}`), {
          now: i * (MERGE_WINDOW_MS - 100),
          mergeKey: "key",
        });
      }
      expect(history.past).toHaveLength(1);
    });

    it("starts a new step after a pause", () => {
      let history = recordChange(emptyHistory, snap("a"), { now: 0, mergeKey: "nudge" });
      history = recordChange(history, snap("b"), { now: MERGE_WINDOW_MS + 1, mergeKey: "nudge" });
      expect(history.past).toHaveLength(2);
    });

    it("does not merge changes with different keys, or with no key", () => {
      let history = recordChange(emptyHistory, snap("a"), { now: 0, mergeKey: "nudge" });
      history = recordChange(history, snap("b"), { now: 10, mergeKey: "opacity" });
      history = recordChange(history, snap("c"), { now: 20, mergeKey: null });
      history = recordChange(history, snap("d"), { now: 30 });
      expect(history.past).toHaveLength(4);
    });

    it("still throws the redo steps away", () => {
      let history = recordChange(emptyHistory, snap("a"), { now: 0, mergeKey: "k" });
      history = undoStep(history, snap("b"))!.history;
      expect(canRedo(history)).toBe(true);
      history = recordChange(history, snap("c"), { now: 5, mergeKey: "k" });
      expect(canRedo(history)).toBe(false);
    });
  });
});
