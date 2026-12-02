import type { BoardGraph, GraphNode } from "./read";

/** The words of a node or an arrow on one line, shortened. */
export function oneLine(words: string, max = 80): string {
  const flat = words.split("\n").join(" / ");
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

const quoted = (words: string) => `"${oneLine(words)}"`;
const describeNode = (node: GraphNode) =>
  node.label ? `${node.kind} ${quoted(node.label)}` : node.kind;

/**
 * What changed between two boards in the terms an agent uses: nodes added, removed, reworded or turned into another
 * kind, and arrows added, removed or reworded. Boxes and arrows are matched by id (arrows by the boxes they join).
 * The same two boards always give the same lines.
 */
export function diffGraphs(before: BoardGraph, after: BoardGraph): string[] {
  const lines: string[] = [];
  const was = new Map(before.nodes.map((node) => [node.id, node]));
  const now = new Map(after.nodes.map((node) => [node.id, node]));
  for (const node of after.nodes) {
    if (!was.has(node.id)) lines.push(`node '${node.id}' added (${describeNode(node)})`);
  }
  for (const node of before.nodes) {
    if (!now.has(node.id)) lines.push(`node '${node.id}' removed (${describeNode(node)})`);
  }
  for (const node of after.nodes) {
    const old = was.get(node.id);
    if (!old) continue;
    if (old.label !== node.label) {
      lines.push(`node '${node.id}' words changed: ${quoted(old.label)} -> ${quoted(node.label)}`);
    }
    if (old.kind !== node.kind) {
      lines.push(`node '${node.id}' kind changed: ${old.kind} -> ${node.kind}`);
    }
  }

  const key = (edge: { from: string; to: string }) => `${edge.from}\u0000${edge.to}`;
  const edgeWas = new Map(before.edges.map((edge) => [key(edge), edge]));
  const edgeNow = new Map(after.edges.map((edge) => [key(edge), edge]));
  const name = (edge: { from: string; to: string; label: string }) =>
    `edge ${edge.from} -> ${edge.to}`;
  const withWords = (edge: { label: string }) => (edge.label ? ` (${quoted(edge.label)})` : "");
  for (const edge of after.edges) {
    if (!edgeWas.has(key(edge))) lines.push(`${name(edge)} added${withWords(edge)}`);
  }
  for (const edge of before.edges) {
    if (!edgeNow.has(key(edge))) lines.push(`${name(edge)} removed${withWords(edge)}`);
  }
  for (const edge of after.edges) {
    const old = edgeWas.get(key(edge));
    if (old && old.label !== edge.label) {
      lines.push(`${name(edge)} words changed: ${quoted(old.label)} -> ${quoted(edge.label)}`);
    }
  }
  return lines;
}
