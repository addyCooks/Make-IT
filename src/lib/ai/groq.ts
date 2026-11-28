import { AiError } from "./errors";
import type { ChatProvider, CompleteOptions } from "./provider";
import type { ChatMessage } from "./types";

export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_RETRY_SECONDS = 30;

interface GroqOptions {
  apiKey: string;
  model: string;
  /** Where Groq lives. Only the tests change it. */
  baseUrl?: string;
  timeoutMs?: number;
  /** Replaced in tests. */
  fetch?: typeof fetch;
}

/** Groq's models that think before they answer take a setting for how long. */
const thinksFirst = (model: string) => model.startsWith("openai/gpt-oss");

/**
 * The AI that answers through Groq (https://groq.com), which has a free tier. It speaks the same chat
 * completions language as OpenAI, so this is one POST. Every failure becomes an AiError with a plain message
 * that never holds the key.
 */
export function createGroqProvider({
  apiKey,
  model,
  baseUrl = GROQ_BASE_URL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetch: fetchImpl = fetch,
}: GroqOptions): ChatProvider {
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  /** A message from Groq, short, without the key in it. */
  const clean = (text: string) => text.split(apiKey).join("***").slice(0, 200);

  return {
    name: "groq",

    async complete(messages: readonly ChatMessage[], options: CompleteOptions): Promise<string> {
      const body: Record<string, unknown> = {
        model,
        messages,
        max_completion_tokens: options.maxTokens,
        temperature: options.json ? 0.2 : 0.7,
      };
      if (options.json) body.response_format = { type: "json_object" };
      if (thinksFirst(model)) body.reasoning_effort = "low";

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response: Response;
      let text: string;
      try {
        response = await fetchImpl(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        text = await response.text();
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          throw new AiError("timeout", "The AI took too long to answer. Try again.");
        }
        throw new AiError(
          "unavailable",
          "Could not reach the AI service. Check your internet connection.",
        );
      } finally {
        clearTimeout(timer);
      }

      let data: {
        error?: { message?: unknown };
        choices?: { message?: { content?: unknown }; finish_reason?: unknown }[];
      } = {};
      try {
        data = JSON.parse(text);
      } catch {
        if (response.ok)
          throw new AiError("bad_answer", "The AI service sent an answer that could not be read.");
      }

      if (!response.ok) throw failureFor(response, data, clean);

      const choice = data.choices?.[0];
      const content =
        typeof choice?.message?.content === "string" ? choice.message.content.trim() : "";
      if (content === "") {
        throw new AiError(
          "bad_answer",
          choice?.finish_reason === "length"
            ? "The AI's answer was too long and was cut off before it said anything. Try again."
            : "The AI sent an empty answer. Try again.",
        );
      }
      return content;
    },
  };
}

function failureFor(
  response: Response,
  data: { error?: { message?: unknown } },
  clean: (text: string) => string,
): AiError {
  const detail = typeof data.error?.message === "string" ? clean(data.error.message) : "";
  const status = response.status;
  if (status === 401 || status === 403) {
    return new AiError(
      "unauthorized",
      "The AI service refused the key. Check GROQ_API_KEY in .env.local and restart the app.",
    );
  }
  if (status === 429) {
    const header = Number(response.headers.get("retry-after"));
    const retryAfterSeconds =
      Number.isFinite(header) && header > 0 ? Math.ceil(header) : DEFAULT_RETRY_SECONDS;
    return new AiError(
      "rate_limited",
      `The AI service is busy or its free limit is reached. Try again in ${retryAfterSeconds} seconds.`,
      {
        retryAfterSeconds,
      },
    );
  }
  if (status >= 500) {
    return new AiError(
      "unavailable",
      "The AI service had a problem on its side. Try again in a moment.",
    );
  }
  return new AiError(
    "bad_request",
    `The AI service did not accept the request${detail ? `: ${detail}` : "."}`,
  );
}
