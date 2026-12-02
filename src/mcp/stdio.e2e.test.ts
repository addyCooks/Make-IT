import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { describeDiagram } from "@/lib/ai/diagramText";
import { parseScene } from "@/lib/export/file";
import { readGraph } from "./graph/read";

// A real end-to-end run: the server is started the way an MCP client starts it (a program that talks over standard
// input and output), and everything below goes through the protocol. Starting node and loading the code takes a few
// seconds, so this file gets more time than the rest.
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const root = process.cwd();
// the program an MCP client is told to start: a small script that works from any folder (a desktop app starts it from
// somewhere else, not from this project)
const launcher = join(root, "scripts", "mcp.mjs");

let base: string;
let boards: string;
let client: Client;
let transport: StdioClientTransport;
let stderrText = "";
const protocolErrors: Error[] = [];

beforeAll(async () => {
  expect(existsSync(launcher), "the launcher script exists").toBe(true);
  base = await mkdtemp(join(tmpdir(), "makeit-e2e-"));
  boards = join(base, "boards");
  await (await import("node:fs/promises")).mkdir(boards);
  transport = new StdioClientTransport({
    command: process.execPath,
    args: [launcher, boards],
    cwd: base,
    stderr: "pipe",
  });
  transport.stderr?.on("data", (chunk: Buffer) => (stderrText += chunk.toString()));
  client = new Client({ name: "e2e-client", version: "1.0.0" });
  client.onerror = (error) => protocolErrors.push(error);
  await client.connect(transport);
});
afterAll(async () => {
  await client?.close();
  await rm(base, { recursive: true, force: true });
});

async function call(name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { type: string; text: string }[])
    .map((part) => part.text)
    .join("\n");
  return { failed: result.isError === true, text };
}
const read = async (name: string) => {
  const parsed = parseScene(await readFile(join(boards, name), "utf8"));
  if (!parsed.ok) throw new Error(`${name} is not a board: ${parsed.error}`);
  return parsed.elements;
};

