import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it } from "vitest";
import type { Caller } from "./auth";
import { handleMcpRequest, protectedResourceResponse, type EndpointDeps } from "./endpoint";

const SITE = "https://site.test";
const ISSUER = "https://project.supabase.co/auth/v1";

const ann: Caller = { userId: "user-ann", token: "tok.ann.x", clientId: "claude" };
const bob: Caller = { userId: "user-bob", token: "tok.bob.x", clientId: null };

function deps(over: Partial<EndpointDeps> = {}): EndpointDeps & { served: string[] } {
  const callers = new Map([ann, bob].map((caller) => [caller.token, caller]));
  const served: string[] = [];
  return {
    served,
    verify: async (token) => callers.get(token) ?? null,
    createServer: (caller) => {
      served.push(caller.userId);
      const server = new McpServer({ name: "test", version: "1.0.0" });
      server.registerTool("whoami", { description: "Says who is calling." }, async () => ({
        content: [{ type: "text" as const, text: `${caller.userId}/${caller.clientId ?? "none"}` }],
      }));
      return server;
    },
    authorizationServer: ISSUER,
    ...over,
  };
}

const initialize = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "t", version: "1" },
  },
};
const post = (body: unknown, headers: Record<string, string> = {}, url = `${SITE}/mcp`) =>
  new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const as = (caller: Caller) => ({ Authorization: `Bearer ${caller.token}` });

