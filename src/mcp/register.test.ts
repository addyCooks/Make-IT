import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ToolError } from "./errors";
import { registerTools } from "./register";
import { defineToolFor } from "./tools/define";

interface Context {
  who: string;
}

const tools = [
  defineToolFor<Context, { size: z.ZodNumber }>({
    name: "say",
    title: "Say something",
    description: "Says a text as long as you ask.",
    readOnly: true,
    inputSchema: { size: z.number().int().min(0) },
    run: async ({ size }, context) => `${context.who}:${"x".repeat(size)}`,
  }),
  defineToolFor<Context, Record<string, never>>({
    name: "fail",
    title: "Fail on purpose",
    description: "Always refuses, with a message.",
    readOnly: false,
    inputSchema: {},
    run: async () => {
      throw new ToolError("you asked for it");
    },
  }),
  defineToolFor<Context, Record<string, never>>({
    name: "break",
    title: "Break on purpose",
    description: "Fails in a way nobody expected.",
    readOnly: false,
    inputSchema: {},
    run: async () => {
      throw new Error("secret detail");
    },
  }),
];

async function connect(options?: Parameters<typeof registerTools<Context>>[3]) {
  const server = new McpServer({ name: "t", version: "1" });
  registerTools(server, tools, { who: "me" }, options);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "c", version: "1" });
  await client.connect(clientSide);
  return client;
}
const text = (result: unknown) => (result as { content: { text: string }[] }).content[0].text;

describe("registerTools", () => {
  it("offers every tool with its title, description and whether it only reads", async () => {
    const client = await connect();
    const { tools: offered } = await client.listTools();
    expect(offered.map((t) => t.name)).toEqual(["say", "fail", "break"]);
    expect(offered[0]).toMatchObject({
      title: "Say something",
      annotations: { readOnlyHint: true },
    });
    expect(offered[1].annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: false,
    });
  });

  it("runs a tool with the context it was registered with", async () => {
    const client = await connect();
    expect(text(await client.callTool({ name: "say", arguments: { size: 3 } }))).toBe("me:xxx");
  });

  it("answers a refusal as an error the agent can read, and hides the detail of a surprise", async () => {
    const client = await connect();
    const refused = await client.callTool({ name: "fail", arguments: {} });
    expect(refused.isError).toBe(true);
    expect(text(refused)).toBe("you asked for it");
    const broken = await client.callTool({ name: "break", arguments: {} });
    expect(broken.isError).toBe(true);
    expect(text(broken)).toMatch(/something unexpected/i);
  });

  it("cuts an answer that is longer than the limit, and says so", async () => {
    const client = await connect({ maxChars: 100 });
    const cut = text(await client.callTool({ name: "say", arguments: { size: 500 } }));
    expect(cut.startsWith("me:xxx")).toBe(true);
    expect(cut).toMatch(/cut: the answer was longer than 100 characters/);
    expect(cut.length).toBeLessThan(250);
    const whole = text(await client.callTool({ name: "say", arguments: { size: 50 } }));
    expect(whole).toBe(`me:${"x".repeat(50)}`);
  });

  it("can run the tools one at a time through a scheduler it is given", async () => {
    const order: string[] = [];
    let chain: Promise<unknown> = Promise.resolve();
    const client = await connect({
      schedule: (job) => {
        order.push("scheduled");
        const result = chain.then(job);
        chain = result.catch(() => undefined);
        return result;
      },
    });
    await client.callTool({ name: "say", arguments: { size: 1 } });
    expect(order).toEqual(["scheduled"]);
  });
});

describe("registerTools: telling what happened", () => {
  it("tells whoever listens how each call went and how long it took, and nothing else", async () => {
    const events: Array<{ tool: string; outcome: string; ms: number }> = [];
    const client = await connect({ onCall: (event) => events.push(event) });
    await client.callTool({ name: "say", arguments: { size: 2 } });
    await client.callTool({ name: "fail", arguments: {} });
    await client.callTool({ name: "break", arguments: {} });
    await client.callTool({ name: "say", arguments: { size: -1 } });
    expect(events.map((event) => [event.tool, event.outcome])).toEqual([
      ["say", "ok"],
      ["fail", "refused"],
      ["break", "failed"],
    ]);
    for (const event of events) {
      expect(Object.keys(event).sort()).toEqual(["ms", "outcome", "tool"]);
      expect(event.ms).toBeGreaterThanOrEqual(0);
    }
  });

  it("does not let a fault of the listener break the call", async () => {
    const client = await connect({
      onCall: () => {
        throw new Error("the logger is broken");
      },
    });
    expect(text(await client.callTool({ name: "say", arguments: { size: 1 } }))).toBe("me:x");
  });
});
