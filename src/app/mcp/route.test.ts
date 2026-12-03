import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as metadataRoot } from "../.well-known/oauth-protected-resource/route";
import { GET as metadata } from "../.well-known/oauth-protected-resource/mcp/route";
import { DELETE, GET, POST } from "./route";

afterEach(() => vi.unstubAllEnvs());

const setUp = () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "the-anon-key");
  vi.stubEnv("NEXT_PUBLIC_SYNC_URL", "wss://sync.example.com");
};
const request = (method = "POST", headers: Record<string, string> = {}) =>
  new Request("https://site.test/mcp", {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: method === "POST" ? "{}" : undefined,
  });

describe("the /mcp route", () => {
  it("says it is not set up, and which settings are missing, when they are not there", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SYNC_URL", "");
    const response = await POST(request());
    expect(response.status).toBe(503);
    const body = JSON.stringify(await response.json());
    expect(body).toMatch(/not set up/i);
    expect(body).toContain("NEXT_PUBLIC_SUPABASE_URL");
  });

  it("asks for a sign-in when there is none, pointing at where to learn how", async () => {
    setUp();
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(
      'resource_metadata="https://site.test/.well-known/oauth-protected-resource/mcp"',
    );
  });

  it("only answers POST, whatever the other methods are (after asking for the sign-in)", async () => {
    setUp();
    expect((await GET(request("GET"))).status).toBe(401);
    expect((await DELETE(request("DELETE"))).status).toBe(401);
  });
});

describe("the sign-in information routes", () => {
  it("tell a client to use Supabase's sign-in for the connector's own address", async () => {
    setUp();
    for (const route of [metadata, metadataRoot]) {
      const response = await route(
        new Request("https://site.test/.well-known/oauth-protected-resource/mcp"),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        resource: "https://site.test/mcp",
        authorization_servers: ["https://project.supabase.co/auth/v1"],
      });
    }
  });

  it("say when the connector is not set up", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const response = await metadata(
      new Request("https://site.test/.well-known/oauth-protected-resource/mcp"),
    );
    expect(response.status).toBe(503);
  });
});
