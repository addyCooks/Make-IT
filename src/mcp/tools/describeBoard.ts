import { describeElements } from "../core/read";
import { defineTool } from "./define";
import { boardPath } from "./schemas";

export const describeBoard = defineTool({
  name: "describe_board",
  title: "Describe a board",
  description:
    "Reads a board and describes it in words: a summary, the components, the connections, groups and notes (the same text the system-design interviewer reads), followed by every node with its id, kind and label and every edge. " +
    "Use it to see what is on a board, and to find the node ids that add_edges, update_node and remove_node need. It works on boards drawn by hand in Make IT too. It never changes the file.",
  readOnly: true,
  inputSchema: { path: boardPath },
  async run({ path }, access) {
    return describeElements(await access.readBoard(path));
  },
});
