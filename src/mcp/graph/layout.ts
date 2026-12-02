import dagre from "@dagrejs/dagre";

// The auto layout for diagrams an agent describes as boxes and arrows. It is a pure function: sizes and arrows in,
// positions out. The hard work (putting boxes in layers, ordering them to cross few arrows, breaking cycles) is done by
// dagre, a small MIT library; everything around it (clean ids, the corner at 0,0, whole numbers, the bends that keep an
// arrow off the boxes in its way) is ours.

export interface LayoutNode {
  id: string;
  width: number;
  height: number;
}

export interface LayoutEdge {
  from: string;
  to: string;
}

export interface Gaps {
  /** Empty space between one layer (column) of boxes and the next, where the arrows run. */
  layer: number;
  /** Empty space between two boxes in the same layer. */
  node: number;
}

export interface Spot {
  x: number;
  y: number;
}

export interface Diagram {
  /** The top-left corner of every box. */
  nodes: Map<string, Spot>;
  /** For an arrow that would cross another box: the points to bend through, in order. Empty for a straight arrow. */
  bends: Map<string, Spot[]>;
}

export const DEFAULT_GAPS: Gaps = { layer: 100, node: 40 };

/** How far from a box an arrow has to stay when it goes round it. */
export const CLEARANCE = 8;

/** The name of an arrow in `Diagram.bends`. */
export const edgeKey = (from: string, to: string) => `${from}\u0000${to}`;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Does the straight piece from p to q touch the box, grown by `pad` on every side? */
export function segmentTouchesBox(p: Spot, q: Spot, box: Box, pad: number): boolean {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const sides: [number, number][] = [
    [-dx, p.x - (box.x - pad)],
    [dx, box.x + box.width + pad - p.x],
    [-dy, p.y - (box.y - pad)],
    [dy, box.y + box.height + pad - p.y],
  ];
  let enter = 0;
  let leave = 1;
  for (const [direction, room] of sides) {
    if (direction === 0) {
      if (room < 0) return false; // parallel to this side and outside it
      continue;
    }
    const t = room / direction;
    if (direction < 0) enter = Math.max(enter, t);
    else leave = Math.min(leave, t);
    if (enter > leave) return false;
  }
  return true;
}

/**
 * The top-left corner of every box, and where the arrows that need it bend. Layers run from left to right, so an
 * arrow mostly points right. No two boxes overlap, and the top-left corner of the whole drawing is at 0, 0. Arrows to
 * boxes that are not in the list, to the box itself, or repeated are left out of the layout (they do not change where
 * anything goes). An arrow that a straight line between two boxes would draw through a third one gets the route dagre
 * found for it (round that box); every other arrow has no bends.
 */
export function layoutDiagram(
  nodes: readonly LayoutNode[],
  edges: readonly LayoutEdge[],
  gaps: Partial<Gaps> = {},
): Diagram {
  const result: Diagram = { nodes: new Map(), bends: new Map() };
  if (nodes.length === 0) return result;
  const { layer, node: between } = { ...DEFAULT_GAPS, ...gaps };

  // dagre gets plain numbered names, so an id like "constructor" or "a b" can never upset it
  const names = new Map<string, string>();
  for (const { id } of nodes) if (!names.has(id)) names.set(id, `n${names.size}`);

  const graph = new dagre.graphlib.Graph({ directed: true });
  graph.setGraph({ rankdir: "LR", ranksep: layer, nodesep: between, marginx: 0, marginy: 0 });
  graph.setDefaultEdgeLabel(() => ({}));
  const sizes = new Map<string, LayoutNode>();
  for (const box of nodes) {
    if (sizes.has(box.id)) continue;
    sizes.set(box.id, box);
    graph.setNode(names.get(box.id)!, { width: box.width, height: box.height });
  }
  const arrows: LayoutEdge[] = [];
  const seen = new Set<string>();
  for (const { from, to } of edges) {
    const a = names.get(from);
    const b = names.get(to);
    if (!a || !b || a === b || seen.has(`${a}>${b}`)) continue;
    seen.add(`${a}>${b}`);
    arrows.push({ from, to });
    graph.setEdge(a, b);
  }

  dagre.layout(graph);

  // dagre gives the middle of each box: turn it into a corner, and move the whole drawing to 0, 0
  const middles = [...sizes].map(([id, box]) => ({ id, box, ...graph.node(names.get(id)!) }));
  const left = Math.min(...middles.map((m) => m.x - m.box.width / 2));
  const top = Math.min(...middles.map((m) => m.y - m.box.height / 2));
  const shift = (spot: Spot): Spot => ({
    x: Math.round(spot.x - left),
    y: Math.round(spot.y - top),
  });
  const boxes = new Map<string, Box>();
  for (const { id, box, x, y } of middles) {
    const corner = shift({ x: x - box.width / 2, y: y - box.height / 2 });
    result.nodes.set(id, corner);
    boxes.set(id, { ...corner, width: box.width, height: box.height });
  }

  for (const { from, to } of arrows) {
    const start = middleOf(boxes.get(from)!);
    const end = middleOf(boxes.get(to)!);
    const blocked = [...boxes].some(
      ([id, box]) => id !== from && id !== to && segmentTouchesBox(start, end, box, CLEARANCE),
    );
    const route = graph.edge(names.get(from)!, names.get(to)!).points ?? [];
    // the first and last points are on the two boxes; the ones in between are the bends
    result.bends.set(edgeKey(from, to), blocked ? route.slice(1, -1).map(shift) : []);
  }
  return result;
}

const middleOf = (box: Box): Spot => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** Just the top-left corner of every box (see layoutDiagram). */
export function layoutGraph(
  nodes: readonly LayoutNode[],
  edges: readonly LayoutEdge[],
  gaps: Partial<Gaps> = {},
): Map<string, Spot> {
  return layoutDiagram(nodes, edges, gaps).nodes;
}
