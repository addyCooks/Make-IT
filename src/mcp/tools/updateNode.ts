import { z } from "zod";
import { updateNodeIn } from "../core/edit";
import { NODE_KINDS } from "../graph/types";
import { defineTool } from "./define";
import { boardPath, nodeId, nodeLabel } from "./schemas";

export const updateNode = defineTool({
  name: "update_node",
  title: "Change a node",
  description:
    "Changes one node of a board, by its id (describe_board lists the ids): its label (the words in it), its kind (box, diamond, ellipse or note), or both. " +
    "The node keeps its id and its middle, so its arrows stay stuck to it and follow its new outline. It grows when the new label needs more room, and never shrinks. Nothing else moves. " +
    "This edits the board file in place.",
  readOnly: false,
  inputSchema: {
    path: boardPath,
    id: nodeId.describe("The id of the node to change."),
    label: nodeLabel.optional().describe("The new words for the node. Leave out to keep them."),
    kind: z.enum(NODE_KINDS).optional().describe("The new kind. Leave out to keep it."),
  },
  async run({ path, id, label, kind }, access) {
    const edit = updateNodeIn(await access.readBoard(path), { id, label, kind });
    if (edit.changed) await access.writeBoard(path, edit.elements, { overwrite: true });
    return edit.message;
  },
});
