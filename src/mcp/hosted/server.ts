import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTools, type RegisterOptions } from "../register";
import { SERVER_NAME, SERVER_VERSION } from "../server";
import type { HostedBoards } from "./store";
import { HOSTED_TOOLS } from "./tools";

/** The longest answer handed back, in characters. The apps that use the connector cut off much longer ones. */
const MAX_ANSWER_CHARS = 100_000;

/** What an agent is told about the whole server when it connects. */
const INSTRUCTIONS = [
  "Make IT draws diagrams as boards saved in the signed-in person's account.",
  "Start with list_boards to find a board (by its name or id), or with create_board to make a new one from nodes (id, label, kind) and edges (from, to, label). The layout is automatic, so never give coordinates.",
  "Use describe_board to see a board and to find its node ids. Change a board with add_nodes, add_edges, update_node and remove_node: they need the owner or editor role, never move the other nodes, and the changes appear at once for anyone who has the board open.",
  "export_svg returns a picture as text. board_to_code turns an entity diagram (boxes with a table name, then one column per line) or a component tree into SQL and Prisma or into React files. compare_boards compares two boards.",
  "Every answer about a board includes its address, so the person can open it. Nothing here deletes a board or shares it with anybody.",
].join("\n");

/** The hosted server for one signed-in person: the hosted tools, working on that person's saved boards. */
export function createHostedServer(
  boards: HostedBoards,
  options: { onCall?: RegisterOptions["onCall"] } = {},
): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: INSTRUCTIONS },
  );
  registerTools(server, HOSTED_TOOLS, boards, {
    maxChars: MAX_ANSWER_CHARS,
    onCall: options.onCall,
  });
  return server;
}
