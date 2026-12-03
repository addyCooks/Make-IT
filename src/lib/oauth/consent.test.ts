import { describe, expect, it } from "vitest";
import {
  consentPath,
  decide,
  isAuthorizationId,
  isSafeRedirect,
  loadConsent,
  type ConsentClient,
} from "./consent";

const ID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
const details = {
  authorization_id: ID,
  redirect_uri: "https://claude.ai/api/mcp/auth_callback",
  client: { id: "c1", name: "Claude", uri: "https://claude.ai", logo_uri: "" },
  user: { id: "u1", email: "ann@example.com" },
  scope: "openid email",
};

/** A pretend consent service: it answers with what the test gives it, and remembers what it was asked. */
function pretend(over: Partial<ConsentClient> = {}) {
  const asked: string[] = [];
  const client: ConsentClient = {
    getAuthorizationDetails: async (id) => {
      asked.push(`details ${id}`);
      return { data: details, error: null };
    },
    approveAuthorization: async (id) => {
      asked.push(`approve ${id}`);
      return {
        data: { redirect_url: "https://claude.ai/api/mcp/auth_callback?code=abc&state=xyz" },
        error: null,
      };
    },
    denyAuthorization: async (id) => {
      asked.push(`deny ${id}`);
      return {
        data: {
          redirect_url: "https://claude.ai/api/mcp/auth_callback?error=access_denied&state=xyz",
        },
        error: null,
      };
    },
    ...over,
  };
  return { client, asked };
}

describe("isAuthorizationId and consentPath", () => {
  it("accepts the kind of id Supabase sends, and nothing odd", () => {
    expect(isAuthorizationId(ID)).toBe(true);
    expect(isAuthorizationId("abc_DEF-123456")).toBe(true);
    for (const bad of [
      undefined,
      null,
      5,
      "",
      "short",
      "has space in it",
      "../../etc/passwd",
      "x".repeat(201),
      "a;b=c&d=e12",
    ]) {
      expect(isAuthorizationId(bad)).toBe(false);
    }
  });

  it("is the page a person is sent back to after signing in", () => {
    expect(consentPath(ID)).toBe(`/oauth/consent?authorization_id=${ID}`);
  });
});

describe("isSafeRedirect", () => {
  it("allows the web, and a loopback address (which a coding agent on this computer uses)", () => {
    expect(isSafeRedirect("https://claude.ai/api/mcp/auth_callback?code=1")).toBe(true);
    expect(isSafeRedirect("http://localhost:3118/callback?code=1")).toBe(true);
    expect(isSafeRedirect("http://127.0.0.1:5000/callback")).toBe(true);
    expect(isSafeRedirect("http://[::1]:5000/callback")).toBe(true);
  });

  it("refuses anything that could run code or leave in a hidden way", () => {
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,hello",
      "http://evil.example/callback",
      "ftp://claude.ai/x",
      "//claude.ai/x",
      "/just/a/path",
      "not a url",
      "",
    ]) {
      expect(isSafeRedirect(bad), bad).toBe(false);
    }
  });
});

describe("loadConsent", () => {
  it("asks the person, saying who wants in, where they go afterwards, and what for", async () => {
    const { client, asked } = pretend();
    const state = await loadConsent(client, ID);
    expect(asked).toEqual([`details ${ID}`]);
    expect(state).toEqual({
      kind: "ask",
      authorizationId: ID,
      clientName: "Claude",
      clientSite: "https://claude.ai",
      returnsTo: "claude.ai",
      email: "ann@example.com",
    });
  });

  it("goes straight back when the person has already agreed (Supabase says so with a redirect)", async () => {
    const { client } = pretend({
      getAuthorizationDetails: async () => ({
        data: { redirect_url: "https://claude.ai/api/mcp/auth_callback?code=1" },
        error: null,
      }),
    });
    expect(await loadConsent(client, ID)).toEqual({
      kind: "go",
      url: "https://claude.ai/api/mcp/auth_callback?code=1",
    });
  });

  it("does not go back to an address that is not safe", async () => {
    const { client } = pretend({
      getAuthorizationDetails: async () => ({
        data: { redirect_url: "javascript:alert(1)" },
        error: null,
      }),
    });
    const state = await loadConsent(client, ID);
    expect(state.kind).toBe("problem");
  });

  it("does not ask when the place to return to is not safe", async () => {
    const { client } = pretend({
      getAuthorizationDetails: async () => ({
        data: { ...details, redirect_uri: "http://evil.example/cb" },
        error: null,
      }),
    });
    expect((await loadConsent(client, ID)).kind).toBe("problem");
  });

  it("explains a request that has expired or that Supabase refuses", async () => {
    const { client } = pretend({
      getAuthorizationDetails: async () => ({
        data: null,
        error: { message: "authorization not found" },
      }),
    });
    const state = await loadConsent(client, ID);
    expect(state).toMatchObject({ kind: "problem" });
    expect((state as { message: string }).message).toMatch(/expired|start again|not found/i);
  });

  it("refuses an id that is not an authorization id, without asking Supabase", async () => {
    const { client, asked } = pretend();
    expect((await loadConsent(client, "../x")).kind).toBe("problem");
    expect(asked).toEqual([]);
  });

  it("does not crash when Supabase fails in an unexpected way", async () => {
    const { client } = pretend({
      getAuthorizationDetails: async () => {
        throw new Error("network down");
      },
    });
    expect((await loadConsent(client, ID)).kind).toBe("problem");
  });
});

describe("decide", () => {
  it("allows: Supabase gives the address to go back to, with the code", async () => {
    const { client, asked } = pretend();
    expect(await decide(client, ID, "approve")).toEqual({
      url: "https://claude.ai/api/mcp/auth_callback?code=abc&state=xyz",
    });
    expect(asked).toEqual([`approve ${ID}`]);
  });

  it("denies: the other app is told, and nothing is approved", async () => {
    const { client, asked } = pretend();
    const result = await decide(client, ID, "deny");
    expect(result).toEqual({
      url: "https://claude.ai/api/mcp/auth_callback?error=access_denied&state=xyz",
    });
    expect(asked).toEqual([`deny ${ID}`]);
  });

  it("reports a failure instead of going anywhere, and never goes to an unsafe address", async () => {
    const failing = pretend({
      approveAuthorization: async () => ({ data: null, error: { message: "boom" } }),
    });
    expect(await decide(failing.client, ID, "approve")).toMatchObject({
      problem: expect.any(String),
    });
    const unsafe = pretend({
      approveAuthorization: async () => ({
        data: { redirect_url: "javascript:alert(1)" },
        error: null,
      }),
    });
    expect(await decide(unsafe.client, ID, "approve")).toMatchObject({
      problem: expect.any(String),
    });
  });
});
