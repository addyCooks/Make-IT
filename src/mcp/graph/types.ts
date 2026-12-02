/** What an agent can ask for. A "note" is a sticky note; the others are shapes with the words written in them. */
export const NODE_KINDS = ["box", "diamond", "ellipse", "note"] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

/** A box (or note) of a diagram, as an agent describes it. */
export interface NodeSpec {
  /** Its name for the agent: the same id is used to connect it, change it and remove it. */
  id: string;
  /** What is written in it. */
  label: string;
  kind: NodeKind;
}

/** An arrow between two boxes, by their ids. */
export interface EdgeSpec {
  from: string;
  to: string;
  /** Words written along the arrow. */
  label?: string;
}

// Limits, so one call can not make a board nobody can read, or a file that is too big.
export const MAX_NODES_PER_CALL = 100;
export const MAX_EDGES_PER_CALL = 300;
export const MAX_NODES_ON_BOARD = 300;
export const MAX_LABEL_LENGTH = 200;
export const MAX_EDGE_LABEL_LENGTH = 60;
export const MAX_ID_LENGTH = 64;

/** Ids are words an agent can type easily. No ":" or ">" because the pieces of a node are named with them. */
export const NODE_ID_PATTERN = /^[\p{L}\p{N}_](?:[\p{L}\p{N}_ .-]*[\p{L}\p{N}_])?$/u;
