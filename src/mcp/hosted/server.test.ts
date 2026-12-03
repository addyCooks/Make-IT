import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it } from "vitest";
import { createHostedServer } from "./server";
import { BLOG, SHOP, pretend, summary } from "./testing/pretend";

let client: Client | null = null;
afterEach(async () => {
  await client?.close();
  client = null;
});

async function connect() {
  const made = pretend([summary(SHOP, "Shop"), summary(BLOG, "Blog", "editor")]);
  const server = createHostedServer(made.store);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(clientSide);
  return client;
}
const text = (result: unknown) => (result as { content: { text: string }[] }).content[0].text;

describe("the hosted Make IT server", () => {
  it("says who it is and how to use it", async () => {
    const c = await connect();
    expect(c.getServerVersion()?.name).toBe("make-it");
    expect(c.getInstructions()).toMatch(/list_boards/);
    expect(c.getInstructions()).toMatch(/account/);
  });

  it("offers the ten tools, with the read-only ones marked so a client does not have to ask", async () => {
    const c = await connect();
    const { tools } = await c.listTools();
    expect(tools).toHaveLength(10);
    const readOnly = tools.filter((t) => t.annotations?.readOnlyHint === true).map((t) => t.name);
    expect(readOnly).toEqual([
      "list_boards",
      "describe_board",
      "export_svg",
      "board_to_code",
      "compare_boards",
    ]);
    for (const tool of tools) expect(tool.annotations?.openWorldHint, tool.name).toBe(false);
  });

  it("runs a tool for the person whose boards it was made with", async () => {
    const c = await connect();
    const answer = text(await c.callTool({ name: "list_boards", arguments: {} }));
    expect(answer).toMatch(/Your boards \(2\)/);
    expect(answer).toContain("- Blog (editor)");
  });

  it("makes a board and then reads it back through the protocol", async () => {
    const c = await connect();
    const made = text(
      await c.callTool({
        name: "create_board",
        arguments: {
          name: "Plan",
          nodes: [
            { id: "a", label: "A" },
            { id: "b", label: "B" },
          ],
          edges: [{ from: "a", to: "b" }],
        },
      }),
    );
    expect(made).toMatch(/Created the board 'Plan'/);
    expect(
      text(await c.callTool({ name: "describe_board", arguments: { board: "plan" } })),
    ).toContain("2 components, 1 connection");
  });

  it("answers a refusal with an error the agent can act on", async () => {
    const c = await connect();
    const result = await c.callTool({ name: "describe_board", arguments: { board: "Shopp" } });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/Did you mean 'Shop'\?/);
  });
});
