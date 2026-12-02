import { z } from "zod";
import {
  MAX_EDGES_PER_CALL,
  MAX_EDGE_LABEL_LENGTH,
  MAX_ID_LENGTH,
  MAX_LABEL_LENGTH,
  MAX_NODES_PER_CALL,
  NODE_ID_PATTERN,
  NODE_KINDS,
} from "../graph/types";

// The pieces of input that several tools share. Every field has a description, because an agent reads it.

export const boardPath = z
  .string()
  .min(1)
  .max(300)
  .describe(
    "The board file, inside the folder the server was started with (for example design.makeit). It must end in .makeit.",
  );

export const nodeId = z
  .string()
  .min(1)
  .max(MAX_ID_LENGTH)
  .regex(
    NODE_ID_PATTERN,
    "An id may use letters, numbers, spaces, '_', '-' and '.', and must start and end with a letter, number or '_' (no ':' or '>').",
  )
  .describe(
    "The node's name, used to connect, change and remove it. Short and unique, such as api or user-db.",
  );

export const nodeLabel = z
  .string()
  .trim()
  .min(1, "The label can not be empty.")
  .max(MAX_LABEL_LENGTH)
  .describe(
    "What is written in the node. Use \\n for several lines (for example a table: its name, then one column per line).",
  );

export const nodeSpec = z.strictObject({
  id: nodeId,
  label: nodeLabel,
  kind: z
    .enum(NODE_KINDS)
    .default("box")
    .describe(
      "box (a service or component, the default), diamond (a decision or a database), ellipse (a start, a user or an outside system) or note (a sticky note with free text).",
    ),
});

export const edgeSpec = z.strictObject({
  from: nodeId.describe("The id of the node the arrow starts at."),
  to: nodeId.describe("The id of the node the arrow points to."),
  label: z
    .string()
    .trim()
    .max(MAX_EDGE_LABEL_LENGTH)
    .optional()
    .describe("A few words written along the arrow, such as HTTPS or 1:N."),
});

export const nodeList = z.array(nodeSpec).max(MAX_NODES_PER_CALL);
export const edgeList = z.array(edgeSpec).max(MAX_EDGES_PER_CALL);
