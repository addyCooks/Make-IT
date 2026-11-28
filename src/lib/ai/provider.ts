import { AiError } from "./errors";
import { createGroqProvider } from "./groq";
import type { ChatMessage } from "./types";

export { AiError, type AiErrorCode } from "./errors";

export interface CompleteOptions {
  /** The most the AI may write. */
  maxTokens: number;
  /** The answer must be a JSON object. */
  json?: boolean;
}

/**
 * Whatever answers the interviewer's requests. Today that is Groq (free). The interview screens and routes only
 * know this interface, so a better AI (a paid plan, one day) is another provider and a setting, not a rewrite.
 */
export interface ChatProvider {
  name: string;
  /** Sends the messages and returns the AI's answer as text, or throws an AiError. */
  complete: (messages: readonly ChatMessage[], options: CompleteOptions) => Promise<string>;
}

/** Used when GROQ_MODEL is not set: a model that is on Groq's list and good enough for this. */
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

/**
 * Makes the AI the settings ask for (see .env.example). Throws an AiError with the code "not_configured" and a
 * message that says what to do when the key is missing or the provider is not one that is known.
 */
export function createProviderFromEnv(
  env: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
): ChatProvider {
  const name = (env.AI_PROVIDER ?? "").trim().toLowerCase() || "groq";
  if (name !== "groq") {
    throw new AiError(
      "not_configured",
      `AI_PROVIDER is "${name}", which is not a provider this app knows. Use "groq" or leave it empty.`,
    );
  }
  const apiKey = (env.GROQ_API_KEY ?? "").trim();
  if (apiKey === "") {
    throw new AiError(
      "not_configured",
      "The AI interviewer is not set up: add GROQ_API_KEY to .env.local (a free key from console.groq.com) and restart the app.",
    );
  }
  return createGroqProvider({
    apiKey,
    model: (env.GROQ_MODEL ?? "").trim() || DEFAULT_GROQ_MODEL,
    baseUrl: (env.GROQ_BASE_URL ?? "").trim() || undefined,
    fetch: fetchImpl,
  });
}
