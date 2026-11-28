import { describe, expect, it } from "vitest";
import { handleQuestion, handleScore, parseInterviewRequest, type InterviewDeps } from "./handlers";
import { AiError, type ChatProvider, type CompleteOptions } from "./provider";
import { createRateLimiter } from "./rateLimit";
import type { ChatMessage } from "./types";

const REQUEST = {
  topic: "Design WhatsApp",
  totalMinutes: 45,
  minutesLeft: 30,
  diagramText:
    "Board summary: 2 components, 1 connection.\n\nComponents:\n- Client (rectangle)\n- Server (rectangle)",
  chat: [{ role: "candidate", text: "I will use WebSockets." }],
};

const GOOD_SCORE = JSON.stringify({
  scores: { scalability: 6, reliability: 5, data_design: 7, communication: 8 },
  strengths: ["a", "b", "c"],
  improvements: ["x", "y", "z"],
  summary: "Fine.",
});

interface Call {
  messages: readonly ChatMessage[];
  options: CompleteOptions;
}

/** A pretend AI that answers from a list, one answer for each call, and remembers what it was asked. */
function fakeProvider(answers: (string | Error)[]) {
  const calls: Call[] = [];
  const provider: ChatProvider = {
    name: "fake",
    async complete(messages, options) {
      calls.push({ messages, options });
      const next = answers[Math.min(calls.length - 1, answers.length - 1)];
      if (next instanceof Error) throw next;
      return next;
    },
  };
  return { provider, calls };
}

function deps(answers: (string | Error)[], limits: { asks?: number; scores?: number } = {}) {
  const fake = fakeProvider(answers);
  const value: InterviewDeps = {
    getProvider: () => fake.provider,
    asks: createRateLimiter({ limit: limits.asks ?? 5, windowMs: 3_600_000 }),
    scores: createRateLimiter({ limit: limits.scores ?? 5, windowMs: 3_600_000 }),
  };
  return { value, calls: fake.calls };
}

describe("parseInterviewRequest", () => {
  it("accepts a good request", () => {
    const result = parseInterviewRequest(REQUEST);
    expect(result).toEqual({ ok: true, context: REQUEST });
  });

  it("cleans the topic", () => {
    const result = parseInterviewRequest({ ...REQUEST, topic: "  Design   Uber " });
    expect(result.ok && result.context.topic).toBe("Design Uber");
  });

  it.each([
    ["not an object", "hello"],
    ["no topic", { ...REQUEST, topic: undefined }],
    ["a topic that is too short", { ...REQUEST, topic: "ab" }],
    ["no length", { ...REQUEST, totalMinutes: undefined }],
    ["a length of zero", { ...REQUEST, totalMinutes: 0 }],
    ["a length over three hours", { ...REQUEST, totalMinutes: 181 }],
    ["time left that is not a number", { ...REQUEST, minutesLeft: "soon" }],
    ["negative time left", { ...REQUEST, minutesLeft: -1 }],
    ["more time left than the length", { ...REQUEST, minutesLeft: 46 }],
    ["a board that is not text", { ...REQUEST, diagramText: 5 }],
    ["a board that is far too big", { ...REQUEST, diagramText: "x".repeat(20_001) }],
    ["a chat that is not a list", { ...REQUEST, chat: "hi" }],
    [
      "too many chat lines",
      { ...REQUEST, chat: Array.from({ length: 61 }, () => ({ role: "candidate", text: "hi" })) },
    ],
    ["a chat line from nobody known", { ...REQUEST, chat: [{ role: "system", text: "hi" }] }],
    ["an empty chat line", { ...REQUEST, chat: [{ role: "candidate", text: "  " }] }],
    [
      "a chat line that is far too long",
      { ...REQUEST, chat: [{ role: "candidate", text: "x".repeat(2001) }] },
    ],
  ])("refuses %s", (_name, body) => {
    const result = parseInterviewRequest(body);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.length).toBeGreaterThan(5);
  });

  it("takes an empty board and no chat", () => {
    expect(parseInterviewRequest({ ...REQUEST, diagramText: "", chat: [] }).ok).toBe(true);
  });
});

