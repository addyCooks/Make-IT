import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { errorResult } from "./errors";
import type { FileAccess } from "./files";
import { TOOLS } from "./tools";

export const SERVER_NAME = "make-it";
export const SERVER_VERSION = "0.1.0";

/** What an agent is told about the whole server when it connects. */
const INSTRUCTIONS = [
  "Make IT draws diagrams as boards: .makeit files inside one folder. Paths are relative to that folder and must end in .makeit.",
  "Start with create_board: give nodes (id, label, kind) and edges (from, to, label). The layout is automatic, so never give coordinates.",
  "Use describe_board to see a board and to find its node ids. Change a board with add_nodes, add_edges, update_node and remove_node: they edit the file in place and never move the other nodes.",
  "export_svg draws a picture. board_to_code turns an entity diagram (boxes with a table name, then one column per line) or a component tree into SQL and Prisma or into React folders. compare_boards compares two boards.",
  "create_board and export_svg never replace an existing file unless overwrite is true.",
].join("\n");

/** The server, with every tool registered. It works on the files of one folder and nothing else. */
export function createServer(access: FileAccess): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: INSTRUCTIONS },
  );
  // A tool that edits a board reads the file, changes it and writes it back. An agent may send several calls at once, so
  // the tools run one after the other: two calls on the same board can never overwrite each other's changes.
  let previous: Promise<unknown> = Promise.resolve();
  const oneAtATime = <T>(job: () => Promise<T>): Promise<T> => {
    const result = previous.then(job);
    previous = result.catch(() => undefined);
    return result;
  };

  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.schema,
        annotations: {
          readOnlyHint: tool.readOnly,
          destructiveHint: !tool.readOnly,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      (input: unknown) =>
        oneAtATime(async () => {
          try {
            return {
              content: [{ type: "text" as const, text: await tool.execute(access, input) }],
            };
          } catch (error) {
            return errorResult(error);
          }
        }),
    );
  }
  return server;
}
