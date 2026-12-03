import type { SceneElement } from "@/lib/elements/types";
import { ToolError } from "../errors";
import { buildDiagram } from "../graph/build";
import { changeNode } from "../graph/change";
import { checkNewGraph, unknownNodeError } from "../graph/checks";
import { connectNodes, labelId, withConnected } from "../graph/connect";
import { edgeKey } from "../graph/layout";
import { withoutNode } from "../graph/modify";
import { readGraph, type BoardGraph } from "../graph/read";
import type { EdgeSpec, NodeKind, NodeSpec } from "../graph/types";
import { plural } from "./text";

// The logic of the tools that make and change a board, as pure functions: elements in, elements and a message out.
// They know nothing about where a board lives (a file, a saved board), so the local server and the hosted one share them.
// Each one checks its input first and throws a ToolError that says what to change.

/** What an editing tool did: the board after it, what to tell the agent, and whether anything really changed. */
export interface Edit {
  elements: SceneElement[];
  message: string;
  changed: boolean;
}

/** "3 nodes and 2 edges". */
export const totals = (graph: BoardGraph) =>
  `${plural(graph.nodes.length, "node")} and ${plural(graph.edges.length, "edge")}`;

/** The boxes and arrows that are on a board, and what the checks need to know about them. */
function knownOf(elements: readonly SceneElement[]) {
  const graph = readGraph(elements);
  const knownEdges = new Set<string>();
  for (const edge of graph.edges) {
    knownEdges.add(edgeKey(edge.from, edge.to));
    if (edge.bothWays) knownEdges.add(edgeKey(edge.to, edge.from));
  }
  return { graph, known: new Map(graph.nodes.map((n) => [n.id, n.label])), knownEdges };
}

/** The elements of a new board for these nodes and edges. */
export function boardFromNodes(
  nodes: readonly NodeSpec[],
  edges: readonly EdgeSpec[],
): SceneElement[] {
  checkNewGraph({ nodes, edges, known: new Map(), knownEdges: new Set() });
  return buildDiagram(nodes, edges);
}

export function addNodesTo(
  elements: readonly SceneElement[],
  input: { nodes: readonly NodeSpec[]; edges: readonly EdgeSpec[] },
  name: string,
): Edit {
  const { nodes, edges } = input;
  const { known, knownEdges } = knownOf(elements);
  checkNewGraph({ nodes, edges, known, knownEdges });
  const used = new Set(elements.map((element) => element.id));
  for (const { id } of nodes) {
    if (used.has(id) || used.has(labelId(id))) {
      throw new ToolError(
        `The id '${id}' is already used by another element of the board. Choose a different id.`,
      );
    }
  }
  const next = withConnected(elements, buildDiagram(nodes, edges, elements));
  return {
    elements: next,
    changed: true,
    message: [
      `Added ${plural(nodes.length, "node")} and ${plural(edges.length, "edge")} to ${name}. The board now has ${totals(readGraph(next))}.`,
      `New node ids: ${nodes.map((node) => node.id).join(", ")}.`,
    ].join("\n"),
  };
}

export function addEdgesTo(
  elements: readonly SceneElement[],
  input: { edges: readonly EdgeSpec[] },
  name: string,
): Edit {
  const { known, knownEdges } = knownOf(elements);
  checkNewGraph({ nodes: [], edges: input.edges, known, knownEdges });
  const next = withConnected(elements, connectNodes(input.edges, elements));
  return {
    elements: next,
    changed: true,
    message: `Added ${plural(input.edges.length, "edge")} to ${name}. The board now has ${totals(readGraph(next))}.`,
  };
}

export function updateNodeIn(
  elements: readonly SceneElement[],
  input: { id: string; label?: string; kind?: NodeKind },
): Edit {
  const { id, label, kind } = input;
  if (label === undefined && kind === undefined) {
    throw new ToolError("Give a new label, a new kind, or both. There is nothing to change.");
  }
  const { graph } = knownOf(elements);
  const result = changeNode(elements, graph, id, { label, kind });
  if (!result) {
    throw unknownNodeError(
      id,
      graph.nodes.map((node) => node.id),
    );
  }
  if (result.changed.length === 0) {
    const node = graph.nodes.find((candidate) => candidate.id === id)!;
    return {
      elements: [...elements],
      changed: false,
      message: `Nothing changed: '${id}' already says "${node.label}" and is a ${node.kind}.`,
    };
  }
  const warning = result.cramped
    ? ` Warning: there is no room round '${id}' for the new words without running into another box, so the box kept its size and the words may not fit. Use shorter words, or make room in Make IT.`
    : "";
  return {
    elements: result.elements,
    changed: true,
    message: `Updated '${id}': ${result.changed.join(" and ")}. The board has ${totals(readGraph(result.elements))}.${warning}`,
  };
}

export function removeNodeFrom(elements: readonly SceneElement[], input: { id: string }): Edit {
  const { id } = input;
  const { graph } = knownOf(elements);
  const removal = withoutNode(elements, graph, id);
  if (!removal) {
    throw unknownNodeError(
      id,
      graph.nodes.map((node) => node.id),
    );
  }
  const label = graph.nodes.find((node) => node.id === id)?.label.replace(/\s*\n\s*/g, " / ");
  const arrows = removal.removedEdges.map((edge) => `${edge.from} -> ${edge.to}`);
  return {
    elements: removal.elements,
    changed: true,
    message: [
      `Removed '${id}'${label ? ` (${label})` : ""} and the words in it${
        arrows.length > 0
          ? `, and ${plural(arrows.length, "edge")} that joined it (${arrows.join(", ")})`
          : ""
      }.`,
      `${totals(readGraph(removal.elements))} remain.`,
    ].join(" "),
  };
}
