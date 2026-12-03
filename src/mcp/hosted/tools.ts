import { z } from "zod";
import type { BoardSummary } from "@/lib/boards/api";
import { addEdgesTo, addNodesTo, boardFromNodes, removeNodeFrom, updateNodeIn } from "../core/edit";
import { codeFrom, compareElements, describeElements, svgFrom } from "../core/read";
import { plural } from "../core/text";
import { ToolError } from "../errors";
import { NODE_KINDS } from "../graph/types";
import { defineToolFor, type ToolOf } from "../tools/define";
import { edgeList, nodeId, nodeLabel, nodeList } from "../tools/schemas";
import type { HostedBoards } from "./store";

// The tools of the hosted connector: the same nine as the local server, working on the boards saved in a person's
// account instead of files, plus list_boards to find them. The logic is the shared cores (core/); what is different is
// that a board is named by its name or id, there are no files, and every answer says where to open the board.

/** The biggest picture handed back as text. The apps that use the connector cut off much longer answers. */
const MAX_SVG_CHARS = 70_000;
const MAX_BOARDS_LISTED = 100;

const board = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .describe("The board's name or id (list_boards shows both).");
const tool = <Shape extends z.ZodRawShape>(
  spec: Parameters<typeof defineToolFor<HostedBoards, Shape>>[0],
) => defineToolFor<HostedBoards, Shape>(spec);

const roleWords = (role: BoardSummary["role"]) =>
  role === "owner" ? "the owner" : role === "editor" ? "an editor" : "a viewer";

/** Changes a board and answers with what the change said, and where to open it. */
async function change(
  boards: HostedBoards,
  reference: string,
  make: (
    previous: Parameters<Parameters<HostedBoards["edit"]>[1]>[0],
    found: BoardSummary,
  ) => { elements: readonly import("@/lib/elements/types").SceneElement[]; message: string },
): Promise<string> {
  const { board: found, result } = await boards.edit(reference, (previous, current) => {
    const made = make(previous, current);
    return { elements: made.elements, result: made.message };
  });
  return `${result}\nOpen it: ${boards.link(found)}`;
}

