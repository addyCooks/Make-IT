import { describeChange, diffIsEmpty, diffScenes } from "@/lib/branching/diff";
import { diffGraphs } from "../graph/compare";
import { readGraph } from "../graph/read";
import { defineTool } from "./define";
import { boardPath } from "./schemas";

const MAX_GRAPH_LINES = 40;
const MAX_ELEMENT_LINES = 20;

const listed = (lines: readonly string[], max: number) => [
  ...lines.slice(0, max).map((line) => `- ${line}`),
  ...(lines.length > max ? [`(and ${lines.length - max} more)`] : []),
];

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
    const before = await access.readBoard(pathA);
    const after = await access.readBoard(pathB);
    const diff = diffScenes(before, after);
    const heading = `Comparing ${pathA} (before) with ${pathB} (after).`;
    if (diffIsEmpty(diff)) {
      return `${heading} The boards are identical (${diff.unchanged} elements).`;
    }
    const graphLines = diffGraphs(readGraph(before), readGraph(after));
    const elementLines = [
      ...diff.added.map((element) => describeChange({ kind: "added", element })),
      ...diff.removed.map((element) => describeChange({ kind: "removed", element })),
      ...diff.changed.map((change) =>
        describeChange({ kind: "changed", element: change.after, fields: change.fields }),
      ),
    ];
    return [
      heading,
      `Elements: ${diff.added.length} added, ${diff.removed.length} removed, ${diff.changed.length} changed, ${diff.unchanged} unchanged.`,
      ...(graphLines.length > 0
        ? ["Nodes and edges:", ...listed(graphLines, MAX_GRAPH_LINES)]
        : []),
      "Drawn elements:",
      ...listed(elementLines, MAX_ELEMENT_LINES),
    ].join("\n");
  },
});
