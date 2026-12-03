import { addNodesTo } from "../core/edit";
import { defineTool } from "./define";
import { boardPath, edgeList, nodeList } from "./schemas";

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
    const edit = addNodesTo(await access.readBoard(path), { nodes, edges }, path);
    await access.writeBoard(path, edit.elements, { overwrite: true });
    return edit.message;
  },
});
