import { resolve } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { USAGE, parseArguments } from "./args";
import { createFileAccess } from "./files";
import { createServer } from "./server";

// Standard output carries the protocol and nothing else: everything meant for a person goes to standard error.

async function main(): Promise<void> {
  const parsed = parseArguments(process.argv.slice(2));
  if (parsed.kind === "help") {
    process.stdout.write(`${USAGE}\n`);
    return;
  }
  if (parsed.kind === "error") {
    process.stderr.write(`${parsed.message}\n\n${USAGE}\n`);
    process.exitCode = 1;
    return;
  }

  let access;
  try {
    access = await createFileAccess(resolve(parsed.folder));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
    return;
  }

  const server = createServer(access);
  await server.connect(new StdioServerTransport());
  // the client closing its end of the pipe is how the server is asked to stop
  process.stdin.on("close", () => process.exit(0));
  process.stderr.write(`Make IT MCP server ready. Working folder: ${access.root}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(
    `Make IT MCP server failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
