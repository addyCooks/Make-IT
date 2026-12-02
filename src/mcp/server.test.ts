import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseScene } from "@/lib/export/file";
import { createFileAccess } from "./files";
import { createServer } from "./server";

let folder: string;
let client: Client;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-server-"));
  const server = createServer(await createFileAccess(folder));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(clientSide);
});
afterEach(async () => {
  await client.close();
  await rm(folder, { recursive: true, force: true });
});

const text = (result: unknown) =>
  ((result as { content: { type: string; text: string }[] }).content[0] ?? { text: "" }).text;
/** What an agent sees for a call that fails, whether the server answers with an error result or an error message. */
async function attempt(name: string, args: Record<string, unknown>) {
  try {
    const result = await client.callTool({ name, arguments: args });
    return { failed: result.isError === true, text: text(result) };
  } catch (error) {
    return { failed: true, text: (error as Error).message };
  }
}

describe("the Make IT server", () => {
  it("says who it is and how to use it", () => {
    expect(client.getServerVersion()?.name).toBe("make-it");
    expect(client.getInstructions()).toMatch(/describe_board/);
    expect(client.getInstructions()).toMatch(/\.makeit/);
  });

  it("offers the nine tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(
      [
        "add_edges",
        "add_nodes",
        "board_to_code",
        "compare_boards",
        "create_board",
        "describe_board",
        "export_svg",
        "remove_node",
        "update_node",
      ].sort(),
    );
  });

  it("describes each tool and its input to the agent", async () => {
    const { tools } = await client.listTools();
    for (const tool of tools) {
      expect(tool.description?.length ?? 0, tool.name).toBeGreaterThan(40);
      expect(tool.inputSchema.type, tool.name).toBe("object");
      // every tool is given a board by its path (compare_boards is given two)
      const first = tool.name === "compare_boards" ? "pathA" : "path";
      expect(Object.keys(tool.inputSchema.properties ?? {}), tool.name).toContain(first);
    }
    const create = tools.find((tool) => tool.name === "create_board")!;
    expect(Object.keys(create.inputSchema.properties!)).toEqual(
      expect.arrayContaining(["path", "nodes", "edges", "overwrite"]),
    );
    expect(create.inputSchema.required).toEqual(expect.arrayContaining(["path", "nodes"]));
  });

  it("marks the tools that only read, so a client can allow them without asking", async () => {
    const { tools } = await client.listTools();
    const readOnly = tools
      .filter((tool) => tool.annotations?.readOnlyHint === true)
      .map((tool) => tool.name);
    expect(readOnly.sort()).toEqual(["board_to_code", "compare_boards", "describe_board"]);
    for (const tool of tools.filter((t) => !readOnly.includes(t.name))) {
      expect(tool.annotations?.readOnlyHint, tool.name).toBe(false);
    }
  });

  it("runs a tool and writes the board", async () => {
    const result = await client.callTool({
      name: "create_board",
      arguments: {
        path: "a.makeit",
        nodes: [
          { id: "a", label: "A" },
          { id: "b", label: "B" },
        ],
        edges: [{ from: "a", to: "b" }],
      },
    });
    expect(result.isError).toBeFalsy();
    expect(text(result)).toMatch(/Created a\.makeit with 2 nodes and 1 edge/);
    expect(parseScene(await readFile(join(folder, "a.makeit"), "utf8")).ok).toBe(true);
  });

  it("answers a failure with an error the agent can act on", async () => {
    const outcome = await attempt("describe_board", { path: "nope.makeit" });
    expect(outcome.failed).toBe(true);
    expect(outcome.text).toMatch(/nope\.makeit does not exist/);
  });

  it("refuses a path that leaves the folder, and writes nothing", async () => {
    const outcome = await attempt("create_board", {
      path: "../evil.makeit",
      nodes: [{ id: "a", label: "A" }],
    });
    expect(outcome.failed).toBe(true);
    expect(outcome.text).toMatch(/outside the folder/);
    expect(await readdir(join(folder, ".."))).not.toContain("evil.makeit");
  });

  it("refuses input that does not fit, naming the field", async () => {
    const outcome = await attempt("create_board", {
      path: "a.makeit",
      nodes: [{ id: "a", label: "A", kind: "circle" }],
    });
    expect(outcome.failed).toBe(true);
    expect(outcome.text).toMatch(/kind/);
    expect(await readdir(folder)).toEqual([]);
  });

  it("keeps every change when an agent sends several at once to the same board", async () => {
    await client.callTool({
      name: "create_board",
      arguments: { path: "busy.makeit", nodes: [{ id: "hub", label: "Hub" }] },
    });
    const ids = Array.from({ length: 12 }, (_, i) => `n${i}`);
    const results = await Promise.all(
      ids.map((id) =>
        client.callTool({
          name: "add_nodes",
          arguments: {
            path: "busy.makeit",
            nodes: [{ id, label: id }],
            edges: [{ from: "hub", to: id }],
          },
        }),
      ),
    );
    expect(results.every((result) => !result.isError)).toBe(true);
    const described = text(
      await client.callTool({ name: "describe_board", arguments: { path: "busy.makeit" } }),
    );
    for (const id of ids) expect(described, id).toContain(`- ${id} (box)`);
    expect(described).toContain("13 components, 12 connections");
  });

  it("refuses a tool that does not exist", async () => {
    expect((await attempt("delete_everything", {})).failed).toBe(true);
  });

  it("does not turn an unexpected failure into a crash", async () => {
    // a folder where the file should be: reading it fails in a way the tools do not expect
    await client.callTool({
      name: "create_board",
      arguments: { path: "dir.makeit/x.makeit", nodes: [{ id: "a", label: "A" }] },
    });
    const outcome = await attempt("describe_board", { path: "dir.makeit" });
    expect(outcome.failed).toBe(true);
    expect(outcome.text.length).toBeGreaterThan(10);
    // and the server still answers afterwards
    expect((await client.listTools()).tools.length).toBe(9);
  });
});
