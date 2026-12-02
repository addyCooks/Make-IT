import { z } from "zod";
import { ToolError } from "../errors";
import type { FileAccess } from "../files";

/** The most problems that are written out for one bad call. The first few are enough to fix it. */
const MAX_PROBLEMS = 5;

/**
 * One tool, written without any knowledge of how it is served. `execute` takes the raw arguments an agent sent, checks
 * them, and runs the tool; it returns the text the agent reads, or throws a ToolError that says what to change.
 */
export interface ToolDefinition {
  name: string;
  title: string;
  /** What an agent reads to decide when and how to use the tool. */
  description: string;
  /** True for a tool that never writes a file. */
  readOnly: boolean;
  /** The checked shape of the arguments (an unknown field is an error, because it is nearly always a typo). */
  schema: z.ZodType;
  execute(access: FileAccess, input: unknown): Promise<string>;
}

/** Where in the input a problem is: `nodes[2].id`. */
function where(path: readonly PropertyKey[]): string {
  return path.reduce<string>(
    (text, part) =>
      typeof part === "number" ? `${text}[${part}]` : `${text}${text ? "." : ""}${String(part)}`,
    "",
  );
}

function describeProblems(tool: string, issues: readonly z.core.$ZodIssue[]): string {
  const lines = issues
    .slice(0, MAX_PROBLEMS)
    .map((issue) => `- ${where(issue.path)}${issue.path.length > 0 ? ": " : ""}${issue.message}`);
  if (issues.length > MAX_PROBLEMS)
    lines.push(`(and ${issues.length - MAX_PROBLEMS} more problems)`);
  return [`Invalid input for ${tool}:`, ...lines].join("\n");
}

export function defineTool<Shape extends z.ZodRawShape>(spec: {
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
  inputSchema: Shape;
  run: (input: z.output<z.ZodObject<Shape>>, access: FileAccess) => Promise<string>;
}): ToolDefinition {
  const schema = z.strictObject(spec.inputSchema);
  return {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    readOnly: spec.readOnly,
    schema,
    async execute(access, input) {
      const parsed = schema.safeParse(input);
      if (!parsed.success) throw new ToolError(describeProblems(spec.name, parsed.error.issues));
      return spec.run(parsed.data as z.output<z.ZodObject<Shape>>, access);
    },
  };
}
