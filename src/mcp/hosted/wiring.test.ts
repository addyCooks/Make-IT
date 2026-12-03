import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { endpointDepsFromEnv, getEndpointDeps } from "./wiring";

const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co/",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "the-anon-key",
  NEXT_PUBLIC_SYNC_URL: "wss://sync.example.com",
};

describe("endpointDepsFromEnv", () => {
  it("is ready when the Supabase address and key and the sync server's address are set", () => {
    const result = endpointDepsFromEnv(env);
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.deps.authorizationServer).toBe("https://project.supabase.co/auth/v1");
  });

  it("says which settings are missing, and never says the value of one", () => {
    const result = endpointDepsFromEnv({ NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL });
    expect(result).toEqual({
      ok: false,
      missing: ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SYNC_URL"],
    });
    expect(endpointDepsFromEnv({}).ok).toBe(false);
    expect(endpointDepsFromEnv({ ...env, NEXT_PUBLIC_SUPABASE_ANON_KEY: "  " }).ok).toBe(false);
  });

  it("makes a server for a caller that offers the hosted tools", async () => {
    const result = endpointDepsFromEnv(env);
    if (!result.ok) throw new Error("not ready");
    const server = result.deps.createServer(
      { userId: "5d2f6a1c-1111-4222-8333-444455556666", token: "a.b.c", clientId: null },
      { origin: "https://site.test" },
    );
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const client = new Client({ name: "c", version: "1" });
    await client.connect(clientSide);
    expect((await client.listTools()).tools.map((t) => t.name)).toContain("list_boards");
    await client.close();
  });

  it("takes extra web pages that may use the connector from the settings", () => {
    const result = endpointDepsFromEnv({
      ...env,
      MCP_ALLOWED_ORIGINS: "https://a.example, https://b.example ,,",
    });
    if (!result.ok) throw new Error("not ready");
    expect(result.deps.allowedOrigins).toEqual(["https://a.example", "https://b.example"]);
  });
});

describe("getEndpointDeps", () => {
  it("gives the same answer (and so the same memory of who is signed in) while the settings do not change", () => {
    const first = getEndpointDeps(env);
    expect(getEndpointDeps(env)).toBe(first);
    const changed = getEndpointDeps({ ...env, NEXT_PUBLIC_SYNC_URL: "wss://other.example.com" });
    expect(changed).not.toBe(first);
  });
});

describe("the connector's limits and log", () => {
  it("has a limit on how often one person may call", () => {
    const result = endpointDepsFromEnv(env);
    if (!result.ok) throw new Error("not ready");
    expect(result.deps.limiter?.start("somebody").ok).toBe(true);
  });

  it("writes one line for each call: which tool, how it went, how long, for whom (a short form of the id) and through which app", async () => {
    const lines: string[] = [];
    const result = endpointDepsFromEnv(env, { log: (line) => lines.push(line) });
    if (!result.ok) throw new Error("not ready");
    const server = result.deps.createServer(
      {
        userId: "5d2f6a1c-1111-4222-8333-444455556666",
        token: "secret.login.token",
        clientId: "claude-x",
      },
      { origin: "https://site.test" },
    );
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const client = new Client({ name: "c", version: "1" });
    await client.connect(clientSide);
    // refused before it reaches anything: no board is needed
    await client.callTool({
      name: "create_board",
      arguments: {
        name: "Private board name",
        nodes: [{ id: "a", label: "Secret label" }],
        edges: [{ from: "a", to: "zzz" }],
      },
    });
    await client.close();
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]);
    expect(entry).toMatchObject({
      event: "connector_call",
      tool: "create_board",
      outcome: "refused",
      user: "5d2f6a1c",
      client: "claude-x",
    });
    expect(entry.ms).toBeGreaterThanOrEqual(0);
    // what the person asked for and what the login is never written down
    expect(lines[0]).not.toContain("Private board name");
    expect(lines[0]).not.toContain("Secret label");
    expect(lines[0]).not.toContain("secret.login.token");
  });
});
