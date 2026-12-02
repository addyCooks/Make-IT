import dagre from "@dagrejs/dagre";

// The auto layout for diagrams an agent describes as boxes and arrows. It is a pure function: sizes and arrows in,
// positions out. The hard work (putting boxes in layers, ordering them to cross few arrows, breaking cycles) is done by
// dagre, a small MIT library; everything around it (clean ids, the corner at 0,0, whole numbers) is ours.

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

export const DEFAULT_GAPS: Gaps = { layer: 100, node: 40 };

/**
 * The top-left corner of every box. Layers run from left to right, so an arrow mostly points right. No two boxes
 * overlap, and the top-left corner of the whole drawing is at 0, 0. Arrows to boxes that are not in the list, to the
 * box itself, or repeated are left out of the layout (they do not change where anything goes).
 */
export function layoutGraph(
  nodes: readonly LayoutNode[],
  edges: readonly LayoutEdge[],
  gaps: Partial<Gaps> = {},
): Map<string, { x: number; y: number }> {
  const placed = new Map<string, { x: number; y: number }>();
  if (nodes.length === 0) return placed;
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
  const seen = new Set<string>();
  for (const { from, to } of edges) {
    const a = names.get(from);
    const b = names.get(to);
    if (!a || !b || a === b || seen.has(`${a}>${b}`)) continue;
    seen.add(`${a}>${b}`);
    graph.setEdge(a, b);
  }

  dagre.layout(graph);

  // dagre gives the middle of each box: turn it into a corner, and move the whole drawing to 0, 0
  const corners = [...sizes].map(([id, box]) => {
    const middle = graph.node(names.get(id)!);
    return { id, x: middle.x - box.width / 2, y: middle.y - box.height / 2 };
  });
  const left = Math.min(...corners.map((corner) => corner.x));
  const top = Math.min(...corners.map((corner) => corner.y));
  for (const { id, x, y } of corners)
    placed.set(id, { x: Math.round(x - left), y: Math.round(y - top) });
  return placed;
}
