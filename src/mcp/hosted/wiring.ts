import { createSupabaseVerifier } from "./auth";
import { protectedResourceResponse, type EndpointDeps } from "./endpoint";
import { createLimiter } from "./limits";
import { createHostedServer } from "./server";
import { createHostedBoards } from "./store";
import { createUserBoardsApi } from "./supabase";

// Puts the hosted connector together from the settings of the website (the same environment variables the website and
// the sync server already use), so the Next.js routes have nothing to decide.

export type Env = Record<string, string | undefined>;

/** The settings the connector can not work without. */
const REQUIRED = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SYNC_URL",
] as const;
/** Settings that are only sometimes given. */
const OPTIONAL = ["MCP_SITE_ORIGIN", "MCP_ALLOWED_ORIGINS"] as const;

/**
 * How long a tool waits for a board to open on the sync server. A sleeping free server can take about a minute to wake
 * up, and the apps that use the connector give a tool about four minutes.
 */
const OPEN_BOARD_TIMEOUT_MS = 90_000;

export type Wiring = { ok: true; deps: EndpointDeps } | { ok: false; missing: string[] };

const setting = (env: Env, name: string) => env[name]?.trim() ?? "";

/** The connector as the endpoint needs it, or the names of the settings that are missing (never their values). */
export function endpointDepsFromEnv(
  env: Env,
  options: { log?: (line: string) => void } = {},
): Wiring {
  const log = options.log ?? ((line: string) => console.info(line));
  const missing = REQUIRED.filter((name) => setting(env, name) === "");
  if (missing.length > 0) return { ok: false, missing };

  const supabaseUrl = setting(env, "NEXT_PUBLIC_SUPABASE_URL").replace(/\/+$/, "");
  const anonKey = setting(env, "NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const syncUrl = setting(env, "NEXT_PUBLIC_SYNC_URL").replace(/^http/i, "ws");
  const siteOrigin = setting(env, "MCP_SITE_ORIGIN");
  const allowedOrigins = setting(env, "MCP_ALLOWED_ORIGINS")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin !== "");

  return {
    ok: true,
    deps: {
      verify: createSupabaseVerifier({ supabaseUrl, anonKey }),
      authorizationServer: `${supabaseUrl}/auth/v1`,
      limiter: createLimiter(),
      allowedOrigins,
      createServer: (caller, { origin }) =>
        createHostedServer(
          createHostedBoards({
            config: {
              syncUrl,
              // the sync server only accepts connections from its own website: by default that is the address the
              // connector was reached at
              siteOrigin: siteOrigin || origin,
              siteUrl: origin,
              timeoutMs: OPEN_BOARD_TIMEOUT_MS,
            },
            token: caller.token,
            api: createUserBoardsApi(
              { supabaseUrl, anonKey },
              { id: caller.userId, token: caller.token },
            ),
          }),
          {
            // one line for each call: what was done, how it went and for whom, never what was asked or answered
            onCall: (event) =>
              log(
                JSON.stringify({
                  event: "connector_call",
                  ...event,
                  user: caller.userId.slice(0, 8),
                  client: caller.clientId,
                }),
              ),
          },
        ),
    },
  };
}

let memo: { key: string; wiring: Wiring } | null = null;

/** The same as endpointDepsFromEnv, kept while the settings stay the same (so who is signed in is remembered). */
export function getEndpointDeps(env: Env = process.env): Wiring {
  const key = JSON.stringify([...REQUIRED, ...OPTIONAL].map((name) => env[name] ?? ""));
  if (memo?.key !== key) memo = { key, wiring: endpointDepsFromEnv(env) };
  return memo.wiring;
}

/** The answer of a website where the connector is not set up. */
export function notSetUp(missing: readonly string[]): Response {
  return new Response(
    JSON.stringify({
      error: "not_configured",
      error_description: `The connector is not set up on this website yet (missing settings: ${missing.join(", ")}).`,
    }),
    { status: 503, headers: { "Content-Type": "application/json" } },
  );
}

/** The sign-in information document (served at two addresses by the routes). */
export function metadataFor(request: Request): Response {
  const wiring = getEndpointDeps();
  return wiring.ok ? protectedResourceResponse(request, wiring.deps) : notSetUp(wiring.missing);
}
