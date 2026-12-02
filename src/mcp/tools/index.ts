import { addEdges } from "./addEdges";
import { addNodes } from "./addNodes";
import { boardToCode } from "./boardToCode";
import { compareBoards } from "./compareBoards";
import { createBoard } from "./createBoard";
import type { ToolDefinition } from "./define";
import { describeBoard } from "./describeBoard";
import { exportSvg } from "./exportSvg";
import { removeNode } from "./removeNode";
import { updateNode } from "./updateNode";

/** Every tool the server offers, in the order an agent would use them. */
export const TOOLS: readonly ToolDefinition[] = [
  createBoard,
  describeBoard,
  addNodes,
  addEdges,
  updateNode,
  removeNode,
  exportSvg,
  boardToCode,
  compareBoards,
];