describe("the Make IT MCP server over stdio", () => {
  it("starts, introduces itself and offers its tools", async () => {
    expect(client.getServerVersion()?.name).toBe("make-it");
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(9);
    expect(tools.map((tool) => tool.name)).toContain("create_board");
    await vi.waitFor(() => expect(stderrText).toMatch(/ready\. Working folder: /));
  });

  it("builds a board the way an agent would, and every step leaves a valid file", async () => {
    // 1. create
    let step = await call("create_board", {
      path: "shop.makeit",
      nodes: [
        { id: "web", label: "Web app" },
        { id: "api", label: "API", kind: "ellipse" },
        { id: "db", label: "Database", kind: "diamond" },
      ],
      edges: [
        { from: "web", to: "api", label: "HTTPS" },
        { from: "api", to: "db", label: "SQL" },
      ],
    });
    expect(step.failed, step.text).toBe(false);
    expect(readGraph(await read("shop.makeit")).nodes.map((n) => n.id)).toEqual([
      "web",
      "api",
      "db",
    ]);

    // 2. look at it
    step = await call("describe_board", { path: "shop.makeit" });
    expect(step.failed, step.text).toBe(false);
    expect(step.text).toContain("3 components, 2 connections");
    expect(step.text).toContain("- api (ellipse): API");

    // 3. add to it
    step = await call("add_nodes", {
      path: "shop.makeit",
      nodes: [{ id: "cache", label: "Redis cache", kind: "ellipse" }],
      edges: [{ from: "api", to: "cache", label: "reads" }],
    });
    expect(step.failed, step.text).toBe(false);
    step = await call("add_edges", {
      path: "shop.makeit",
      edges: [{ from: "web", to: "db", label: "reports" }],
    });
    expect(step.failed, step.text).toBe(false);

    // 4. change it
    step = await call("update_node", { path: "shop.makeit", id: "api", label: "Orders API" });
    expect(step.failed, step.text).toBe(false);
    step = await call("remove_node", { path: "shop.makeit", id: "cache" });
    expect(step.failed, step.text).toBe(false);

    // 5. the file is a valid board with exactly what was asked for
    const elements = await read("shop.makeit");
    expect(new Set(elements.map((element) => element.id)).size).toBe(elements.length);
    const graph = readGraph(elements);
    expect(graph.nodes.map((n) => [n.id, n.label])).toEqual([
      ["web", "Web app"],
      ["api", "Orders API"],
      ["db", "Database"],
    ]);
    expect(graph.edges.map((e) => [e.from, e.to, e.label])).toEqual([
      ["web", "api", "HTTPS"],
      ["api", "db", "SQL"],
      ["web", "db", "reports"],
    ]);
    expect(describeDiagram(elements)).toContain("3 components, 3 connections");
    // every arrow is still stuck to its two boxes
    for (const arrow of elements.filter((element) => element.type === "arrow")) {
      expect(arrow.type === "arrow" && arrow.startBinding && arrow.endBinding).toBeTruthy();
    }
  });

  it("draws a picture, turns diagrams into code and compares boards", async () => {
    let step = await call("export_svg", { path: "shop.makeit" });
    expect(step.failed, step.text).toBe(false);
    const picture = await readFile(join(boards, "shop.svg"), "utf8");
    expect(picture.startsWith("<?xml")).toBe(true);
    expect(picture).toContain("Orders API");

    await call("create_board", {
      path: "er.makeit",
      nodes: [
        { id: "users", label: "users\nid: uuid pk\nemail: text unique" },
        { id: "orders", label: "orders\nid: uuid pk" },
      ],
      edges: [{ from: "orders", to: "users" }],
    });
    step = await call("board_to_code", { path: "er.makeit", mode: "er", format: "sql" });
    expect(step.failed, step.text).toBe(false);
    expect(step.text).toContain("CREATE TABLE users");
    expect(step.text).toContain("user_id uuid NOT NULL REFERENCES users (id)");

    step = await call("compare_boards", { pathA: "shop.makeit", pathB: "er.makeit" });
    expect(step.failed, step.text).toBe(false);
    expect(step.text).toMatch(/node 'users' added/);
    expect(step.text).toMatch(/node 'web' removed/);
  });

  it("keeps to its folder and to what it was told", async () => {
    let step = await call("create_board", {
      path: "../escape.makeit",
      nodes: [{ id: "a", label: "A" }],
    });
    expect(step.failed).toBe(true);
    expect(step.text).toMatch(/outside the folder/);
    expect(await readdir(base)).toEqual(["boards"]);

    step = await call("create_board", { path: "shop.makeit", nodes: [{ id: "a", label: "A" }] });
    expect(step.failed).toBe(true);
    expect(step.text).toMatch(/already exists/);
    expect((await read("shop.makeit")).length).toBeGreaterThan(3); // the board is untouched

    step = await call("export_svg", { path: "shop.makeit" });
    expect(step.failed).toBe(true);
    expect(step.text).toMatch(/already exists/);

    step = await call("remove_node", { path: "shop.makeit", id: "apii" });
    expect(step.failed).toBe(true);
    expect(step.text).toMatch(/Did you mean 'api'\?/);
  });

  it("sends nothing but the protocol on standard output", () => {
    // a stray line on standard output would have reached the client as a message it could not read
    expect(protocolErrors.map((error) => error.message)).toEqual([]);
    expect(stderrText).not.toMatch(/\{"jsonrpc"/);
  });
});

describe("starting the server from a terminal", () => {
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [launcher, ...args], {
      encoding: "utf8",
      timeout: 60_000,
      cwd: base,
    });

  it("explains itself for --help, and exits normally", () => {
    const result = run("--help");
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/Model Context Protocol/);
  });

  it("asks for a folder, on standard error, and exits with an error", () => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/folder/);
    expect(result.stdout).toBe("");
  });

  it("says when the folder is not there, and does not make it", () => {
    const missing = join(base, "no-such-folder");
    const result = run(missing);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/does not exist/);
    expect(result.stdout).toBe("");
    expect(existsSync(missing)).toBe(false);
  });
});
