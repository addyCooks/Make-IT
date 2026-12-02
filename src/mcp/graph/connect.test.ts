import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, SceneElement } from "@/lib/elements/types";
import { connectNodes, withConnected } from "./connect";
import { readGraph } from "./read";
import type { EdgeSpec } from "./types";

const box = (id: string, x: number, y: number, width = 120, height = 60) =>
  createElement("rectangle", { id, x, y, width, height });
const edge = (from: string, to: string, label?: string): EdgeSpec => ({ from, to, label });
const arrowsIn = (elements: readonly SceneElement[]) =>
  elements.filter((element): element is LinearElement => element.type === "arrow");

/** Does any straight piece of the arrow touch the box? */
function crossesBox(arrow: LinearElement, shape: SceneElement) {
  const points = toAbsolutePoints(arrow);
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q] = [points[i], points[i + 1]];
    for (let t = 0; t <= 1; t += 0.02) {
      const x = p.x + (q.x - p.x) * t;
      const y = p.y + (q.y - p.y) * t;
      if (x > shape.x && x < shape.x + shape.width && y > shape.y && y < shape.y + shape.height)
        return true;
    }
  }
  return false;
}

describe("connectNodes", () => {
  const world = [box("a", 0, 0), box("b", 300, 0)];

  it("draws an arrow between two boxes, stuck to both, ending on their outlines", () => {
    const [arrow] = arrowsIn(connectNodes([edge("a", "b")], world));
    expect(arrow.id).toBe("a>b");
    expect(arrow.startBinding?.elementId).toBe("a");
    expect(arrow.endBinding?.elementId).toBe("b");
    expect(arrow.endArrowhead).toBe("arrow");
    const points = toAbsolutePoints(arrow);
    expect(Math.abs(points[0].x - 120)).toBeLessThanOrEqual(6);
    expect(Math.abs(points[points.length - 1].x - 300)).toBeLessThanOrEqual(6);
  });

  it("returns only the new arrows and their words, and leaves the board alone", () => {
    const before = JSON.stringify(world);
    const added = connectNodes([edge("a", "b", "calls")], world);
    expect(added.map((element) => element.id)).toEqual(["a>b", "a>b:label"]);
    expect(JSON.stringify(world)).toBe(before);
  });

  it("puts the words of an arrow beside it, away from both boxes", () => {
    const added = connectNodes([edge("a", "b", "calls")], world);
    const label = added.find((element) => element.id === "a>b:label")!;
    expect(label.type).toBe("text");
    for (const shape of world) {
      const apart =
        label.x + label.width <= shape.x ||
        shape.x + shape.width <= label.x ||
        label.y + label.height <= shape.y ||
        shape.y + shape.height <= label.y;
      expect(apart).toBe(true);
    }
  });

  it("goes round a box that is in the way", () => {
    const blocked = [box("a", 0, 0), box("mid", 200, 0), box("b", 400, 0)];
    const [arrow] = arrowsIn(connectNodes([edge("a", "b")], blocked));
    expect(arrow.points.length).toBeGreaterThan(2);
    expect(crossesBox(arrow, blocked[1])).toBe(false);
  });

  it("goes straight when nothing is in the way", () => {
    const [arrow] = arrowsIn(connectNodes([edge("a", "b")], world));
    expect(arrow.points).toHaveLength(2);
  });

  it("bows an arrow that goes back along an arrow already on the board", () => {
    const first = arrowsIn(connectNodes([edge("a", "b")], world));
    const back = arrowsIn(connectNodes([edge("b", "a")], [...world, ...first]));
    expect(back[0].points.length).toBeGreaterThan(2);
  });

  it("bows two arrows added together that go opposite ways", () => {
    const both = arrowsIn(connectNodes([edge("a", "b"), edge("b", "a")], world));
    expect(both.every((arrow) => arrow.points.length > 2)).toBe(true);
  });

  it("joins a sticky note, which is a box like any other", () => {
    const note = createElement("sticky", { id: "n", x: 0, y: 200, text: "hi" });
    const [arrow] = arrowsIn(connectNodes([edge("n", "b")], [...world, note]));
    expect(arrow.startBinding?.elementId).toBe("n");
  });

  it("takes a fresh id when the usual one is already used by something else", () => {
    const taken = createElement("line", { id: "a>b", x: 0, y: 500, width: 10, height: 0 });
    const added = connectNodes([edge("a", "b")], [...world, taken]);
    expect(added[0].id).not.toBe("a>b");
    expect(new Set([...world, taken, ...added].map((element) => element.id)).size).toBe(
      world.length + 1 + added.length,
    );
  });

  it("says plainly when a box is not on the board", () => {
    expect(() => connectNodes([edge("a", "ghost")], world)).toThrow(/ghost/);
  });

  it("uses the bends it is given instead of working them out", () => {
    const bends = new Map([[`a\u0000b`, [{ x: 200, y: 150 }]]]);
    const [arrow] = arrowsIn(connectNodes([edge("a", "b")], world, bends));
    expect(toAbsolutePoints(arrow)[1]).toEqual({ x: 200, y: 150 });
  });
});

describe("connectNodes: words of an arrow that is already there", () => {
  // a to b, with words above the arrow; then an arrow from c to d that runs straight through those words
  const first = [box("a", 0, 0), box("b", 400, 0)];
  const withLink = withConnected(first, connectNodes([edge("a", "b", "link")], first));
  const crossing = [...withLink, box("c", 200, -260), box("d", 200, 200)];

  it("moves them so the board still reads them on their own arrow", () => {
    const board = withConnected(crossing, connectNodes([edge("c", "d", "down")], crossing));
    const read = readGraph(board).edges;
    expect(read.find((e) => e.id === "a>b")?.label).toBe("link");
    expect(read.find((e) => e.id === "c>d")?.label).toBe("down");
  });

  it("gives the moved words back with the id they had, so they replace the old ones", () => {
    const made = connectNodes([edge("c", "d", "down")], crossing);
    const moved = made.filter((element) => crossing.some((old) => old.id === element.id));
    expect(moved.map((element) => element.id)).toEqual(["a>b:label"]);
    const board = withConnected(crossing, made);
    expect(board.filter((element) => element.id === "a>b:label")).toHaveLength(1);
    expect(board).toHaveLength(crossing.length + made.length - moved.length);
  });

  it("leaves the words alone when nothing came close", () => {
    const far = [...withLink, box("c", 0, 400), box("d", 400, 400)];
    const made = connectNodes([edge("c", "d", "down")], far);
    expect(made.every((element) => !far.some((old) => old.id === element.id))).toBe(true);
  });
});

describe("withConnected", () => {
  it("puts new elements after the board and replaces the ones with an id that is there", () => {
    const a = box("a", 0, 0);
    const b = box("b", 200, 0);
    const bigger = { ...a, width: 999 };
    const c = box("c", 400, 0);
    const result = withConnected([a, b], [bigger, c]);
    expect(result.map((element) => element.id)).toEqual(["a", "b", "c"]);
    expect(result[0].width).toBe(999);
  });
});
