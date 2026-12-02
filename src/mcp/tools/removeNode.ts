import { unknownNodeError } from "../graph/checks";
import { withoutNode } from "../graph/modify";
import { readGraph } from "../graph/read";
import { loadBoard, totals } from "./board";
import { defineTool } from "./define";
import { boardPath, nodeId } from "./schemas";
import { plural } from "./text";

export const removeNode = defineTool({
  name: "remove_node",
  title: "Remove a node",
  description:
    "Removes one node from a board, by its id (describe_board lists the ids). The words written in it go with it, and so does every arrow that joins it to another node (with the words along those arrows); nothing else on the board moves. " +
    "This edits the board file in place, and the tool says exactly which arrows were removed.",
  readOnly: false,
  inputSchema: {
    path: boardPath,
    id: nodeId.describe("The id of the node to remove."),
  },
  async run({ path, id }, access) {
    const { elements, graph } = await loadBoard(access, path);
    const removal = withoutNode(elements, graph, id);
    if (!removal) throw unknownNodeError(id, [...graph.nodes.map((node) => node.id)]);
    await access.writeBoard(path, removal.elements, { overwrite: true });
    const label = graph.nodes.find((node) => node.id === id)?.label.replace(/\s*\n\s*/g, " / ");
    const arrows = removal.removedEdges.map((edge) => `${edge.from} -> ${edge.to}`);
    return [
      `Removed '${id}'${label ? ` (${label})` : ""} and the words in it${
        arrows.length > 0
          ? `, and ${plural(arrows.length, "edge")} that joined it (${arrows.join(", ")})`
          : ""
      }.`,
      `${totals(readGraph(removal.elements))} remain.`,
    ].join(" ");
  },
});
