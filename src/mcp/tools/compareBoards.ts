import { compareElements } from "../core/read";
import { defineTool } from "./define";
import { boardPath } from "./schemas";

export const compareBoards = defineTool({
  name: "compare_boards",
  title: "Compare two boards",
  description:
    "Compares two board files, the first as the base ('before') and the second as the new one ('after'), the way Make IT compares two branches of a board. " +
    "It lists the nodes and arrows that were added, removed or changed, then the changes to the drawn elements with counts. It never changes either file.",
  readOnly: true,
  inputSchema: {
    pathA: boardPath.describe("The base board (before)."),
    pathB: boardPath.describe("The board to compare with it (after)."),
  },
  async run({ pathA, pathB }, access) {
    return compareElements(
      await access.readBoard(pathA),
      await access.readBoard(pathB),
      pathA,
      pathB,
    );
  },
});
