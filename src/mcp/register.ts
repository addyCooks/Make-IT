import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ToolError, errorResult } from "./errors";
import type { ToolOf } from "./tools/define";

/** What is told about a call once it is over. It never holds what was asked or what was answered. */
export interface CallEvent {
  tool: string;
  /** ok: it worked. refused: it was told to change something (a ToolError). failed: something unexpected went wrong. */
  outcome: "ok" | "refused" | "failed";
  /** How long it took, in milliseconds. */
  ms: number;
}

export interface RegisterOptions {
  /** Runs one job. A server uses it to run its tools one at a time. Default: at once. */
  schedule?: <T>(job: () => Promise<T>) => Promise<T>;
  /** The longest answer handed back, in characters. A longer one is cut, with a note. Default: no limit. */
  maxChars?: number;
  /** Told about every call that reaches a tool (a fault in here never breaks the call). */
  onCall?: (event: CallEvent) => void;
}

const atOnce = <T>(job: () => Promise<T>): Promise<T> => job();

/**
 * Puts tools on an MCP server. Each one is offered with its title, description and input, and with the hints a client
 * uses to decide whether to ask first (a tool that only reads says so; one that changes things says so). A refusal comes
 * back as an error the agent can read and act on; a surprise comes back as a plain "something unexpected" without
 * details. `context` is what the tools work on: a folder of files, or a person's saved boards.
 */
export function registerTools<Context>(
  server: McpServer,
  tools: readonly ToolOf<Context>[],
  context: Context,
  options: RegisterOptions = {},
): void {
  const schedule = options.schedule ?? atOnce;
  const { maxChars, onCall } = options;
  const cut = (text: string) =>
    maxChars !== undefined && text.length > maxChars
      ? `${text.slice(0, maxChars)}\n\n(cut: the answer was longer than ${maxChars} characters)`
      : text;

  for (const tool of tools) {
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
        schedule(async () => {
          const started = Date.now();
          const report = (outcome: CallEvent["outcome"]) => {
            try {
              onCall?.({ tool: tool.name, outcome, ms: Date.now() - started });
            } catch {
              // a fault of whoever listens must not break the call
            }
          };
          try {
            const text = cut(await tool.execute(context, input));
            report("ok");
            return { content: [{ type: "text" as const, text }] };
          } catch (error) {
            report(error instanceof ToolError ? "refused" : "failed");
            return errorResult(error);
          }
        }),
    );
  }
}
