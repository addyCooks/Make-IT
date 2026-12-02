import { z } from "zod";
import { ToolError } from "../errors";
import { changeNode } from "../graph/change";
import { unknownNodeError } from "../graph/checks";
import { readGraph } from "../graph/read";
import { NODE_KINDS } from "../graph/types";
import { loadBoard, totals } from "./board";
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
    if (label === undefined && kind === undefined) {
      throw new ToolError("Give a new label, a new kind, or both. There is nothing to change.");
    }
    const { elements, graph } = await loadBoard(access, path);
    const result = changeNode(elements, graph, id, { label, kind });
    if (!result) {
      throw unknownNodeError(
        id,
        graph.nodes.map((node) => node.id),
      );
    }
    if (result.changed.length === 0) {
      const node = graph.nodes.find((candidate) => candidate.id === id)!;
      return `Nothing changed: '${id}' already says "${node.label}" and is a ${node.kind}.`;
    }
    await access.writeBoard(path, result.elements, { overwrite: true });
    const warning = result.cramped
      ? ` Warning: there is no room round '${id}' for the new words without running into another box, so the box kept its size and the words may not fit. Use shorter words, or make room in Make IT.`
      : "";
    return `Updated '${id}': ${result.changed.join(" and ")}. The board has ${totals(readGraph(result.elements))}.${warning}`;
  },
});
