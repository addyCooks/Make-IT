import type { SceneElement } from "@/lib/elements/types";
import type { FileAccess } from "../files";
import { edgeKey } from "../graph/layout";
import { readGraph, type BoardGraph } from "../graph/read";
import { plural } from "./text";

export interface LoadedBoard {
  elements: SceneElement[];
  graph: BoardGraph;
  /** The boxes on the board: id to what is written in it. */
  known: Map<string, string>;
  /** The arrows on the board, as edgeKey(from, to) (both ways for an arrow with a head at each end). */
  knownEdges: Set<string>;
}

/** Reads a board file and what an agent needs to know about it to change it. */
export async function loadBoard(access: FileAccess, path: string): Promise<LoadedBoard> {
  const elements = await access.readBoard(path);
  const graph = readGraph(elements);
  const knownEdges = new Set<string>();
  for (const edge of graph.edges) {
    knownEdges.add(edgeKey(edge.from, edge.to));
    if (edge.bothWays) knownEdges.add(edgeKey(edge.to, edge.from));
  }
  return { elements, graph, known: new Map(graph.nodes.map((n) => [n.id, n.label])), knownEdges };
}

/** "3 nodes and 2 edges". */
export const totals = (graph: BoardGraph) =>
  `${plural(graph.nodes.length, "node")} and ${plural(graph.edges.length, "edge")}`;
