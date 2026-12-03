import { describeDiagram } from "@/lib/ai/diagramText";
import { describeChange, diffIsEmpty, diffScenes } from "@/lib/branching/diff";
import type { Problem } from "@/lib/codegen/diagram";
import { readComponentTree } from "@/lib/codegen/components";
import { readEr } from "@/lib/codegen/er";
import { generateCode } from "@/lib/codegen/generate";
import type { SceneElement } from "@/lib/elements/types";
import { elementsToSvg } from "@/lib/export/svg";
import type { Theme } from "@/lib/style/theme";
import { ToolError } from "../errors";
import { diffGraphs, oneLine } from "../graph/compare";
import { readGraph } from "../graph/read";
import { createNodeSvgDeps } from "../svgDeps";
import { plural } from "./text";

// The logic of the tools that read a board, as pure functions: elements in, text out. Where the board lives is not
// their business (see edit.ts).

const MAX_NODES_LISTED = 300;
const MAX_EDGES_LISTED = 400;
const MAX_FILES_SHOWN = 40;
const MAX_GRAPH_LINES = 40;
const MAX_ELEMENT_LINES = 20;

/** The text the interviewer reads, then every node with its id, kind and words and every edge. */
export function describeElements(elements: readonly SceneElement[]): string {
  const description = describeDiagram(elements);
  const graph = readGraph(elements);
  if (graph.nodes.length === 0 && graph.edges.length === 0) return description;

  const nodes = graph.nodes
    .slice(0, MAX_NODES_LISTED)
    .map((node) => `- ${node.id} (${node.kind})${node.label ? `: ${oneLine(node.label)}` : ""}`);
  if (graph.nodes.length > MAX_NODES_LISTED) {
    nodes.push(`(and ${graph.nodes.length - MAX_NODES_LISTED} more nodes)`);
  }
  const edges = graph.edges.slice(0, MAX_EDGES_LISTED).map((edge) => {
    const arrow = edge.bothWays ? "<->" : "->";
    return `- ${edge.from} ${arrow} ${edge.to}${edge.label ? `: "${oneLine(edge.label, 60)}"` : ""}`;
  });
  if (graph.edges.length > MAX_EDGES_LISTED) {
    edges.push(`(and ${graph.edges.length - MAX_EDGES_LISTED} more edges)`);
  }
  const loose =
    graph.unconnectedArrows > 0
      ? [`${graph.unconnectedArrows} arrow(s) do not join two nodes and are not listed.`]
      : [];
  return [
    description,
    ["Nodes (the ids to use with the other tools):", ...nodes].join("\n"),
    ...(edges.length > 0 ? [["Edges:", ...edges].join("\n")] : []),
    ...loose,
  ].join("\n\n");
}

/** The board as the text of an SVG picture. Fails when there is nothing to draw. */
export function svgFrom(
  elements: readonly SceneElement[],
  options: { theme: Theme; background: boolean; scale: number },
  name: string,
): string {
  const picture = elementsToSvg(elements, options, createNodeSvgDeps());
  if (picture === null) {
    throw new ToolError(
      `There is nothing to draw: ${name} is empty. Add nodes first (create_board or add_nodes).`,
    );
  }
  return picture;
}

const fenced = (language: string, code: string) => `\`\`\`${language}\n${code.trimEnd()}\n\`\`\``;
const bullets = (problems: readonly Problem[]) =>
  problems.map((problem) => `- ${problem.message}`).join("\n");

/** The code a board stands for (SQL and Prisma for tables, files for components), with the warnings after it. */
export function codeFrom(
  elements: readonly SceneElement[],
  options: { mode: "er" | "components"; format?: "sql" | "prisma" | "both" },
  name: string,
): string {
  const { mode, format } = options;
  const result = generateCode(elements, mode);
  const noun = mode === "er" ? "table" : "component";
  const errors = result.problems.filter((problem) => problem.level === "error");
  const warnings = result.problems.filter((problem) => problem.level === "warning");

  if (!result.ok) {
    throw new ToolError(
      [
        `Could not convert ${name} to code:`,
        bullets(errors),
        `Only box nodes are read as ${noun}s, and every arrow must join two boxes. Change the board (update_node, add_edges, remove_node) and try again.`,
      ].join("\n"),
    );
  }
  if (result.empty) {
    throw new ToolError(
      `There is nothing to convert yet: ${name} has no ${noun}s. Only box nodes with words in them are read as ${noun}s (not diamonds, ellipses or notes).${
        mode === "er"
          ? " The first line is the table's name, then one column per line."
          : " The first line is the component's name."
      }`,
    );
  }

  const sections: string[] = [];
  if (result.mode === "er") {
    const tables = readEr(elements).schema?.tables.length ?? 0;
    sections.push(`ER diagram: ${plural(tables, "table")}.`);
    const wanted = format ?? "both";
    if (wanted !== "prisma") sections.push(["SQL:", fenced("sql", result.sql)].join("\n"));
    if (wanted !== "sql") sections.push(["Prisma:", fenced("prisma", result.prisma)].join("\n"));
  } else {
    const components = readComponentTree(elements).tree?.components.length ?? 0;
    sections.push(
      `Component tree: ${plural(components, "component")}, ${plural(result.files.length, "file")}.`,
    );
    sections.push(["Folders:", result.folders].join("\n"));
    for (const file of result.files.slice(0, MAX_FILES_SHOWN)) {
      const language = file.path.endsWith(".tsx") ? "tsx" : "ts";
      sections.push([`${file.path}:`, fenced(language, file.content)].join("\n"));
    }
    if (result.files.length > MAX_FILES_SHOWN) {
      sections.push(`(and ${result.files.length - MAX_FILES_SHOWN} more files not shown)`);
    }
  }
  if (warnings.length > 0) sections.push(["Warnings:", bullets(warnings)].join("\n"));
  return sections.join("\n\n");
}

const listed = (lines: readonly string[], max: number) => [
  ...lines.slice(0, max).map((line) => `- ${line}`),
  ...(lines.length > max ? [`(and ${lines.length - max} more)`] : []),
];

/** What is different between two boards: nodes and arrows first, then the drawn elements. */
export function compareElements(
  before: readonly SceneElement[],
  after: readonly SceneElement[],
  nameBefore: string,
  nameAfter: string,
): string {
  const diff = diffScenes(before, after);
  const heading = `Comparing ${nameBefore} (before) with ${nameAfter} (after).`;
  if (diffIsEmpty(diff)) return `${heading} The boards are identical (${diff.unchanged} elements).`;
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
    ...(graphLines.length > 0 ? ["Nodes and edges:", ...listed(graphLines, MAX_GRAPH_LINES)] : []),
    "Drawn elements:",
    ...listed(elementLines, MAX_ELEMENT_LINES),
  ].join("\n");
}
