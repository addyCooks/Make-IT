import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Caller, VerifyToken } from "./auth";
import type { Limiter } from "./limits";

// The hosted connector as two plain functions of a Request: the MCP endpoint itself, and the small document that tells a
// client how to sign in. The Next.js routes only hand their request to them.

/** Where the connector lives on the website. A person adds this address to Claude (or a coding agent). */
export const MCP_PATH = "/mcp";

const DEFAULT_MAX_BODY_BYTES = 1_000_000;
/** Web pages that may talk to the connector besides the website's own: the Claude apps. */
const KNOWN_ORIGINS = ["https://claude.ai", "https://claude.com"];

export interface EndpointDeps {
  verify: VerifyToken;
  /** Makes the MCP server for one caller: the hosted tools, working for that person. */
  createServer: (caller: Caller, context: { origin: string }) => McpServer;
  /** The sign-in service the connector trusts, such as https://<project>.supabase.co/auth/v1. */
  authorizationServer: string;
  /** More web pages that may talk to the connector (their origin). */
  allowedOrigins?: readonly string[];
  /** The biggest request accepted, in characters. Default one million. */
  maxBodyBytes?: number;
  /** How often one person may call. Without it there is no limit. */
  limiter?: Limiter;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

const rpcError = (status: number, code: number, message: string) =>
  json(status, { jsonrpc: "2.0", error: { code, message }, id: null });

/** The login in the request's Authorization header, or null. A login is never taken from the address or the body. */
function bearer(request: Request): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "");
  return match ? match[1] : null;
}

/**
 * The MCP endpoint. Every request must carry a valid login; without one the answer is a 401 that says where to find
 * out how to sign in (the protected resource document below), which is how a client starts the sign-in. The connector
 * keeps no sessions: each request gets its own server, working for the person who signed in, and only POST is answered.
 */
export async function handleMcpRequest(request: Request, deps: EndpointDeps): Promise<Response> {
  const origin = new URL(request.url).origin;
  const sentFrom = request.headers.get("origin");
  if (
    sentFrom !== null &&
    ![origin, ...KNOWN_ORIGINS, ...(deps.allowedOrigins ?? [])].includes(sentFrom)
  ) {
    return json(403, {
      error: "forbidden",
      error_description: "This web page may not use the connector.",
    });
  }

  const metadata = `${origin}/.well-known/oauth-protected-resource${MCP_PATH}`;
  const challenge = (error?: string) =>
    `Bearer resource_metadata="${metadata}"${error ? `, error="${error}"` : ""}`;
  const token = bearer(request);
  if (token === null) {
    return json(
      401,
      { error: "unauthorized", error_description: "Sign in to use this connector." },
      { "WWW-Authenticate": challenge() },
    );
  }
  let caller: Caller | null;
  try {
    caller = await deps.verify(token);
  } catch (error) {
    return json(503, {
      error: "temporarily_unavailable",
      error_description:
        error instanceof Error ? error.message : "The sign-in service is not available.",
    });
  }
  if (caller === null) {
    return json(
      401,
      { error: "invalid_token", error_description: "The login is not valid or has expired." },
      { "WWW-Authenticate": challenge("invalid_token") },
    );
  }

  if (request.method !== "POST") {
    return json(405, { error: "method_not_allowed" }, { Allow: "POST" });
  }

  // one person's agent may not hammer the sync server and the database
  const slot = deps.limiter?.start(caller.userId);
  if (slot && !slot.ok) {
    return json(
      429,
      {
        error: "too_many_requests",
        error_description:
          slot.reason === "busy"
            ? "Too many of your calls are already running. Wait a moment and try again."
            : `Too many calls in a minute. Slow down and wait ${slot.retryAfterSeconds} seconds.`,
      },
      { "Retry-After": String(slot.retryAfterSeconds) },
    );
  }

  try {
    const max = deps.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
    const text = await request.text();
    if (text.length > max) return rpcError(413, -32600, "The request is too big.");
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(text);
    } catch {
      return rpcError(400, -32700, "Parse error");
    }

    let server: McpServer | undefined;
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    try {
      server = deps.createServer(caller, { origin });
      await server.connect(transport);
      return await transport.handleRequest(request, { parsedBody });
    } catch (error) {
      console.error("the connector failed:", error instanceof Error ? error.message : error);
      return rpcError(500, -32603, "Internal error");
    } finally {
      await transport.close().catch(() => undefined);
      await server?.close().catch(() => undefined);
    }
  } finally {
    slot?.finish();
  }
}

/** The document a client reads to learn which sign-in service to use (RFC 9728), at the address the client asked for. */
export function protectedResourceResponse(request: Request, deps: EndpointDeps): Response {
  const origin = new URL(request.url).origin;
  return json(
    200,
    {
      resource: `${origin}${MCP_PATH}`,
      authorization_servers: [deps.authorizationServer],
      bearer_methods_supported: ["header"],
      resource_name: "Make IT boards",
    },
    { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" },
  );
}
