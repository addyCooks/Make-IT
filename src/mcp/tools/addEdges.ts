import { addEdgesTo } from "../core/edit";
import { defineTool } from "./define";
import { boardPath, edgeList } from "./schemas";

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
    const edit = addEdgesTo(await access.readBoard(path), { edges }, path);
    await access.writeBoard(path, edit.elements, { overwrite: true });
    return edit.message;
  },
});
