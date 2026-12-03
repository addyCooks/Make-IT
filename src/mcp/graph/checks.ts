import { ToolError } from "../errors";
import { edgeKey } from "./layout";
import { MAX_NODES_ON_BOARD, type EdgeSpec, type NodeSpec } from "./types";

/** The most box names that are written into one message. */
const MAX_NAMES_SHOWN = 20;

/** How many single-letter changes turn one word into another. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        previous[j] + 1,
        row[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = row;
  }
  return previous[b.length];
}

/** The known name that is most likely what was meant by `wrong`, or null when none is close. */
export function closestName(wrong: string, names: readonly string[]): string | null {
  const same = names.find((name) => name.toLowerCase() === wrong.toLowerCase());
  if (same) return same;
  let best: { name: string; distance: number } | null = null;
  for (const name of names) {
    const distance = editDistance(wrong.toLowerCase(), name.toLowerCase());
    const allowed = Math.max(1, Math.floor(Math.max(wrong.length, name.length) / 3));
    if (
      distance <= allowed &&
      distance < Math.min(wrong.length, name.length) &&
      (!best || distance < best.distance)
    ) {
      best = { name, distance };
    }
  }
  return best?.name ?? null;
}

/** The names of boxes as one short piece of text: the first twenty, then how many more. */
function nameList(names: readonly string[]): string {
  const shown = names.slice(0, MAX_NAMES_SHOWN).join(", ");
  return names.length > MAX_NAMES_SHOWN
    ? `${shown} and ${names.length - MAX_NAMES_SHOWN} more`
    : shown || "none";
}

/** The error for a box id that is not on the board: says so, suggests the closest id, and lists the ones there are. */
export function unknownNodeError(id: string, names: readonly string[]): ToolError {
  const guess = closestName(id, names);
  return new ToolError(
    `No node with the id '${id}' on the board.${guess ? ` Did you mean '${guess}'?` : ""} Known nodes: ${nameList(names)}.`,
  );
}

export interface GraphCheck {
  nodes: readonly NodeSpec[];
  edges: readonly EdgeSpec[];
  /** The boxes that are already on the board: id to what is written in it. */
  known: ReadonlyMap<string, string>;
  /** The arrows already on the board, as edgeKey(from, to). */
  knownEdges: ReadonlySet<string>;
}

/**
 * Checks new boxes and arrows against each other and against the board they are going onto, and says what is wrong in
 * words an agent can act on (which box, which arrow, and what to do). Arrows may join new boxes, or a new box and one
 * that is already on the board. Throws a ToolError for the first problem; returns when all is well.
 */
export function checkNewGraph({ nodes, edges, known, knownEdges }: GraphCheck): void {
  const firstUse = new Map<string, number>();
  nodes.forEach((node, index) => {
    const earlier = firstUse.get(node.id);
    if (earlier !== undefined) {
      throw new ToolError(
        `The node id '${node.id}' is used twice in this call (nodes ${earlier + 1} and ${index + 1}). Every node needs its own id.`,
      );
    }
    firstUse.set(node.id, index);
    const label = known.get(node.id);
    if (label !== undefined) {
      throw new ToolError(
        `'${node.id}' is already on the board (it says "${label}"). Use update_node to change it, or choose another id.`,
      );
    }
  });

  const names = [...firstUse.keys(), ...known.keys()];
  const exists = new Set(names);
  const list = nameList(names);
  const seen = new Map<string, number>();
  edges.forEach((edge, index) => {
    const number = index + 1;
    for (const [end, word] of [
      [edge.from, "starts at"],
      [edge.to, "points to"],
    ] as const) {
      if (exists.has(end)) continue;
      const guess = closestName(end, names);
      throw new ToolError(
        `Edge ${number} ${word} '${end}', which doesn't exist.${guess ? ` Did you mean '${guess}'?` : ""} Known nodes: ${list}.`,
      );
    }
    if (edge.from === edge.to) {
      throw new ToolError(
        `Edge ${number} connects '${edge.from}' to itself. Arrows from a box to itself are not supported; connect it to another box instead.`,
      );
    }
    const key = edgeKey(edge.from, edge.to);
    const earlier = seen.get(key);
    if (earlier !== undefined) {
      throw new ToolError(
        `Edge ${number} (${edge.from} -> ${edge.to}) is listed twice (same as edge ${earlier + 1}). Remove one of them.`,
      );
    }
    if (knownEdges.has(key)) {
      throw new ToolError(
        `Edge ${number} (${edge.from} -> ${edge.to}) already exists on the board.`,
      );
    }
    seen.set(key, index);
  });

  const total = known.size + nodes.length;
  if (total > MAX_NODES_ON_BOARD) {
    throw new ToolError(
      `The board would have ${total} nodes; the limit is ${MAX_NODES_ON_BOARD}. Remove some nodes, or start another board.`,
    );
  }
}
