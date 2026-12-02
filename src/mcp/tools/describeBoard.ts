import { describeDiagram } from "@/lib/ai/diagramText";
import { oneLine } from "../graph/compare";
import { readGraph } from "../graph/read";
import { defineTool } from "./define";
import { boardPath } from "./schemas";

const MAX_NODES_LISTED = 300;
const MAX_EDGES_LISTED = 400;

export const describeBoard = defineTool({
  name: "describe_board",
  title: "Describe a board",
  description:
    "Reads a board and describes it in words: a summary, the components, the connections, groups and notes (the same text the system-design interviewer reads), followed by every node with its id, kind and label and every edge. " +
    "Use it to see what is on a board, and to find the node ids that add_edges, update_node and remove_node need. It works on boards drawn by hand in Make IT too. It never changes the file.",
  readOnly: true,
  inputSchema: { path: boardPath },
  async run({ path }, access) {
    const elements = await access.readBoard(path);
    const description = describeDiagram(elements);
    const graph = readGraph(elements);
    if (graph.nodes.length === 0 && graph.edges.length === 0) return description;

    const nodes = graph.nodes
      .slice(0, MAX_NODES_LISTED)
      .map((node) => `- ${node.id} (${node.kind})${node.label ? `: ${oneLine(node.label)}` : ""}`);
    if (graph.nodes.length > MAX_NODES_LISTED) {
      nodes.push(`(and ${graph.nodes.length - MAX_NODES_LISTED} more nodes)`);
    }
    const edges = graph.edges.slice(0, MAX_EDGES_LISTED).map((edge) => {
      const arrow = edge.bothWays ? "<->" : "->";
      return `- ${edge.from} ${arrow} ${edge.to}${edge.label ? `: "${oneLine(edge.label, 60)}"` : ""}`;
    });
    if (graph.edges.length > MAX_EDGES_LISTED) {
      edges.push(`(and ${graph.edges.length - MAX_EDGES_LISTED} more edges)`);
    }
    const loose =
      graph.unconnectedArrows > 0
        ? [`${graph.unconnectedArrows} arrow(s) do not join two nodes and are not listed.`]
        : [];
    return [
      description,
      ["Nodes (the ids to use with the other tools):", ...nodes].join("\n"),
      ...(edges.length > 0 ? [["Edges:", ...edges].join("\n")] : []),
      ...loose,
    ].join("\n\n");
  },
});
