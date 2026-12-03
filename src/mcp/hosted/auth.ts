/** Who is calling the connector. */
export interface Caller {
  userId: string;
  /** Their login. It is passed on to the database and the sync server, which check it again and decide what it may do. */
  token: string;
  /** The app that was allowed to act for them (Claude, a coding agent), or null for an ordinary website login. */
  clientId: string | null;
}

/** Says who a login belongs to, or null when it is not a valid one. Throws when that can not be found out. */
export type VerifyToken = (token: string) => Promise<Caller | null>;

const MAX_TOKEN_LENGTH = 8192;
const PART = /^[A-Za-z0-9_-]+$/;

/** Does this look like a login at all (three dotted parts of a sensible size)? Checked before anybody is asked. */
export function tokenLooksValid(token: unknown): token is string {
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH)
    return false;
  const parts = token.split(".");
  return parts.length === 3 && parts.every((part) => PART.test(part));
}

/** What the middle part of a login says (who it is for, when it ends, which app it was given to). Not trusted by itself. */
function claimsOf(token: string): Record<string, unknown> {
  try {
    const claims: unknown = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString("utf8"),
    );
    return claims && typeof claims === "object" ? (claims as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export interface VerifierOptions {
  fetch?: typeof fetch;
  now?: () => number;
  /** How long a good answer is kept, in milliseconds. Default one minute. */
  rememberMs?: number;
  /** How many answers are kept at most. Default 500. */
  maxRemembered?: number;
  timeoutMs?: number;
}

/**
 * Finds out who a login belongs to by asking Supabase, which checks the signature and the expiry itself (the same way the
 * sync server does). A good answer is kept for a short while, and never past the time the login says it ends, so that a
 * conversation with many messages is not many questions. A refusal is never kept. If Supabase can not be reached it
 * throws, so that a good login is not turned away because of a fault that is not the person's.
 */
export function createSupabaseVerifier(
  config: { supabaseUrl: string; anonKey: string },
  options: VerifierOptions = {},
): VerifyToken {
  if (!config.supabaseUrl)
    throw new Error("the Supabase address is missing (NEXT_PUBLIC_SUPABASE_URL)");
  if (!config.anonKey)
    throw new Error("the Supabase public key is missing (NEXT_PUBLIC_SUPABASE_ANON_KEY)");
  const base = config.supabaseUrl.replace(/\/+$/, "");
  const {
    fetch: fetchImpl = globalThis.fetch,
    now = Date.now,
    rememberMs = 60_000,
    maxRemembered = 500,
    timeoutMs = 8000,
  } = options;
  const remembered = new Map<string, { caller: Caller; until: number }>();

  return async (token) => {
    if (!tokenLooksValid(token)) return null;
    const kept = remembered.get(token);
    if (kept && kept.until > now()) return kept.caller;
    remembered.delete(token);

    let response: Response;
    try {
      response = await fetchImpl(`${base}/auth/v1/user`, {
        headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new Error("Could not reach the sign-in service.");
    }
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok)
      throw new Error(`The sign-in service answered with an error (${response.status}).`);

    const body: unknown = await response.json().catch(() => null);
    const id = body && typeof body === "object" ? (body as { id?: unknown }).id : undefined;
    if (typeof id !== "string" || id === "") return null;
    const claims = claimsOf(token);
    if (typeof claims.sub === "string" && claims.sub !== id) return null;

    const caller: Caller = {
      userId: id,
      token,
      clientId: typeof claims.client_id === "string" ? claims.client_id : null,
    };
    const ends = typeof claims.exp === "number" ? claims.exp * 1000 : Infinity;
    if (remembered.size >= maxRemembered) {
      const oldest = remembered.keys().next().value;
      if (oldest !== undefined) remembered.delete(oldest);
    }
    remembered.set(token, { caller, until: Math.min(now() + rememberMs, ends) });
    return caller;
  };
}
