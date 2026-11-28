import type { InterviewDeps } from "./handlers";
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
