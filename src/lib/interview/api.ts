import { CRITERIA, type InterviewScore } from "@/lib/ai/score";
import type { InterviewContext } from "@/lib/ai/types";

/** What went wrong, in words the person can read. `code` says what kind of problem it was. */
export interface ApiProblem {
  code: string;
  message: string;
  /** For the code "rate_limited": how long to wait. */
  retryAfterSeconds?: number;
}

export type QuestionResult = { ok: true; question: string } | { ok: false; error: ApiProblem };
export type ScoreResult = { ok: true; score: InterviewScore } | { ok: false; error: ApiProblem };

const NETWORK: ApiProblem = {
  code: "network",
  message: "Could not reach the app's server. Check your connection and try again.",
};
const UNREADABLE: ApiProblem = {
  code: "bad_response",
  message: "The server sent an answer that could not be read. Try again.",
};

/** Sends the interview to one of the routes. Returns the JSON that came back, or what went wrong. */
async function post(
  url: string,
  context: InterviewContext,
  fetchImpl: typeof fetch,
  token: string | null | undefined,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: ApiProblem }> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // who is asking: the server checks it with the login service before it spends any AI credit
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(context),
    });
  } catch {
    return { ok: false, error: NETWORK };
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false, error: UNREADABLE };
  }
  if (typeof data !== "object" || data === null) return { ok: false, error: UNREADABLE };
  const record = data as Record<string, unknown>;

  const error = record.error as Record<string, unknown> | undefined;
  if (error && typeof error.code === "string" && typeof error.message === "string") {
    return {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        ...(typeof error.retryAfterSeconds === "number"
          ? { retryAfterSeconds: error.retryAfterSeconds }
          : {}),
      },
    };
  }
  if (!response.ok) return { ok: false, error: UNREADABLE };
  return { ok: true, data: record };
}

/** The interviewer's next question. `token` is the login token of the signed-in person, if there is one. */
export async function requestQuestion(
  context: InterviewContext,
  fetchImpl: typeof fetch = fetch,
  token?: string | null,
): Promise<QuestionResult> {
  const result = await post("/api/interview/question", context, fetchImpl, token);
  if (!result.ok) return result;
  const question = result.data.question;
  if (typeof question !== "string" || question.trim() === "") {
    return { ok: false, error: UNREADABLE };
  }
  return { ok: true, question };
}

export function isScore(value: unknown): value is InterviewScore {
  if (typeof value !== "object" || value === null) return false;
  const score = value as Record<string, unknown>;
  const scores = score.scores as Record<string, unknown> | undefined;
  const strings = (list: unknown) =>
    Array.isArray(list) && list.every((item) => typeof item === "string");
  return (
    typeof scores === "object" &&
    scores !== null &&
    CRITERIA.every((criterion) => typeof scores[criterion] === "number") &&
    typeof score.overall === "number" &&
    strings(score.strengths) &&
    strings(score.improvements) &&
    typeof score.summary === "string"
  );
}

/** The final evaluation. */
export async function requestScore(
  context: InterviewContext,
  fetchImpl: typeof fetch = fetch,
  token?: string | null,
): Promise<ScoreResult> {
  const result = await post("/api/interview/score", context, fetchImpl, token);
  if (!result.ok) return result;
  if (!isScore(result.data.score)) return { ok: false, error: UNREADABLE };
  return { ok: true, score: result.data.score };
}
