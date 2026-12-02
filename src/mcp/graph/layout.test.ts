import { describe, expect, it } from "vitest";
import { DEFAULT_GAPS, edgeKey, layoutDiagram, layoutGraph, type LayoutNode } from "./layout";

const node = (id: string, width = 120, height = 60): LayoutNode => ({ id, width, height });

type Placed = Map<string, { x: number; y: number }>;

/** Every pair of boxes must be at least `space` apart, in x or in y. */
function overlaps(nodes: LayoutNode[], placed: Placed, space = 0) {
  const found: string[] = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const pa = placed.get(a.id)!;
      const pb = placed.get(b.id)!;
      const apartX = pa.x + a.width + space <= pb.x || pb.x + b.width + space <= pa.x;
      const apartY = pa.y + a.height + space <= pb.y || pb.y + b.height + space <= pa.y;
      if (!apartX && !apartY) found.push(`${a.id}/${b.id}`);
    }
  }
  return found;
}

describe("layoutGraph", () => {
  it("places nothing when there is nothing", () => {
    expect(layoutGraph([], []).size).toBe(0);
  });

  it("places a single node at the corner", () => {
    expect(layoutGraph([node("a")], []).get("a")).toEqual({ x: 0, y: 0 });
  });

  it("puts a chain in layers from left to right with room for an arrow between them", () => {
    const nodes = [node("a"), node("b"), node("c")];
    const placed = layoutGraph(nodes, [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ]);
    const [a, b, c] = ["a", "b", "c"].map((id) => placed.get(id)!);
    expect(a.x).toBeLessThan(b.x);
    expect(b.x).toBeLessThan(c.x);
    expect(b.x - (a.x + 120)).toBeGreaterThanOrEqual(DEFAULT_GAPS.layer);
    expect(c.x - (b.x + 120)).toBeGreaterThanOrEqual(DEFAULT_GAPS.layer);
    expect(a.y).toBe(b.y); // a straight chain stays on one line
    expect(b.y).toBe(c.y);
  });

  it("keeps the corner of the drawing at 0, 0", () => {
    const nodes = [node("a"), node("b"), node("c"), node("d")];
    const placed = layoutGraph(nodes, [
      { from: "a", to: "b" },
      { from: "a", to: "c" },
      { from: "c", to: "d" },
    ]);
    const xs = [...placed.values()].map((point) => point.x);
    const ys = [...placed.values()].map((point) => point.y);
    expect(Math.min(...xs)).toBe(0);
    expect(Math.min(...ys)).toBe(0);
  });

  it("puts the targets of one node in one layer, with that node in the middle of them", () => {
    const nodes = [node("hub"), node("x"), node("y"), node("z")];
    const placed = layoutGraph(nodes, [
      { from: "hub", to: "x" },
      { from: "hub", to: "y" },
      { from: "hub", to: "z" },
    ]);
    const column = ["x", "y", "z"].map((id) => placed.get(id)!);
    expect(new Set(column.map((point) => point.x)).size).toBe(1);
    expect(placed.get("hub")!.x).toBeLessThan(column[0].x);
    const hubMiddle = placed.get("hub")!.y + 30;
    const top = Math.min(...column.map((point) => point.y));
    const bottom = Math.max(...column.map((point) => point.y)) + 60;
    expect(hubMiddle).toBeGreaterThan(top);
    expect(hubMiddle).toBeLessThan(bottom);
    expect(overlaps(nodes, placed, DEFAULT_GAPS.node)).toEqual([]);
  });

  it("never lets boxes of different sizes overlap, and keeps the gap between them", () => {
    const nodes = [
      node("a", 300, 40),
      node("b", 80, 200),
      node("c", 220, 90),
      node("d", 60, 60),
      node("e", 400, 30),
    ];
    const placed = layoutGraph(nodes, [
      { from: "a", to: "b" },
      { from: "a", to: "c" },
      { from: "a", to: "d" },
      { from: "a", to: "e" },
    ]);
    expect(overlaps(nodes, placed, DEFAULT_GAPS.node)).toEqual([]);
  });

  it("lays out boxes that are not connected to anything, without overlaps", () => {
    const nodes = ["a", "b", "c", "d", "e"].map((id) => node(id));
    const placed = layoutGraph(nodes, [{ from: "a", to: "b" }]);
    expect(placed.size).toBe(5);
    expect(overlaps(nodes, placed, DEFAULT_GAPS.node)).toEqual([]);
  });

  it("copes with loops: a cycle, an arrow back to itself, a repeated arrow", () => {
    const nodes = [node("a"), node("b"), node("c")];
    const placed = layoutGraph(nodes, [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "c", to: "a" },
      { from: "b", to: "b" },
      { from: "a", to: "b" },
    ]);
    expect(placed.size).toBe(3);
    expect(overlaps(nodes, placed, DEFAULT_GAPS.node)).toEqual([]);
  });

  it("ignores arrows that point at boxes that are not in the list", () => {
    const placed = layoutGraph([node("a"), node("b")], [{ from: "a", to: "ghost" }]);
    expect(placed.size).toBe(2);
  });

  it("works with ids that are awkward words for a JavaScript object", () => {
    const names = ["constructor", "__proto__", "toString", "hasOwnProperty", "a b", "é"];
    const nodes = names.map((id) => node(id));
    const placed = layoutGraph(
      nodes,
      names.slice(1).map((to, i) => ({ from: names[i], to })),
    );
    expect([...placed.keys()].sort()).toEqual([...names].sort());
    expect(overlaps(nodes, placed, DEFAULT_GAPS.node)).toEqual([]);
  });

  it("gives the same answer for the same input", () => {
    const nodes = ["a", "b", "c", "d", "e", "f"].map((id) => node(id));
    const edges = [
      { from: "a", to: "b" },
      { from: "a", to: "c" },
      { from: "b", to: "d" },
      { from: "c", to: "d" },
      { from: "d", to: "e" },
      { from: "d", to: "f" },
    ];
    expect([...layoutGraph(nodes, edges)]).toEqual([...layoutGraph(nodes, edges)]);
  });

  it("uses the gaps it is given", () => {
    const nodes = [node("a"), node("b")];
    const placed = layoutGraph(nodes, [{ from: "a", to: "b" }], { layer: 200, node: 10 });
    expect(placed.get("b")!.x - (placed.get("a")!.x + 120)).toBeGreaterThanOrEqual(200);
  });

  it("handles a big diagram quickly, with no overlaps", () => {
    const nodes = Array.from({ length: 120 }, (_, i) => node(`n${i}`, 100 + (i % 7) * 20, 50));
    const edges = nodes.slice(1).map((n, i) => ({ from: `n${Math.floor(i / 3)}`, to: n.id }));
    const started = Date.now();
    const placed = layoutGraph(nodes, edges);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(overlaps(nodes, placed, DEFAULT_GAPS.node)).toEqual([]);
  });
});