/** A real MCP client whose requests go straight to the handler (no network). */
async function connect(d: EndpointDeps, caller: Caller) {
  const transport = new StreamableHTTPClientTransport(new URL(`${SITE}/mcp`), {
    fetch: (input, init) => handleMcpRequest(new Request(input as RequestInfo, init), d),
    requestInit: { headers: as(caller) },
  });
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

describe("signing in", () => {
  it("answers a request with no login by saying where to find out how to sign in", async () => {
    const response = await handleMcpRequest(post(initialize), deps());
    expect(response.status).toBe(401);
    const challenge = response.headers.get("www-authenticate") ?? "";
    expect(challenge).toContain("Bearer");
    expect(challenge).toContain(
      `resource_metadata="${SITE}/.well-known/oauth-protected-resource/mcp"`,
    );
    expect(challenge).not.toContain("invalid_token");
  });

  it("says the login is not valid when it is wrong", async () => {
    const response = await handleMcpRequest(
      post(initialize, { Authorization: "Bearer nope" }),
      deps(),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain('error="invalid_token"');
  });

  it("does not take a login from anywhere but the header", async () => {
    const response = await handleMcpRequest(
      post(initialize, {}, `${SITE}/mcp?access_token=${ann.token}`),
      deps(),
    );
    expect(response.status).toBe(401);
    const odd = await handleMcpRequest(
      post(initialize, { Authorization: `Basic ${ann.token}` }),
      deps(),
    );
    expect(odd.status).toBe(401);
  });

  it("says it is temporarily unavailable, not that the login is wrong, when the sign-in service is down", async () => {
    const down = deps({
      verify: async () => {
        throw new Error("Could not reach the sign-in service.");
      },
    });
    const response = await handleMcpRequest(post(initialize, as(ann)), down);
    expect(response.status).toBe(503);
    expect(await response.text()).toMatch(/sign-in service/);
  });

  it("does not make a server for somebody who is not signed in", async () => {
    const d = deps();
    await handleMcpRequest(post(initialize), d);
    await handleMcpRequest(post(initialize, { Authorization: "Bearer nope" }), d);
    expect(d.served).toEqual([]);
  });
});

describe("a signed-in client", () => {
  it("connects, sees the tools, and calls one as the person who is signed in", async () => {
    const d = deps();
    const client = await connect(d, ann);
    expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual(["whoami"]);
    const result = await client.callTool({ name: "whoami", arguments: {} });
    expect((result.content as { text: string }[])[0].text).toBe("user-ann/claude");
    await client.close();
  });

  it("keeps people apart: each request is served for its own caller", async () => {
    const d = deps();
    const [a, b] = await Promise.all([connect(d, ann), connect(d, bob)]);
    const [ra, rb] = await Promise.all([
      a.callTool({ name: "whoami", arguments: {} }),
      b.callTool({ name: "whoami", arguments: {} }),
    ]);
    expect((ra.content as { text: string }[])[0].text).toBe("user-ann/claude");
    expect((rb.content as { text: string }[])[0].text).toBe("user-bob/none");
  });
});

describe("what the endpoint refuses", () => {
  it("only answers POST: there are no sessions and no stream to open", async () => {
    for (const method of ["GET", "DELETE", "PUT"]) {
      const response = await handleMcpRequest(
        new Request(`${SITE}/mcp`, { method, headers: as(ann) }),
        deps(),
      );
      expect(response.status, method).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
    }
  });

  it("refuses a request from a web page of another website", async () => {
    const response = await handleMcpRequest(
      post(initialize, { ...as(ann), Origin: "https://evil.example" }),
      deps(),
    );
    expect(response.status).toBe(403);
  });

  it("accepts a request from this website and from Claude's, and one with no origin at all", async () => {
    for (const origin of [SITE, "https://claude.ai", "https://claude.com"]) {
      const response = await handleMcpRequest(
        post(initialize, { ...as(ann), Origin: origin }),
        deps(),
      );
      expect(response.status, origin).toBe(200);
    }
    expect((await handleMcpRequest(post(initialize, as(ann)), deps())).status).toBe(200);
  });

  it("refuses a body that is too big, and one that is not JSON", async () => {
    const big = await handleMcpRequest(
      post("x".repeat(2000), as(ann)),
      deps({ maxBodyBytes: 1000 }),
    );
    expect(big.status).toBe(413);
    const broken = await handleMcpRequest(post("{not json", as(ann)), deps());
    expect(broken.status).toBe(400);
    expect(await broken.json()).toMatchObject({ jsonrpc: "2.0", error: { code: -32700 } });
  });
});

describe("telling clients how to sign in", () => {
  it("names the sign-in service, and the address of this connector exactly as it was asked for", async () => {
    const response = protectedResourceResponse(
      new Request(`${SITE}/.well-known/oauth-protected-resource/mcp`),
      deps(),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      resource: `${SITE}/mcp`,
      authorization_servers: [ISSUER],
      bearer_methods_supported: ["header"],
    });
    expect(response.headers.get("content-type")).toMatch(/application\/json/);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("follows the address it is reached at, so a custom domain works too", async () => {
    const response = protectedResourceResponse(
      new Request("https://connect.example.org/.well-known/oauth-protected-resource"),
      deps(),
    );
    expect((await response.json()).resource).toBe("https://connect.example.org/mcp");
  });
});

describe("limits", () => {
  const spy = (answer: "ok" | "rate" | "busy" = "ok") => {
    const events: string[] = [];
    return {
      events,
      limiter: {
        size: () => 0,
        start: (key: string) => {
          events.push(`start ${key}`);
          return answer === "ok"
            ? { ok: true as const, finish: () => events.push(`finish ${key}`) }
            : { ok: false as const, reason: answer, retryAfterSeconds: 7 };
        },
      },
    };
  };

  it("asks a person who calls too often to wait, and says for how long, without making a server", async () => {
    const { limiter } = spy("rate");
    const d = deps({ limiter });
    const response = await handleMcpRequest(post(initialize, as(ann)), d);
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("7");
    expect(await response.text()).toMatch(/too many|slow down|wait/i);
    expect(d.served).toEqual([]);
  });

  it("says so too when that many calls of the person are already running", async () => {
    const { limiter } = spy("busy");
    const response = await handleMcpRequest(post(initialize, as(ann)), deps({ limiter }));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("7");
  });

  it("counts each person on their own login and gives the place back after the call", async () => {
    const { limiter, events } = spy();
    await handleMcpRequest(post(initialize, as(ann)), deps({ limiter }));
    await handleMcpRequest(post(initialize, as(bob)), deps({ limiter }));
    expect(events).toEqual([
      "start user-ann",
      "finish user-ann",
      "start user-bob",
      "finish user-bob",
    ]);
  });

  it("gives the place back even when the call fails", async () => {
    const { limiter, events } = spy();
    const failing = deps({
      limiter,
      createServer: () => {
        throw new Error("boom");
      },
    });
    const response = await handleMcpRequest(post(initialize, as(ann)), failing);
    expect(response.status).toBe(500);
    expect(events).toEqual(["start user-ann", "finish user-ann"]);
  });

  it("does not count requests that are refused before they start (no login, wrong login, wrong method)", async () => {
    const { limiter, events } = spy();
    const d = deps({ limiter });
    await handleMcpRequest(post(initialize), d);
    await handleMcpRequest(post(initialize, { Authorization: "Bearer nope" }), d);
    await handleMcpRequest(new Request(`${SITE}/mcp`, { method: "GET", headers: as(ann) }), d);
    expect(events).toEqual([]);
  });
});
