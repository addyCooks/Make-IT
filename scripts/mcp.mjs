// Starts the Make IT MCP server, from any folder:  node scripts/mcp.mjs <folder with the boards>
//
// An MCP client (Claude Desktop, Claude Code, ...) starts the server as a program and talks to it through its standard
// input and output. It does not start it from this project's folder, so the server's TypeScript (which uses the "@/"
// shortcut for src/) could not be found. This small script knows where the project is, and starts the server with the
// right settings. It has no packages of its own and does not touch standard output: that is for the protocol only.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tsx = join(root, "node_modules", "tsx", "dist", "cli.mjs");

if (!existsSync(tsx)) {
  process.stderr.write(
    `The Make IT MCP server needs its packages. Run "npm install" in ${root} first.\n`,
  );
  process.exit(1);
}

const child = spawn(
  process.execPath,
  [
    tsx,
    "--tsconfig",
    join(root, "tsconfig.json"),
    join(root, "src", "mcp", "cli.ts"),
    ...process.argv.slice(2),
  ],
  { stdio: "inherit", windowsHide: true },
);

child.on("error", (error) => {
  process.stderr.write(`Could not start the Make IT MCP server: ${error.message}\n`);
  process.exit(1);
});
child.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
