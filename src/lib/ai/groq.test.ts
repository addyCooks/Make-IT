import { describe, expect, it } from "vitest";
import { createGroqProvider } from "./groq";
import { AiError } from "./provider";
import type { ChatMessage } from "./types";

const MESSAGES: ChatMessage[] = [
  { role: "system", content: "You are an interviewer." },
  { role: "user", content: "Ask a question." },
];

interface Sent {
  url: string;
  init: RequestInit;
  body: Record<string, unknown>;
}

/** A pretend fetch that records what it was asked and answers with what it is told to. */
function fakeFetch(respond: (sent: Sent) => Response | Promise<Response>) {
  const sent: Sent[] = [];
  const fetchImpl = async (url: string | URL | Request, init?: RequestInit) => {
    const record = {
      url: String(url),
      init: init ?? {},
      body: JSON.parse(String(init?.body ?? "{}")),
    };
    sent.push(record);
    return respond(record);
  };
  return { fetchImpl: fetchImpl as typeof fetch, sent };
}

const completion = (content: string | null, finish = "stop") =>
  new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

const failure = (status: number, message = "nope", headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ error: { message } }), { status, headers });

function provider(
  respond: (sent: Sent) => Response | Promise<Response>,
  options: { model?: string; timeoutMs?: number; baseUrl?: string } = {},
) {
  const fake = fakeFetch(respond);
  return {
    sent: fake.sent,
    ai: createGroqProvider({
      apiKey: "gsk_secret_key",
      model: options.model ?? "openai/gpt-oss-120b",
      baseUrl: options.baseUrl,
      timeoutMs: options.timeoutMs,
      fetch: fake.fetchImpl,
    }),
  };
}

async function failureOf(promise: Promise<unknown>): Promise<AiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AiError) return error;
    throw error;
  }
  throw new Error("should have failed");
}

describe("createGroqProvider: the request", () => {
  it("asks Groq's chat completions with the key, the model and the messages", async () => {
    const { ai, sent } = provider(() => completion("What about failures?"));
    const answer = await ai.complete(MESSAGES, { maxTokens: 300 });
    expect(answer).toBe("What about failures?");
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(sent[0].init.method).toBe("POST");
    const headers = sent[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer gsk_secret_key");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(sent[0].body).toMatchObject({
      model: "openai/gpt-oss-120b",
      messages: MESSAGES,
      max_completion_tokens: 300,
    });
  });

  it("can be pointed somewhere else (the tests talk to a pretend Groq)", async () => {
    const { ai, sent } = provider(() => completion("ok"), {
      baseUrl: "http://localhost:9999/openai/v1/",
    });
    await ai.complete(MESSAGES, { maxTokens: 10 });
    expect(sent[0].url).toBe("http://localhost:9999/openai/v1/chat/completions");
  });

  it("asks for JSON when it is wanted, and for a lower temperature than for a question", async () => {
    const { ai, sent } = provider(() => completion("{}"));
    await ai.complete(MESSAGES, { maxTokens: 10, json: true });
    await ai.complete(MESSAGES, { maxTokens: 10 });
    expect(sent[0].body.response_format).toEqual({ type: "json_object" });
    expect(sent[1].body.response_format).toBeUndefined();
    expect(sent[0].body.temperature as number).toBeLessThan(sent[1].body.temperature as number);
  });

  it("keeps the thinking short on the models that think first, and says nothing about it to the others", async () => {
    const thinking = provider(() => completion("ok"), { model: "openai/gpt-oss-20b" });
    await thinking.ai.complete(MESSAGES, { maxTokens: 10 });
    expect(thinking.sent[0].body.reasoning_effort).toBe("low");

    const plain = provider(() => completion("ok"), { model: "some/other-model" });
    await plain.ai.complete(MESSAGES, { maxTokens: 10 });
    expect(plain.sent[0].body.reasoning_effort).toBeUndefined();
  });
});

describe("createGroqProvider: the answer", () => {
  it("trims the answer", async () => {
    const { ai } = provider(() => completion("  \n What if the cache is cold?\n "));
    expect(await ai.complete(MESSAGES, { maxTokens: 10 })).toBe("What if the cache is cold?");
  });

  it("is an error when the answer is empty", async () => {
    const { ai } = provider(() => completion("   "));
    const error = await failureOf(ai.complete(MESSAGES, { maxTokens: 10 }));
    expect(error.code).toBe("bad_answer");
  });

  it("says when the answer was cut off for being too long", async () => {
    const { ai } = provider(() => completion("", "length"));
    const error = await failureOf(ai.complete(MESSAGES, { maxTokens: 10 }));
    expect(error.code).toBe("bad_answer");
    expect(error.message).toContain("too long");
  });

  it("is an error when the reply is not what Groq sends", async () => {
    const { ai } = provider(() => new Response("<html>oops</html>", { status: 200 }));
    expect((await failureOf(ai.complete(MESSAGES, { maxTokens: 10 }))).code).toBe("bad_answer");
    const { ai: other } = provider(
      () => new Response(JSON.stringify({ choices: [] }), { status: 200 }),
    );
    expect((await failureOf(other.complete(MESSAGES, { maxTokens: 10 }))).code).toBe("bad_answer");
  });
});

describe("createGroqProvider: when something goes wrong", () => {
  const code = async (respond: () => Response | Promise<Response>) => {
    const { ai } = provider(respond);
    return failureOf(ai.complete(MESSAGES, { maxTokens: 10 }));
  };

  it("says the key was refused", async () => {
    for (const status of [401, 403]) {
      const error = await code(() => failure(status));
      expect(error.code).toBe("unauthorized");
      expect(error.message).toContain("GROQ_API_KEY");
    }
  });

  it("says when Groq's own limit is reached, and for how long", async () => {
    const error = await code(() => failure(429, "slow down", { "retry-after": "17" }));
    expect(error.code).toBe("rate_limited");
    expect(error.retryAfterSeconds).toBe(17);
    expect((await code(() => failure(429))).retryAfterSeconds).toBe(30);
  });

  it("passes on what Groq says about a request it did not accept", async () => {
    const error = await code(() => failure(400, "model does not support json mode"));
    expect(error.code).toBe("bad_request");
    expect(error.message).toContain("model does not support json mode");
    expect((await code(() => failure(404, "model not found"))).code).toBe("bad_request");
  });

  it("says Groq is not available for server errors", async () => {
    expect((await code(() => failure(500))).code).toBe("unavailable");
    expect((await code(() => failure(503))).code).toBe("unavailable");
  });

  it("says Groq could not be reached when there is no network", async () => {
    const error = await code(() => {
      throw new TypeError("fetch failed");
    });
    expect(error.code).toBe("unavailable");
    expect(error.message).toContain("reach");
  });

  it("gives up when Groq takes too long", async () => {
    const { ai } = provider(
      (sent) =>
        new Promise<Response>((_, reject) => {
          (sent.init.signal as AbortSignal).addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
      { timeoutMs: 30 },
    );
    const error = await failureOf(ai.complete(MESSAGES, { maxTokens: 10 }));
    expect(error.code).toBe("timeout");
  });

  it("never puts the key in a message", async () => {
    for (const respond of [
      () => failure(401, "bad key gsk_secret_key"),
      () => failure(400, "echo gsk_secret_key"),
    ]) {
      const error = await code(respond);
      expect(error.message).not.toContain("gsk_secret_key");
    }
  });
});
