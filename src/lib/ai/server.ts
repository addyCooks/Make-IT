import type { ApiResult, InterviewDeps } from "./handlers";
import { createProviderFromEnv } from "./provider";
import { createRateLimiter } from "./rateLimit";

const HOUR_MS = 60 * 60 * 1000;
const DEFAULT_ASKS_PER_HOUR = 40;
const DEFAULT_SCORES_PER_HOUR = 10;

/** A limit from a setting: a whole number of 1 or more, or the default. */
export function limitFromEnv(value: string | undefined, fallback: number): number {
  const number = Number((value ?? "").trim());
  return Number.isInteger(number) && number >= 1 ? number : fallback;
}

/**
 * Who a request is from, for the limits: the visitor's address when a proxy passes it on (the first address in
 * x-forwarded-for is the visitor's), otherwise one shared name, which is what a single local computer needs.
 */
export function visitorKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const real = request.headers.get("x-real-ip")?.trim();
  return (forwarded || real || "local").slice(0, 64);
}

/**
 * Must a person be signed in to use the AI? The setting INTERVIEW_REQUIRE_SIGN_IN says (true or false). When it is
 * not set, a production build requires it (so a public site can not be used to spend your AI credit by anybody who
 * finds it) and development does not (so the demo works on your own computer without an account).
 */
export function requiresSignIn(env: Record<string, string | undefined> = process.env): boolean {
  const setting = (env.INTERVIEW_REQUIRE_SIGN_IN ?? "").trim().toLowerCase();
  if (setting === "true") return true;
  if (setting === "false") return false;
  return env.NODE_ENV === "production";
}

/** What a request that needs a sign-in gets when there is none. */
export const SIGN_IN_REQUIRED: ApiResult = {
  status: 401,
  body: {
    error: {
      code: "sign_in_required",
      message:
        "Sign in to use the AI interviewer: open “My practice interviews” (at the bottom of the interview panel), sign in, and come back to the board.",
    },
  },
};

export interface Asker {
  /** What the limits count by: "user:<id>" for a signed-in person, otherwise the address. */
  key: string;
  signedIn: boolean;
}

/**
 * Who is asking. A signed-in browser sends its login token; Supabase is asked whose it is (so a forged or old token
 * counts for nothing). Anything that goes wrong, such as no token, a refused token or no Supabase, means "nobody",
 * counted by address: it never lets anybody in by mistake.
 */
export async function whoIsAsking(
  request: Request,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<Asker> {
  const nobody: Asker = { key: visitorKey(request), signedIn: false };
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const base = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anonKey = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  if (!token || !base || !anonKey) return nobody;
  try {
    const response = await fetchImpl(`${base}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return nobody;
    const user = (await response.json()) as { id?: unknown } | null;
    return typeof user?.id === "string" && user.id !== ""
      ? { key: `user:${user.id}`, signedIn: true }
      : nobody;
  } catch {
    return nobody;
  }
}

let shared: InterviewDeps | null = null;

/**
 * What the interview routes use: the AI (made from the settings each time, so a changed .env.local is picked up
 * after a restart) and the two limits (kept for as long as the server runs).
 */
export function interviewDeps(
  env: Record<string, string | undefined> = process.env,
): InterviewDeps {
  shared ??= {
    getProvider: () => createProviderFromEnv(process.env),
    asks: createRateLimiter({
      limit: limitFromEnv(env.INTERVIEW_ASKS_PER_HOUR, DEFAULT_ASKS_PER_HOUR),
      windowMs: HOUR_MS,
    }),
    scores: createRateLimiter({
      limit: limitFromEnv(env.INTERVIEW_SCORES_PER_HOUR, DEFAULT_SCORES_PER_HOUR),
      windowMs: HOUR_MS,
    }),
  };
  return shared;
}
