import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { diffScenes } from "./diff";
import {
  CHANGE_COLORS,
  HIGHLIGHT_MARGIN,
  comparisonBounds,
  countHighlights,
  highlightBoxes,
} from "./highlights";

const rect = (id: string, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x: 0, y: 0, width: 50, height: 40, ...props });

const a = rect("same", { x: 0 });
const before = rect("moved", { x: 100 });
const gone = rect("gone", { x: 200 });
const left = [a, before, gone];
const added = rect("added", { x: 300 });
const right = [a, { ...before, x: 150 }, added];
const diff = diffScenes(left, right);

describe("highlightBoxes", () => {
  it("on the left side marks what was removed (red) and what changed (yellow), as it was", () => {
    const boxes = highlightBoxes(diff, "left");
    expect(boxes.map((b) => [b.id, b.kind])).toEqual([
      ["moved", "changed"],
      ["gone", "removed"],
    ]);
    const moved = boxes.find((b) => b.id === "moved")!;
    expect(moved.box).toEqual({
      x: 100 - HIGHLIGHT_MARGIN,
      y: -HIGHLIGHT_MARGIN,
      width: 50 + 2 * HIGHLIGHT_MARGIN,
      height: 40 + 2 * HIGHLIGHT_MARGIN,
    });
  });

  it("on the right side marks what was added (green) and what changed (yellow), as it is now", () => {
    const boxes = highlightBoxes(diff, "right");
    expect(boxes.map((b) => [b.id, b.kind])).toEqual([
      ["moved", "changed"],
      ["added", "added"],
    ]);
    expect(boxes.find((b) => b.id === "moved")!.box.x).toBe(150 - HIGHLIGHT_MARGIN);
  });

  it("marks nothing for what is the same on both sides", () => {
    const none = diffScenes(left, left);
    expect(highlightBoxes(none, "left")).toEqual([]);
    expect(highlightBoxes(none, "right")).toEqual([]);
  });

  it("follows a turned element by the box it covers when turned", () => {
    const turned = rect("t", { x: 0, y: 0, width: 100, height: 10, angle: Math.PI / 2 });
    const [box] = highlightBoxes(diffScenes([], [turned]), "right");
    expect(box.box.height).toBeGreaterThan(100); // a quarter turn makes it tall
    expect(box.box.width).toBeLessThan(40);
  });
});

describe("the colours", () => {
  it("are green for added, red for removed and yellow for changed", () => {
    expect(CHANGE_COLORS).toEqual({ added: "#2f9e44", removed: "#e03131", changed: "#f59f00" });
  });
});

describe("countHighlights", () => {
  it("counts each kind", () => {
    expect(countHighlights(diff)).toEqual({ added: 1, removed: 1, changed: 1 });
  });
});

describe("comparisonBounds", () => {
  it("is one box around both boards, so they can be drawn the same way and line up", () => {
    const box = comparisonBounds(left, right);
    expect(box).not.toBeNull();
    // the far right element of either board is inside, and so is the far left
    expect(box!.x).toBeLessThanOrEqual(0);
    expect(box!.x + box!.width).toBeGreaterThanOrEqual(350);
  });

  it("leaves out deleted elements", () => {
    const withDeleted = [...left, { ...rect("far-away", { x: 99_999 }), isDeleted: true }];
    const box = comparisonBounds(withDeleted, right)!;
    expect(box.x + box.width).toBeLessThan(1000);
  });

  it("is null when both boards are empty", () => {
    expect(comparisonBounds([], [])).toBeNull();
  });

  it("works when only one board has anything", () => {
    expect(comparisonBounds([], right)).not.toBeNull();
    expect(comparisonBounds(left, [])).not.toBeNull();
  });
});
