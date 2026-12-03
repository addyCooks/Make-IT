import { z } from "zod";
import { ToolError } from "../errors";
import type { FileAccess } from "../files";

/** The most problems that are written out for one bad call. The first few are enough to fix it. */
const MAX_PROBLEMS = 5;

/**
 * One tool, written without any knowledge of how it is served. `execute` takes what the tool works on (a folder of
 * files for the local server, a person's saved boards for the hosted one) and the raw arguments an agent sent, checks
 * the arguments, and runs the tool; it returns the text the agent reads, or throws a ToolError that says what to change.
 */
export interface ToolOf<Context> {
  name: string;
  title: string;
  /** What an agent reads to decide when and how to use the tool. */
  description: string;
  /** True for a tool that never changes anything. */
  readOnly: boolean;
  /** The checked shape of the arguments (an unknown field is an error, because it is nearly always a typo). */
  schema: z.ZodType;
  execute(context: Context, input: unknown): Promise<string>;
}

/** A tool of the local server: it works on the files of one folder. */
export type ToolDefinition = ToolOf<FileAccess>;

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

interface ToolSpec<Context, Shape extends z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
  inputSchema: Shape;
  run: (input: z.output<z.ZodObject<Shape>>, context: Context) => Promise<string>;
}

/** Makes a tool that works on any kind of context. */
export function defineToolFor<Context, Shape extends z.ZodRawShape>(
  spec: ToolSpec<Context, Shape>,
): ToolOf<Context> {
  const schema = z.strictObject(spec.inputSchema);
  return {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    readOnly: spec.readOnly,
    schema,
    async execute(context, input) {
      const parsed = schema.safeParse(input);
      if (!parsed.success) throw new ToolError(describeProblems(spec.name, parsed.error.issues));
      return spec.run(parsed.data as z.output<z.ZodObject<Shape>>, context);
    },
  };
}

/** Makes a tool of the local server (it works on the files of one folder). */
export function defineTool<Shape extends z.ZodRawShape>(
  spec: ToolSpec<FileAccess, Shape>,
): ToolDefinition {
  return defineToolFor<FileAccess, Shape>(spec);
}
