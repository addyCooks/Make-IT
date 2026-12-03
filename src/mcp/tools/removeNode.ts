import { removeNodeFrom } from "../core/edit";
import { defineTool } from "./define";
import { boardPath, nodeId } from "./schemas";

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
    const edit = removeNodeFrom(await access.readBoard(path), { id });
    await access.writeBoard(path, edit.elements, { overwrite: true });
    return edit.message;
  },
});
