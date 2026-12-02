import { buildDiagram } from "../graph/build";
import { checkNewGraph } from "../graph/checks";
import { labelId, withConnected } from "../graph/connect";
import { ToolError } from "../errors";
import { readGraph } from "../graph/read";
import { loadBoard, totals } from "./board";
import { defineTool } from "./define";
import { boardPath, edgeList, nodeList } from "./schemas";
import { plural } from "./text";

export const addNodes = defineTool({
  name: "add_nodes",
  title: "Add nodes",
  description:
    "Adds new nodes (and arrows) to an existing board. The new nodes are laid out automatically in a block below the drawing that is already there, so never give coordinates; existing elements are never moved. " +
    "An edge may join two new nodes, or a new node and one that is already on the board (use its id; describe_board lists them). Ids must be new. " +
    "This edits the board file in place.",
  readOnly: false,
  inputSchema: {
    path: boardPath,
    nodes: nodeList.min(1),
    edges: edgeList
      .default([])
      .describe("Arrows between the new nodes, or between a new node and an existing one."),
  },
  async run({ path, nodes, edges }, access) {
    const { elements, known, knownEdges } = await loadBoard(access, path);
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
    await access.writeBoard(path, next, { overwrite: true });
    return [
      `Added ${plural(nodes.length, "node")} and ${plural(edges.length, "edge")} to ${path}. The board now has ${totals(readGraph(next))}.`,
      `New node ids: ${nodes.map((node) => node.id).join(", ")}.`,
    ].join("\n");
  },
});
