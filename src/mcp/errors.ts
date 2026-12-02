/**
 * A problem the caller can fix, such as a wrong path or a node that does not exist. The message says what is wrong and
 * what to do about it, because an AI agent reads it and tries again. Anything else that goes wrong is a bug.
 */
export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}

/** What a tool returns when it fails: the message as text, marked as an error so the agent knows to change course. */
export function errorResult(error: unknown): {
  isError: true;
  content: { type: "text"; text: string }[];
} {
  const text =
    error instanceof ToolError
      ? error.message
      : `Something unexpected went wrong inside Make IT: ${error instanceof Error ? error.message : String(error)}`;
  return { isError: true, content: [{ type: "text", text }] };
}
