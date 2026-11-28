import { describe, expect, it } from "vitest";
import { AiError, DEFAULT_GROQ_MODEL, createProviderFromEnv } from "./provider";

function failure(env: Record<string, string | undefined>): AiError {
  try {
    createProviderFromEnv(env, (async () => new Response("{}")) as typeof fetch);
  } catch (error) {
    if (error instanceof AiError) return error;
    throw error;
  }
  throw new Error("should have failed");
}

describe("createProviderFromEnv", () => {
  it("makes the Groq provider when there is a key", () => {
    const provider = createProviderFromEnv({ GROQ_API_KEY: "gsk_x" });
    expect(provider.name).toBe("groq");
  });

  it("explains how to set it up when there is no key, or only spaces", () => {
    for (const env of [{}, { GROQ_API_KEY: "" }, { GROQ_API_KEY: "   " }]) {
      const error = failure(env);
      expect(error.code).toBe("not_configured");
      expect(error.message).toContain("GROQ_API_KEY");
      expect(error.message).toContain(".env.local");
    }
  });

  it("only knows the providers it knows", () => {
    const error = failure({ GROQ_API_KEY: "gsk_x", AI_PROVIDER: "something-else" });
    expect(error.code).toBe("not_configured");
    expect(error.message).toContain("something-else");
  });

  it("takes groq in any capitals, and an empty setting as the default", () => {
    expect(createProviderFromEnv({ GROQ_API_KEY: "k", AI_PROVIDER: "Groq" }).name).toBe("groq");
    expect(createProviderFromEnv({ GROQ_API_KEY: "k", AI_PROVIDER: "" }).name).toBe("groq");
  });

  it("uses the model and the address from the settings, and a default model otherwise", async () => {
    const sent: { url: string; model: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      sent.push({ url, model: JSON.parse(String(init.body)).model });
      return new Response(
        JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }),
      );
    }) as unknown as typeof fetch;
    await createProviderFromEnv({ GROQ_API_KEY: "k" }, fetchImpl).complete([], { maxTokens: 5 });
    await createProviderFromEnv(
      {
        GROQ_API_KEY: " k ",
        GROQ_MODEL: "qwen/qwen3.8-27b",
        GROQ_BASE_URL: "http://localhost:1/v1",
      },
      fetchImpl,
    ).complete([], { maxTokens: 5 });
    expect(sent[0]).toEqual({
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: DEFAULT_GROQ_MODEL,
    });
    expect(sent[1]).toEqual({
      url: "http://localhost:1/v1/chat/completions",
      model: "qwen/qwen3.8-27b",
    });
  });
});

describe("AiError", () => {
  it("carries a code, a message and how long to wait", () => {
    const error = new AiError("rate_limited", "Slow down.", { retryAfterSeconds: 9 });
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("rate_limited");
    expect(error.message).toBe("Slow down.");
    expect(error.retryAfterSeconds).toBe(9);
    expect(error.name).toBe("AiError");
  });
});
