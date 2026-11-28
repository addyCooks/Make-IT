export type AiErrorCode =
  /** There is no key (or no provider that is known): the AI is not set up. */
  | "not_configured"
  /** The AI service refused the key. */
  | "unauthorized"
  /** Too many requests, for the AI service or for this app's own limit. */
  | "rate_limited"
  /** The AI service did not accept the request. */
  | "bad_request"
  /** The AI service could not be reached, or had an error of its own. */
  | "unavailable"
  /** The AI service took too long. */
  | "timeout"
  /** The AI answered, but with nothing that can be used. */
  | "bad_answer";

/** Something that went wrong while asking the AI, with a message that is safe to show (it never holds the key). */
export class AiError extends Error {
  readonly code: AiErrorCode;
  /** When the code is "rate_limited": how many seconds to wait. */
  readonly retryAfterSeconds?: number;

  constructor(code: AiErrorCode, message: string, options: { retryAfterSeconds?: number } = {}) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}