export const HOSTED_TOOLS: readonly ToolOf<HostedBoards>[] = [
  tool({
    name: "list_boards",
    title: "List my boards",
    description:
      "Lists the Make IT boards saved in the signed-in person's account: each one's name, id, the person's role (owner, editor or viewer) and when it last changed. Start here to find a board, then use its name or id with the other tools. It never changes anything.",
    readOnly: true,
    inputSchema: {},
    async run(_input, boards) {
      const all = await boards.list();
      if (all.length === 0) return "You have no boards yet. Use create_board to make one.";
      const lines = all
        .slice(0, MAX_BOARDS_LISTED)
        .map((b) => `- ${b.name} (${b.role}): id ${b.id}, updated ${b.updatedAt.slice(0, 10)}`);
      if (all.length > MAX_BOARDS_LISTED) {
        lines.push(`(and ${all.length - MAX_BOARDS_LISTED} more not shown)`);
      }
      return [`Your boards (${all.length}):`, ...lines].join("\n");
    },
  }),

  tool({
    name: "create_board",
    title: "Create a board",
    description:
      "Creates a new saved board in the person's account from boxes and arrows. You give the board a name and describe the nodes (id, label, kind) and the edges (from, to, optional label); the layout is automatic (left to right, no overlaps), so never give coordinates. " +
      "Kinds: box (default; a service or component), diamond (a decision or a database), ellipse (a start, a user or an outside system), note (a sticky note with free text). " +
      "Use \\n in a label for several lines (an entity table: its name, then one column per line). The name must be new: a board that already exists is never replaced. The answer includes the address to open the board.",
    readOnly: false,
    inputSchema: {
      name: z.string().min(1).max(100).describe("The new board's name (1 to 100 characters)."),
      nodes: nodeList.min(1),
      edges: edgeList.default([]).describe("The arrows between the nodes, by node id."),
    },
    async run({ name, nodes, edges }, boards) {
      const elements = boardFromNodes(nodes, edges); // checked before anything is made
      const created = await boards.create(name, elements);
      return [
        `Created the board '${created.name}' with ${plural(nodes.length, "node")} and ${plural(edges.length, "edge")}. The layout is automatic.`,
        `Node ids: ${nodes.map((n) => n.id).join(", ")}.`,
        `Open it: ${boards.link(created)}`,
      ].join("\n");
    },
  }),

  tool({
    name: "describe_board",
    title: "Describe a board",
    description:
      "Reads a saved board (by its name or id) and describes it in words: a summary, the components, the connections, groups and notes (the same text the system-design interviewer reads), followed by every node with its id, kind and label and every edge. Use it to see what is on a board and to find the node ids that add_edges, update_node and remove_node need. It works on boards drawn by hand too. It never changes the board.",
    readOnly: true,
    inputSchema: { board },
    async run({ board: reference }, boards) {
      const { board: found, elements } = await boards.read(reference);
      return [
        `Board '${found.name}' (you are ${roleWords(found.role)}). Open it: ${boards.link(found)}`,
        describeElements(elements),
      ].join("\n\n");
    },
  }),

  tool({
    name: "add_nodes",
    title: "Add nodes",
    description:
      "Adds new nodes (and arrows) to a saved board, found by its name or id. The new nodes are laid out automatically in a block below the drawing that is already there, so never give coordinates; existing elements are never moved. An edge may join two new nodes, or a new node and one that is already on the board (use its id; describe_board lists them). Ids must be new. Changes the board; people who have it open see the change at once. Needs the owner or editor role.",
    readOnly: false,
    inputSchema: {
      board,
      nodes: nodeList.min(1),
      edges: edgeList
        .default([])
        .describe("Arrows between the new nodes, or between a new node and an existing one."),
    },
    run: ({ board: reference, nodes, edges }, boards) =>
      change(boards, reference, (previous, found) => {
        const edit = addNodesTo(previous, { nodes, edges }, found.name);
        return { elements: edit.elements, message: edit.message };
      }),
  }),

  tool({
    name: "add_edges",
    title: "Add arrows",
    description:
      "Adds arrows between nodes that are already on a saved board (found by its name or id). Use the node ids (describe_board lists them). Nothing else on the board moves. An arrow that already exists, an arrow from a node to itself, and an arrow to a node that is not there are refused, with a hint. Changes the board. Needs the owner or editor role.",
    readOnly: false,
    inputSchema: { board, edges: edgeList.min(1).describe("The arrows to add, by node id.") },
    run: ({ board: reference, edges }, boards) =>
      change(boards, reference, (previous, found) => {
        const edit = addEdgesTo(previous, { edges }, found.name);
        return { elements: edit.elements, message: edit.message };
      }),
  }),

  tool({
    name: "update_node",
    title: "Change a node",
    description:
      "Changes one node of a saved board (found by its name or id), by the node's id (describe_board lists the ids): its label (the words in it), its kind (box, diamond, ellipse or note), or both. The node keeps its id and its middle, so its arrows stay stuck to it and follow its new outline. It grows when the new label needs more room (and there is room), and never shrinks. Nothing else moves. Changes the board. Needs the owner or editor role.",
    readOnly: false,
    inputSchema: {
      board,
      id: nodeId.describe("The id of the node to change."),
      label: nodeLabel.optional().describe("The new words for the node. Leave out to keep them."),
      kind: z.enum(NODE_KINDS).optional().describe("The new kind. Leave out to keep it."),
    },
    run: ({ board: reference, id, label, kind }, boards) =>
      change(boards, reference, (previous) => {
        const edit = updateNodeIn(previous, { id, label, kind });
        return { elements: edit.changed ? edit.elements : previous, message: edit.message };
      }),
  }),

  tool({
    name: "remove_node",
    title: "Remove a node",
    description:
      "Removes one node from a saved board (found by its name or id), by the node's id (describe_board lists the ids). The words written in it go with it, and so does every arrow that joins it to another node (with the words along those arrows); nothing else on the board moves. The answer says exactly which arrows were removed. Changes the board. Needs the owner or editor role.",
    readOnly: false,
    inputSchema: { board, id: nodeId.describe("The id of the node to remove.") },
    run: ({ board: reference, id }, boards) =>
      change(boards, reference, (previous) => {
        const edit = removeNodeFrom(previous, { id });
        return { elements: edit.elements, message: edit.message };
      }),
  }),

  tool({
    name: "export_svg",
    title: "Draw a board as a picture",
    description:
      "Draws a saved board (by its name or id) as an SVG picture in the hand-drawn look, and returns the SVG as text for you to save or show. Options: theme (light or dark), background (true paints the paper colour), scale (1 to 3). A picture that is too big to return as text is refused with the address of the board, where it can be exported from the website. It never changes the board.",
    readOnly: true,
    inputSchema: {
      board,
      theme: z.enum(["light", "dark"]).default("light"),
      background: z.boolean().default(true).describe("Paint the paper colour behind the drawing."),
      scale: z.number().int().min(1).max(3).default(1).describe("1, 2 or 3: how big it is shown."),
    },
    async run({ board: reference, theme, background, scale }, boards) {
      const { board: found, elements } = await boards.read(reference);
      const picture = svgFrom(elements, { theme, background, scale }, found.name);
      if (picture.length > MAX_SVG_CHARS) {
        throw new ToolError(
          `The picture of '${found.name}' is too big to hand back here (${Math.round(picture.length / 1000)} KB). Open the board on the website and export it from there: ${boards.link(found)}`,
        );
      }
      return picture;
    },
  }),

  tool({
    name: "board_to_code",
    title: "Turn a board into code",
    description:
      'Turns a saved board (by its name or id) into code and returns it as text. mode "er": every box is a table (the first line is its name, then one column per line such as "email: text unique", with words like pk, unique or fk) and every arrow is a foreign key from the table it leaves to the table it points at; you get SQL and a Prisma schema (format: sql, prisma or both, default both). ' +
      'mode "components": every box is a React component (named by its first line) and an arrow means the component it leaves renders the component it points at; you get the folder tree and the files. Only box nodes are read, and every arrow must join two boxes. Warnings come after the code; when the board can not be converted you get the reasons as an error. It never changes the board.',
    readOnly: true,
    inputSchema: {
      board,
      mode: z
        .enum(["er", "components"])
        .describe('"er" for tables and foreign keys, "components" for a React component tree.'),
      format: z
        .enum(["sql", "prisma", "both"])
        .optional()
        .describe('For mode "er" only. Default both.'),
    },
    async run({ board: reference, mode, format }, boards) {
      const { board: found, elements } = await boards.read(reference);
      return codeFrom(elements, { mode, format }, found.name);
    },
  }),

  tool({
    name: "compare_boards",
    title: "Compare two boards",
    description:
      "Compares two saved boards (each by its name or id), the first as the base ('before') and the second as the new one ('after'), the way Make IT compares two branches of a board. It lists the nodes and arrows that were added, removed or changed, then the changes to the drawn elements with counts. It never changes either board.",
    readOnly: true,
    inputSchema: {
      boardA: board.describe("The base board (before): its name or id."),
      boardB: board.describe("The board to compare with it (after): its name or id."),
    },
    async run({ boardA, boardB }, boards) {
      const before = await boards.read(boardA);
      const after = await boards.read(boardB);
      return compareElements(before.elements, after.elements, before.board.name, after.board.name);
    },
  }),
];
