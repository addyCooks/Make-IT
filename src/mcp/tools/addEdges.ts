import { checkNewGraph } from "../graph/checks";
import { connectNodes, withConnected } from "../graph/connect";
import { readGraph } from "../graph/read";
import { loadBoard, totals } from "./board";
import { defineTool } from "./define";
import { boardPath, edgeList } from "./schemas";
import { plural } from "./text";

export const addEdges = defineTool({
  name: "add_edges",
  title: "Add arrows",
  description:
    "Adds arrows between nodes that are already on a board. Use the node ids (describe_board lists them). Nothing else on the board moves. " +
    "An arrow that already exists, an arrow from a node to itself, and an arrow to a node that is not there are refused, with a hint. " +
    "This edits the board file in place.",
  readOnly: false,
  inputSchema: {
    path: boardPath,
    edges: edgeList.min(1).describe("The arrows to add, by node id."),
  },
  async run({ path, edges }, access) {
    const { elements, known, knownEdges } = await loadBoard(access, path);
    checkNewGraph({ nodes: [], edges, known, knownEdges });
    const next = withConnected(elements, connectNodes(edges, elements));
    await access.writeBoard(path, next, { overwrite: true });
    return `Added ${plural(edges.length, "edge")} to ${path}. The board now has ${totals(readGraph(next))}.`;
  },
});