type Spot = { x: number; y: number };

/** Does the straight piece from p to q touch the box (grown by pad on every side)? */
function crosses(p: Spot, q: Spot, box: { x: number; y: number; w: number; h: number }, pad = 0) {
  let t0 = 0;
  let t1 = 1;
  const d = { x: q.x - p.x, y: q.y - p.y };
  const sides: [number, number][] = [
    [-d.x, p.x - (box.x - pad)],
    [d.x, box.x + box.w + pad - p.x],
    [-d.y, p.y - (box.y - pad)],
    [d.y, box.y + box.h + pad - p.y],
  ];
  for (const [direction, distance] of sides) {
    if (direction === 0) {
      if (distance < 0) return false;
    } else {
      const t = distance / direction;
      if (direction < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}

describe("layoutDiagram: where the arrows bend", () => {
  it("gives the same boxes as layoutGraph", () => {
    const nodes = [node("a"), node("b"), node("c")];
    const edges = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ];
    expect([...layoutDiagram(nodes, edges).nodes]).toEqual([...layoutGraph(nodes, edges)]);
  });

  it("lets a plain arrow run straight", () => {
    const nodes = [node("a"), node("b"), node("c")];
    const edges = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ];
    const { bends } = layoutDiagram(nodes, edges);
    expect(bends.get(edgeKey("a", "b"))).toEqual([]);
    expect(bends.get(edgeKey("b", "c"))).toEqual([]);
  });

  it("bends an arrow that would run through a box on the way", () => {
    const nodes = [node("a"), node("b"), node("c")];
    const edges = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "a", to: "c" },
    ];
    const { nodes: placed, bends } = layoutDiagram(nodes, edges);
    const around = bends.get(edgeKey("a", "c"))!;
    expect(around.length).toBeGreaterThan(0);
    const middle = { x: placed.get("b")!.x, y: placed.get("b")!.y, w: 120, h: 60 };
    const centre = (id: string) => ({ x: placed.get(id)!.x + 60, y: placed.get(id)!.y + 30 });
    const path = [centre("a"), ...around, centre("c")];
    for (let i = 0; i + 1 < path.length; i++) {
      expect(crosses(path[i], path[i + 1], middle, 4)).toBe(false);
    }
  });

  it("keeps the bends in the same space as the boxes", () => {
    const nodes = [node("a"), node("b"), node("c")];
    const edges = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "a", to: "c" },
    ];
    const { nodes: placed, bends } = layoutDiagram(nodes, edges);
    const [bend] = bends.get(edgeKey("a", "c"))!;
    expect(bend.x).toBeGreaterThan(placed.get("a")!.x);
    expect(bend.x).toBeLessThan(placed.get("c")!.x + 120);
  });
});
