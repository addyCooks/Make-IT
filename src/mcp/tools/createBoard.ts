import { z } from "zod";
import { buildDiagram } from "../graph/build";
import { checkNewGraph } from "../graph/checks";
import { defineTool } from "./define";
import { boardPath, edgeList, nodeList } from "./schemas";

export const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

export const createBoard = defineTool({
  name: "create_board",
  title: "Create a board",
  description:
    "Creates a new Make IT diagram file (.makeit) from boxes and arrows. You describe the nodes (id, label, kind) and the edges (from, to, optional label); the layout is automatic (left to right, no overlaps), so never give coordinates. " +
    "Kinds: box (default; a service or component), diamond (a decision or a database), ellipse (a start, a user or an outside system), note (a sticky note with free text). " +
    "Use \\n in a label for several lines (an entity table: its name, then one column per line). " +
    "The file must not exist yet: an existing file is never replaced unless overwrite is true. The path is inside the folder the server was started with.",
  readOnly: false,
  inputSchema: {
    path: boardPath,
    nodes: nodeList.min(1),
    edges: edgeList.default([]).describe("The arrows between the nodes, by node id."),
    overwrite: z
      .boolean()
      .default(false)
      .describe("Replace the file if it already exists. Default false."),
  },
  async run({ path, nodes, edges, overwrite }, access) {
    checkNewGraph({ nodes, edges, known: new Map(), knownEdges: new Set() });
    const written = await access.writeBoard(path, buildDiagram(nodes, edges), { overwrite });
    return [
      `Created ${written} with ${plural(nodes.length, "node")} and ${plural(edges.length, "edge")}. The layout is automatic.`,
      `Node ids: ${nodes.map((node) => node.id).join(", ")}.`,
      "Use these ids with add_edges, update_node and remove_node, and open the file in Make IT to see it.",
    ].join("\n");
  },
});