describe("handleQuestion", () => {
  it("asks the AI with the topic, the time, the board and the chat, and gives the question back", async () => {
    const { value, calls } = deps(["What happens when the server is down?"]);
    const result = await handleQuestion(REQUEST, "visitor", value);
    expect(result).toEqual({
      status: 200,
      body: { question: "What happens when the server is down?" },
    });
    expect(calls).toHaveLength(1);
    const text = calls[0].messages.map((m) => m.content).join("\n");
    expect(text).toContain("Topic: Design WhatsApp");
    expect(text).toContain("Time: 30 of 45 minutes left");
    expect(text).toContain("- Server (rectangle)");
    expect(text).toContain("Candidate: I will use WebSockets.");
    expect(calls[0].options.json).toBeFalsy();
  });

  it("tidies the question: a label, quotes or bold are taken off, and a long one is cut", async () => {
    const answers = [
      "Interviewer: **Why a queue?**",
      '"How do you scale reads?"',
      "Question: " + "q".repeat(900),
    ];
    const { value } = deps(answers);
    const get = async () =>
      (await handleQuestion(REQUEST, "v", value)).body as { question: string };
    expect((await get()).question).toBe("Why a queue?");
    expect((await get()).question).toBe("How do you scale reads?");
    const long = (await get()).question;
    expect(long.length).toBeLessThanOrEqual(600);
    expect(long.endsWith("…")).toBe(true);
  });

  it("refuses a request that is not right, without asking the AI or counting it", async () => {
    const { value, calls } = deps(["q"], { asks: 1 });
    const bad = await handleQuestion({ ...REQUEST, topic: "" }, "v", value);
    expect(bad.status).toBe(400);
    expect((bad.body as { error: { code: string } }).error.code).toBe("bad_request");
    expect(calls).toHaveLength(0);
    expect((await handleQuestion(REQUEST, "v", value)).status).toBe(200); // the mistake used nothing up
  });

  it("stops a visitor who asks too often, and says when to come back", async () => {
    const { value, calls } = deps(["q"], { asks: 2 });
    await handleQuestion(REQUEST, "v", value);
    await handleQuestion(REQUEST, "v", value);
    const third = await handleQuestion(REQUEST, "v", value);
    expect(third.status).toBe(429);
    expect(third.headers?.["Retry-After"]).toMatch(/^\d+$/);
    const error = (third.body as { error: { code: string; retryAfterSeconds: number } }).error;
    expect(error.code).toBe("rate_limited");
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
    expect(calls).toHaveLength(2); // the AI was not asked the third time
    expect((await handleQuestion(REQUEST, "someone else", value)).status).toBe(200);
  });

  it("keeps the limit for questions apart from the limit for scores", async () => {
    const { value } = deps([GOOD_SCORE], { asks: 1, scores: 1 });
    await handleQuestion(REQUEST, "v", value);
    expect((await handleQuestion(REQUEST, "v", value)).status).toBe(429);
    expect((await handleScore(REQUEST, "v", value)).status).toBe(200);
  });

  it("explains that the AI is not set up", async () => {
    const value: InterviewDeps = {
      ...deps(["q"]).value,
      getProvider: () => {
        throw new AiError("not_configured", "Add GROQ_API_KEY to .env.local.");
      },
    };
    const result = await handleQuestion(REQUEST, "v", value);
    expect(result.status).toBe(503);
    expect(result.body).toEqual({
      error: { code: "not_configured", message: "Add GROQ_API_KEY to .env.local." },
    });
  });

  it.each([
    ["unauthorized", 502],
    ["bad_request", 502],
    ["unavailable", 502],
    ["bad_answer", 502],
    ["timeout", 504],
  ] as const)("turns an AI problem (%s) into status %i with its message", async (code, status) => {
    const { value } = deps([new AiError(code, "It broke.")]);
    const result = await handleQuestion(REQUEST, "v", value);
    expect(result.status).toBe(status);
    expect(result.body).toEqual({ error: { code, message: "It broke." } });
  });

  it("passes on the AI service's own limit with the wait", async () => {
    const { value } = deps([new AiError("rate_limited", "Busy.", { retryAfterSeconds: 12 })]);
    const result = await handleQuestion(REQUEST, "v", value);
    expect(result.status).toBe(429);
    expect(result.headers?.["Retry-After"]).toBe("12");
    expect(result.body).toEqual({
      error: { code: "rate_limited", message: "Busy.", retryAfterSeconds: 12 },
    });
  });

  it("does not show the details of a surprise", async () => {
    const { value } = deps([new Error("secret path C:\\keys\\gsk_123")]);
    const result = await handleQuestion(REQUEST, "v", value);
    expect(result.status).toBe(500);
    expect(JSON.stringify(result.body)).not.toContain("gsk_123");
  });
});

describe("handleScore", () => {
  it("asks for JSON with room for the answer, and gives the score back", async () => {
    const { value, calls } = deps([GOOD_SCORE]);
    const result = await handleScore(REQUEST, "v", value);
    expect(result.status).toBe(200);
    const body = result.body as {
      score: { overall: number; scores: Record<string, number>; strengths: string[] };
    };
    expect(body.score.scores).toEqual({
      scalability: 6,
      reliability: 5,
      dataDesign: 7,
      communication: 8,
    });
    expect(body.score.overall).toBe(6.5);
    expect(body.score.strengths).toEqual(["a", "b", "c"]);
    expect(calls[0].options.json).toBe(true);
    expect(calls[0].options.maxTokens).toBeGreaterThanOrEqual(1000);
    expect(calls[0].messages.at(-1)?.content).toContain("Evaluate the interview now.");
  });

  it("asks once more when the first answer can not be read, showing the AI what was wrong", async () => {
    const { value, calls } = deps(["I think they did okay.", GOOD_SCORE]);
    const result = await handleScore(REQUEST, "v", value);
    expect(result.status).toBe(200);
    expect(calls).toHaveLength(2);
    const second = calls[1].messages;
    expect(second.at(-2)).toEqual({ role: "assistant", content: "I think they did okay." });
    expect(second.at(-1)?.content).toContain("JSON");
  });

  it("gives up with a clear message when the AI still cannot give a usable answer", async () => {
    const { value, calls } = deps(["no", "still no"]);
    const result = await handleScore(REQUEST, "v", value);
    expect(result.status).toBe(502);
    expect((result.body as { error: { code: string } }).error.code).toBe("bad_answer");
    expect(calls).toHaveLength(2);
  });

  it("stops a visitor who asks for too many scores", async () => {
    const { value, calls } = deps([GOOD_SCORE], { scores: 1 });
    await handleScore(REQUEST, "v", value);
    expect((await handleScore(REQUEST, "v", value)).status).toBe(429);
    expect(calls).toHaveLength(1);
  });

  it("refuses a request that is not right", async () => {
    const { value, calls } = deps([GOOD_SCORE]);
    expect((await handleScore(null, "v", value)).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});
