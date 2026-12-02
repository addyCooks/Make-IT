import { updateBoundArrows } from "@/lib/elements/binding";
import type { SceneElement } from "@/lib/elements/types";
import { applyPatches } from "@/lib/scene/patch";
import type { BoardGraph, GraphEdge } from "./read";

/**
 * The board without one box: its shape (or note), the texts that hold its words, and every arrow that joins it to
 * another box, with the words along those arrows. Everything else stays exactly as it was. An arrow that was stuck to
 * the box at one end only lets go of it and stays where it is. Null when there is no such box.
 */
export function withoutNode(
  elements: readonly SceneElement[],
  graph: BoardGraph,
  id: string,
): { elements: SceneElement[]; removedEdges: GraphEdge[] } | null {
  const node = graph.nodes.find((candidate) => candidate.id === id);
  if (!node) return null;
  const removedEdges = graph.edges.filter((edge) => edge.from === id || edge.to === id);
  const gone = new Set([
    id,
    ...node.labelIds,
    ...removedEdges.flatMap((edge) => [edge.id, ...edge.labelIds]),
  ]);
  const remaining = elements.filter((element) => !gone.has(element.id));
  const patches = updateBoundArrows(remaining, gone);
  return { elements: applyPatches(remaining, patches) as SceneElement[], removedEdges };
}
