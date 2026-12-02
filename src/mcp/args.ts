/** What the command line asks for. */
export type Parsed =
  { kind: "run"; folder: string } | { kind: "help" } | { kind: "error"; message: string };

export const USAGE = [
  "Make IT MCP server (Model Context Protocol, over standard input and output).",
  "",
  "Usage: mcp <folder>",
  "",
  "Lets an AI agent create and edit Make IT diagrams. It reads and writes .makeit files, and only inside <folder>.",
  "It makes no network connections and needs no account.",
  "",
  "Start it from an MCP client (Claude Desktop, Claude Code and others). docs/mcp.md has the exact settings.",
].join("\n");

/** Reads the command line (without the program's own name). The only thing it takes is the folder to work in. */
export function parseArguments(argv: readonly string[]): Parsed {
  if (argv.includes("--help") || argv.includes("-h")) return { kind: "help" };
  const unknown = argv.find((argument) => argument.startsWith("-"));
  if (unknown !== undefined) {
    return {
      kind: "error",
      message: `Unknown option ${unknown}. The only thing to give is the folder.`,
    };
  }
  if (argv.length === 0) {
    return {
      kind: "error",
      message: "Give the folder the boards live in, for example: mcp C:\Users\me\boards",
    };
  }
  if (argv.length > 1) {
    return {
      kind: "error",
      message: "Give only one folder. If its name has spaces, put it in quotes.",
    };
  }
  if (argv[0].trim() === "") return { kind: "error", message: "The folder name is empty." };
  return { kind: "run", folder: argv[0] };
}
