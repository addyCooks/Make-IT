import { AiError, type AiErrorCode, type ChatProvider } from "./provider";
import {
  buildQuestionMessages,
  buildRepairMessages,
  buildScoreMessages,
  cleanTopic,
} from "./prompts";
import type { RateLimiter } from "./rateLimit";
import { parseScore } from "./score";
import type { ChatTurn, InterviewContext } from "./types";

/**
 * The server side of the interview: what a request must look like, and what to do with it. These are plain
 * functions (the route files only read the request and send the result), so everything is tested without a
 * server and without a real AI.
 */

export interface InterviewDeps {
  /** Makes the AI to ask. Throws an AiError when it is not set up. */
  getProvider: () => ChatProvider;
  /** How often one visitor may ask for a question. */
  asks: RateLimiter;
  /** How often one visitor may ask for a score. */
  scores: RateLimiter;
}

export interface ApiResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

// What a request may hold (more than that is refused, so nobody can send a huge request to the AI).
const MAX_MINUTES = 180;
const MAX_DIAGRAM = 20_000;
const MAX_TURNS = 60;
const MAX_TURN = 2_000;
const MAX_QUESTION = 600;

/** The answer to a question is short; the evaluation needs room for four scores and six sentences. */
const QUESTION_TOKENS = 500;
const SCORE_TOKENS = 1_500;

export type ParsedRequest = { ok: true; context: InterviewContext } | { ok: false; error: string };

/** Checks what the browser sent (anything can arrive here, so nothing is trusted) and cleans it. */
export function parseInterviewRequest(input: unknown): ParsedRequest {
  const fail = (error: string): ParsedRequest => ({ ok: false, error });
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return fail("The request must be a JSON object.");
  }
  const body = input as Record<string, unknown>;

  const topic = cleanTopic(body.topic);
  if (topic === null) return fail("The topic must be text of 3 to 120 characters.");

  const total = body.totalMinutes;
  if (typeof total !== "number" || !Number.isInteger(total) || total < 1 || total > MAX_MINUTES) {
    return fail(
      `The length of the interview must be a whole number of minutes from 1 to ${MAX_MINUTES}.`,
    );
  }
  const left = body.minutesLeft;
  if (typeof left !== "number" || !Number.isFinite(left) || left < 0 || left > total) {
    return fail("The time left must be a number from 0 to the length of the interview.");
  }

  const diagramText = body.diagramText;
  if (typeof diagramText !== "string" || diagramText.length > MAX_DIAGRAM) {
    return fail(`The board description must be text of at most ${MAX_DIAGRAM} characters.`);
  }

  const rawChat = body.chat;
  if (!Array.isArray(rawChat) || rawChat.length > MAX_TURNS) {
    return fail(`The chat must be a list of at most ${MAX_TURNS} lines.`);
  }
  const chat: ChatTurn[] = [];
  for (const turn of rawChat) {
    const line = turn as { role?: unknown; text?: unknown } | null;
    const role = line?.role;
    const text = line?.text;
    if (role !== "interviewer" && role !== "candidate") {
      return fail('Each chat line must come from "interviewer" or "candidate".');
    }
    if (typeof text !== "string" || text.trim() === "" || text.length > MAX_TURN) {
      return fail(`Each chat line must be text of 1 to ${MAX_TURN} characters.`);
    }
    chat.push({ role, text });
  }
  return {
    ok: true,
    context: { topic, totalMinutes: total, minutesLeft: left, diagramText, chat },
  };
}

const STATUS: Record<AiErrorCode, number> = {
  not_configured: 503,
  unauthorized: 502,
  rate_limited: 429,
  bad_request: 502,
  unavailable: 502,
  timeout: 504,
  bad_answer: 502,
};

function errorResult(
  code: string,
  status: number,
  message: string,
  retryAfterSeconds?: number,
): ApiResult {
  return {
    status,
    body: { error: { code, message, ...(retryAfterSeconds ? { retryAfterSeconds } : {}) } },
    headers: retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : undefined,
  };
}

/** Turns anything that went wrong into a result. The details of a surprise are not shown. */
function failureResult(error: unknown): ApiResult {
  if (error instanceof AiError) {
    return errorResult(error.code, STATUS[error.code], error.message, error.retryAfterSeconds);
  }
  return errorResult("server_error", 500, "Something went wrong on the server. Try again.");
}

/** The AI's question as plain text: no "Interviewer:" label, no quotes or bold, and not too long. */
function tidyQuestion(answer: string): string {
  let question = answer
    .replace(/\*\*/g, "")
    .replace(/^\s*(?:interviewer|question)\s*:\s*/i, "")
    .replace(/^["“”']+|["“”']+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (question.length > MAX_QUESTION) question = `${question.slice(0, MAX_QUESTION - 1)}…`;
  return question;
}

/** One request for the interviewer's next question. */
export async function handleQuestion(
  input: unknown,
  visitor: string,
  deps: InterviewDeps,
): Promise<ApiResult> {
  const parsed = parseInterviewRequest(input);
  if (!parsed.ok) return errorResult("bad_request", 400, parsed.error);
  const turn = deps.asks.check(visitor);
  if (!turn.allowed) return limitResult(turn.retryAfterSeconds, "questions");
  try {
    const provider = deps.getProvider();
    const answer = await provider.complete(buildQuestionMessages(parsed.context), {
      maxTokens: QUESTION_TOKENS,
    });
    const question = tidyQuestion(answer);
    if (question === "")
      throw new AiError("bad_answer", "The AI sent an empty question. Try again.");
    return { status: 200, body: { question } };
  } catch (error) {
    return failureResult(error);
  }
}

/** One request for the final evaluation. An answer that can not be read is asked for once more. */
export async function handleScore(
  input: unknown,
  visitor: string,
  deps: InterviewDeps,
): Promise<ApiResult> {
  const parsed = parseInterviewRequest(input);
  if (!parsed.ok) return errorResult("bad_request", 400, parsed.error);
  const turn = deps.scores.check(visitor);
  if (!turn.allowed) return limitResult(turn.retryAfterSeconds, "evaluations");
  try {
    const provider = deps.getProvider();
    const options = { maxTokens: SCORE_TOKENS, json: true };
    const messages = buildScoreMessages(parsed.context);
    const first = await provider.complete(messages, options);
    let result = parseScore(first);
    if (!result.ok) {
      const again = await provider.complete(
        buildRepairMessages(messages, first, result.error),
        options,
      );
      result = parseScore(again);
    }
    if (!result.ok) {
      throw new AiError("bad_answer", "The AI's evaluation could not be read. Try again.");
    }
    return { status: 200, body: { score: result.score } };
  } catch (error) {
    return failureResult(error);
  }
}

function limitResult(retryAfterSeconds: number, what: string): ApiResult {
  return errorResult(
    "rate_limited",
    429,
    `You have asked for a lot of ${what} in the last hour. Try again in ${retryAfterSeconds} seconds.`,
    retryAfterSeconds,
  );
}
